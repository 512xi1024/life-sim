import { create } from "zustand";
import { createId } from "../domain/id";
import type { UnlockResult } from "../services/unlockService";

export type ToastKind = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface UIState {
  toasts: ToastItem[];
  confirmOptions: ConfirmOptions | null;
  confirmResolver: ((ok: boolean) => void) | null;
  unlockQueue: UnlockResult[];
  toast: (kind: ToastKind, message: string) => void;
  dismissToast: (id: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (ok: boolean) => void;
  pushUnlocked: (results: UnlockResult[]) => void;
  shiftUnlocked: () => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  toasts: [],
  confirmOptions: null,
  confirmResolver: null,
  unlockQueue: [],

  toast: (kind, message) => {
    const item: ToastItem = { id: createId("toast"), kind, message };
    set({ toasts: [...get().toasts.slice(-2), item] });
  },

  dismissToast: (id) => {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },

  confirm: (options) => {
    return new Promise<boolean>((resolve) => {
      const previous = get().confirmResolver;
      if (previous) previous(false);
      set({ confirmOptions: options, confirmResolver: resolve });
    });
  },

  resolveConfirm: (ok) => {
    const resolver = get().confirmResolver;
    set({ confirmOptions: null, confirmResolver: null });
    if (resolver) resolver(ok);
  },

  pushUnlocked: (results) => {
    if (!results.length) return;
    set({ unlockQueue: [...get().unlockQueue, ...results] });
  },

  shiftUnlocked: () => {
    set({ unlockQueue: get().unlockQueue.slice(1) });
  },
}));

/** 便捷函数：在组件事件处理中直接提示 */
export const toast = {
  success: (message: string) => useUIStore.getState().toast("success", message),
  error: (message: string) => useUIStore.getState().toast("error", message),
  info: (message: string) => useUIStore.getState().toast("info", message),
};

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return useUIStore.getState().confirm(options);
}
