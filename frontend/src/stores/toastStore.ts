import { defineStore } from "pinia";
import { ref } from "vue";

export type ToastType = "success" | "error" | "info";

export interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
}

const DEFAULT_DURATION_MS = 4000;

export const useToastStore = defineStore("toast", () => {
  const toasts = ref<ToastMessage[]>([]);
  let nextId = 1;
  const timers = new Map<number, ReturnType<typeof setTimeout>>();

  function dismiss(id: number): void {
    const timer = timers.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.delete(id);
    }
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }

  function show(
    message: string,
    type: ToastType = "info",
    duration = DEFAULT_DURATION_MS,
  ): number {
    const id = nextId++;
    toasts.value = [...toasts.value, { id, type, message }];

    if (duration > 0) {
      const timer = setTimeout(() => {
        dismiss(id);
      }, duration);
      timers.set(id, timer);
    }

    return id;
  }

  function success(message: string, duration = DEFAULT_DURATION_MS): number {
    return show(message, "success", duration);
  }

  function error(message: string, duration = 5000): number {
    return show(message, "error", duration);
  }

  function info(message: string, duration = DEFAULT_DURATION_MS): number {
    return show(message, "info", duration);
  }

  function clearAll(): void {
    for (const timer of timers.values()) {
      clearTimeout(timer);
    }
    timers.clear();
    toasts.value = [];
  }

  return {
    toasts,
    show,
    success,
    error,
    info,
    dismiss,
    clearAll,
  };
});
