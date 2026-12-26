import { useCallback, useEffect, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";

/**
 * 纵向列表拖拽重排（pointer events，无第三方依赖）。
 *
 * 结构约定（与首页左侧条状菜单一致）：
 *   <div class="hh-sidebar-list" ref={listRef}>
 *     <div class="hh-menu-wrap" data-key="daily">
 *       <button class="hh-menu-item" ref={getCardRef(key)} ...>…</button>
 *     </div>
 *     …
 *   </div>
 *
 * 拖拽流程（与 UI 设计库「拖拽排序卡片」demo 一致）：
 * - pointerdown 记录起点；移动超过阈值后卡片 position:fixed 跟随指针（left/top = 指针 - 抓取偏移），
 *   原 wrapper 变 display:contents 不占位，在列表里插同高占位 div；
 * - pointermove 用 requestAnimationFrame 节流；遍历拖拽开始时缓存的其它卡片中线
 *   （getBoundingClientRect 一次算好），找第一个「指针 y < 卡片中线」的卡片把占位挪到它前面，
 *   其余卡片用 FLIP 动画让位；
 * - pointerup 把占位移除并按占位所在位置给出新顺序（onReorder），清掉 fixed 样式。
 * - 无障碍：卡片 aria-grabbed，Alt+↑/↓ 移动，aria-live 播报。
 */

export interface DragSortItem {
  key: string;
  label: string;
}

interface UseDragSortOptions<T extends DragSortItem> {
  /** 所有可排序项（顺序不限，只用来取 label） */
  items: T[];
  /** 当前顺序（key 数组） */
  order: string[];
  /** 顺序变化时回调（拖拽落位或键盘移动后） */
  onReorder: (nextOrder: string[]) => void;
  /** 开始拖拽（可用来关闭浮层） */
  onDragStart?: () => void;
  /** 拖拽结束（无论顺序是否变化） */
  onDragEnd?: () => void;
}

export interface DragSortControls {
  listRef: RefObject<HTMLDivElement | null>;
  /** 正在被拖拽的 key（null 表示没在拖拽） */
  draggingKey: string | null;
  /** 给 aria-live 区域播报的文本 */
  liveMessage: string;
  /** 卡片 ref 回调：ref={getCardRef(key)} */
  getCardRef: (key: string) => (el: HTMLElement | null) => void;
  onItemPointerDown: (key: string, event: ReactPointerEvent<HTMLElement>) => void;
  onItemKeyDown: (key: string, event: ReactKeyboardEvent<HTMLElement>) => void;
  /** 拖拽结束后的那次 click 不应触发卡片动作 */
  shouldSuppressClick: () => boolean;
}

const LIST_SELECTOR = ".hh-menu-wrap";
const CARD_SELECTOR = ".hh-menu-item";
const DRAG_THRESHOLD = 4;
/** 指针越过卡片中线多少像素才换位（防抖） */
const EDGE_OFFSET = 4;
const FLIP_DURATION = 220;
const FLIP_EASING = "cubic-bezier(.2,.8,.25,1)";
const CLICK_SUPPRESS_MS = 250;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** 把持久化读出来的顺序整理成完整且合法的 key 数组：保留已存顺序、丢弃未知项、补上新增项 */
export function normalizeDragOrder(allKeys: readonly string[], saved: unknown): string[] {
  const result: string[] = [];
  if (Array.isArray(saved)) {
    for (const raw of saved) {
      if (typeof raw === "string" && allKeys.includes(raw) && !result.includes(raw)) {
        result.push(raw);
      }
    }
  }
  for (const key of allKeys) {
    if (!result.includes(key)) result.push(key);
  }
  return result;
}

interface DragSnapshotItem {
  key: string;
  wrap: HTMLElement;
  card: HTMLElement;
  /** 卡片水平中线（移动端两列网格时用来判断插在同一行哪张卡后面） */
  midX: number;
  /** 卡片垂直中线 */
  mid: number;
}

export function useDragSort<T extends DragSortItem>({
  items,
  order,
  onReorder,
  onDragStart,
  onDragEnd,
}: UseDragSortOptions<T>): DragSortControls {
  const listRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState("");
  const suppressClickUntilRef = useRef(0);
  const focusAfterReorderRef = useRef<string | null>(null);

  // 指针事件闭包里需要拿到最新值
  const orderRef = useRef(order);
  orderRef.current = order;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const onDragStartRef = useRef(onDragStart);
  onDragStartRef.current = onDragStart;
  const onDragEndRef = useRef(onDragEnd);
  onDragEndRef.current = onDragEnd;
  const draggingKeyRef = useRef<string | null>(null);
  draggingKeyRef.current = draggingKey;

  const labelOf = useCallback((key: string) => {
    return itemsRef.current.find((item) => item.key === key)?.label ?? key;
  }, []);

  // 键盘重排后把焦点还给被移动的那张卡片
  useEffect(() => {
    const key = focusAfterReorderRef.current;
    if (!key) return;
    focusAfterReorderRef.current = null;
    cardRefs.current.get(key)?.focus({ preventScroll: true });
  }, [order]);

  const getCardRef = useCallback((key: string) => {
    return (el: HTMLElement | null) => {
      if (el) cardRefs.current.set(key, el);
      else cardRefs.current.delete(key);
    };
  }, []);

  const shouldSuppressClick = useCallback(() => {
    return performance.now() < suppressClickUntilRef.current;
  }, []);

  const onItemPointerDown = useCallback(
    (key: string, event: ReactPointerEvent<HTMLElement>) => {
      // 只响应主键 / 触摸 / 笔
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const card = event.currentTarget;
      if (card.classList.contains("is-dragging")) return;
      const wrap = card.closest<HTMLElement>(LIST_SELECTOR);
      const list = listRef.current;
      if (!wrap || !list) return;

      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      let lastX = startX;
      let lastY = startY;
      let started = false;
      let frame = 0;
      let placeholder: HTMLDivElement | null = null;
      let offsetX = 0;
      let offsetY = 0;
      let snapshot: DragSnapshotItem[] = [];
      const anims = new Map<HTMLElement, Animation>();

      /** 占位是否已经紧挨在目标位置（跳过原 wrapper：拖拽时它是 display:contents） */
      const isPlaceholderBefore = (target: HTMLElement | null) => {
        if (!placeholder) return false;
        let next = placeholder.nextElementSibling as HTMLElement | null;
        while (next && next === wrap) next = next.nextElementSibling as HTMLElement | null;
        return (next ?? null) === target;
      };

      const updateDrag = () => {
        if (!placeholder) return;
        card.style.left = `${lastX - offsetX}px`;
        card.style.top = `${lastY - offsetY}px`;

        // 找第一张「指针 y < 卡片中线」的卡片，占位插到它前面
        const firstIndex = snapshot.findIndex((item) => lastY < item.mid + EDGE_OFFSET);
        let afterWrap: HTMLElement | null = null;
        if (firstIndex >= 0) {
          let idx = firstIndex;
          afterWrap = snapshot[idx]!.wrap;
          // 移动端两列网格：同一行的卡片垂直中线相同，再按指针 X 决定插在该行哪张卡后面
          while (
            idx + 1 < snapshot.length &&
            Math.abs(snapshot[idx + 1]!.mid - snapshot[idx]!.mid) < 4
          ) {
            if (lastX <= snapshot[idx]!.midX) break;
            idx += 1;
            afterWrap = snapshot[idx + 1]?.wrap ?? null;
          }
        }
        if (isPlaceholderBefore(afterWrap)) return;

        // 换位前记录其它卡片位置，换位后做 FLIP 位移动画
        const before = snapshot.map((item) => ({
          card: item.card,
          top: item.card.getBoundingClientRect().top,
        }));
        if (afterWrap) list.insertBefore(placeholder, afterWrap);
        else list.appendChild(placeholder);

        if (prefersReducedMotion()) return;
        for (const entry of before) {
          const delta = entry.top - entry.card.getBoundingClientRect().top;
          if (Math.abs(delta) < 0.5) continue;
          anims.get(entry.card)?.cancel();
          const anim = entry.card.animate(
            [{ transform: `translateY(${delta}px)` }, { transform: "translateY(0px)" }],
            { duration: FLIP_DURATION, easing: FLIP_EASING },
          );
          anims.set(entry.card, anim);
        }
      };

      const beginDrag = () => {
        // 用 wrapper 量尺寸：卡片此刻处于 :active（scale .985），直接量会偏小
        const rect = wrap.getBoundingClientRect();
        offsetX = lastX - rect.left;
        offsetY = lastY - rect.top;

        // 中线只在这里用 getBoundingClientRect 算一次，pointermove 里复用快照
        snapshot = [];
        for (const otherWrap of Array.from(list.querySelectorAll<HTMLElement>(LIST_SELECTOR))) {
          if (otherWrap === wrap) continue;
          const otherCard = otherWrap.querySelector<HTMLElement>(CARD_SELECTOR);
          if (!otherCard) continue;
          const r = otherCard.getBoundingClientRect();
          snapshot.push({
            key: otherWrap.dataset.key ?? "",
            wrap: otherWrap,
            card: otherCard,
            midX: r.left + r.width / 2,
            mid: r.top + r.height / 2,
          });
        }

        placeholder = document.createElement("div");
        placeholder.className = "hh-menu-placeholder";
        placeholder.setAttribute("aria-hidden", "true");
        placeholder.style.width = `${rect.width}px`;
        placeholder.style.height = `${rect.height}px`;

        // 原位置插同高占位；原 wrapper 变 display:contents 不占位；卡片 fixed 跟手
        list.insertBefore(placeholder, wrap);
        wrap.classList.add("is-drag-origin");
        card.classList.add("is-dragging");
        card.style.left = `${rect.left}px`;
        card.style.top = `${rect.top}px`;
        card.style.width = `${rect.width}px`;
        card.style.height = `${rect.height}px`;

        onDragStartRef.current?.();
        setDraggingKey(key);
        updateDrag();
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        if (frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      };

      const finish = (cancelled: boolean) => {
        cleanup();
        if (!started) return;

        // rAF 可能还没执行最后一帧，把落点补齐再算顺序
        if (!cancelled) updateDrag();
        for (const anim of anims.values()) anim.cancel();
        anims.clear();

        const ph = placeholder;
        placeholder = null;
        const current = orderRef.current;
        const others = current.filter((k) => k !== key);
        let insertAt = others.length;

        if (ph) {
          const wrapByKey = new Map<string, HTMLElement>();
          for (const w of Array.from(list.querySelectorAll<HTMLElement>(LIST_SELECTOR))) {
            const k = w.dataset.key;
            if (k && w !== wrap) wrapByKey.set(k, w);
          }
          for (let i = 0; i < others.length; i++) {
            const w = wrapByKey.get(others[i]);
            if (w && (ph.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) {
              insertAt = i;
              break;
            }
          }
        }

        const next = [...others];
        next.splice(insertAt, 0, key);
        const changed = next.some((k, i) => k !== current[i]);

        // 清理拖拽痕迹，恢复原 DOM
        ph?.remove();
        wrap.classList.remove("is-drag-origin");
        card.classList.remove("is-dragging");
        card.style.left = "";
        card.style.top = "";
        card.style.width = "";
        card.style.height = "";
        setDraggingKey(null);
        suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;

        if (!cancelled && changed) {
          onReorderRef.current(next);
          const label = labelOf(key);
          setLiveMessage(
            `「${label}」已移到第 ${insertAt + 1} 位。当前顺序：${next.map(labelOf).join("、")}`,
          );
        }
        onDragEndRef.current?.();
      };

      const onMove = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        lastX = e.clientX;
        lastY = e.clientY;
        if (!started) {
          if (Math.hypot(lastX - startX, lastY - startY) < DRAG_THRESHOLD) return;
          started = true;
          beginDrag();
        }
        if (e.cancelable) e.preventDefault();
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          updateDrag();
        });
      };

      const onUp = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        lastX = e.clientX;
        lastY = e.clientY;
        finish(false);
      };

      const onCancel = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        finish(true);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    },
    [labelOf],
  );

  const onItemKeyDown = useCallback(
    (key: string, event: ReactKeyboardEvent<HTMLElement>) => {
      if (!event.altKey) return;
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      if (draggingKeyRef.current) return;
      const current = orderRef.current;
      const index = current.indexOf(key);
      if (index < 0) return;
      const target = index + (event.key === "ArrowUp" ? -1 : 1);
      if (target < 0 || target >= current.length) return;

      const next = [...current];
      next[index] = current[target]!;
      next[target] = current[index]!;
      focusAfterReorderRef.current = key;
      onReorderRef.current(next);
      const label = labelOf(key);
      setLiveMessage(
        `「${label}」已移到第 ${target + 1} 位（共 ${next.length} 位）。当前顺序：${next
          .map(labelOf)
          .join("、")}`,
      );
    },
    [labelOf],
  );

  return {
    listRef,
    draggingKey,
    liveMessage,
    getCardRef,
    onItemPointerDown,
    onItemKeyDown,
    shouldSuppressClick,
  };
}
