import { useEffect, useRef } from "react";

/**
 * 弹窗 / 浮层焦点陷阱：
 * - 打开时若焦点不在浮层内，自动聚焦第一个可交互元素（或带 autofocus 的元素）；
 * - Tab / Shift+Tab 在浮层内循环，不会跑到底层页面；
 * - 关闭时把焦点归还给打开前的元素；
 * - 多个浮层叠加时只由最上层处理 Tab，避免嵌套弹窗互相抢焦点。
 */

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe[src]",
  "summary",
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

interface TrapEntry {
  node: HTMLElement;
  getFocusables: () => HTMLElement[];
}

const trapStack: TrapEntry[] = [];
let keyListenerBound = false;

function isFocusable(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled") || el.getAttribute("aria-hidden") === "true") return false;
  if (el.closest("[hidden], [inert]")) return false;
  return el.getClientRects().length > 0;
}

function getFocusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isFocusable);
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key !== "Tab" || trapStack.length === 0) return;
  const top = trapStack[trapStack.length - 1];
  const focusables = top.getFocusables();
  if (focusables.length === 0) {
    event.preventDefault();
    top.node.focus({ preventScroll: true });
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (!active || !top.node.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
    return;
  }
  if (event.shiftKey && (active === first || active === top.node)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
}

/** 当前焦点陷阱是否位于最上层；用于嵌套弹窗时只让最上层响应 Esc。 */
export function isTopTrap(node: HTMLElement | null | undefined): boolean {
  if (!node || trapStack.length === 0) return true;
  return trapStack[trapStack.length - 1].node === node;
}

export function useFocusTrap<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    if (!node) return;

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const entry: TrapEntry = { node, getFocusables: () => getFocusables(node) };
    trapStack.push(entry);
    if (!keyListenerBound) {
      document.addEventListener("keydown", onDocumentKeyDown, true);
      keyListenerBound = true;
    }

    if (!node.contains(document.activeElement)) {
      const autofocusEl = node.querySelector<HTMLElement>("[autofocus]");
      const target = autofocusEl ?? getFocusables(node)[0] ?? node;
      if (target === node && !node.hasAttribute("tabindex")) node.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }

    return () => {
      const index = trapStack.indexOf(entry);
      if (index >= 0) trapStack.splice(index, 1);
      if (trapStack.length === 0 && keyListenerBound) {
        document.removeEventListener("keydown", onDocumentKeyDown, true);
        keyListenerBound = false;
      }
      if (
        previous &&
        previous !== document.body &&
        document.contains(previous) &&
        !previous.hasAttribute("disabled") &&
        typeof previous.focus === "function"
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [active]);

  return ref;
}
