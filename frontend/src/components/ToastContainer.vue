<script setup lang="ts">
import { useToastStore, type ToastType } from "../stores/toastStore";

const toastStore = useToastStore();

function getToastStyles(type: ToastType): {
  borderClass: string;
  iconBgClass: string;
} {
  switch (type) {
    case "success":
      return {
        borderClass: "border-emerald-500/50",
        iconBgClass: "bg-emerald-500/20 text-emerald-300",
      };
    case "error":
      return {
        borderClass: "border-rose-500/50",
        iconBgClass: "bg-rose-500/20 text-rose-300",
      };
    case "info":
      return {
        borderClass: "border-indigo-500/50",
        iconBgClass: "bg-indigo-500/20 text-indigo-300",
      };
  }
}
</script>

<template>
  <div
    class="pointer-events-none fixed bottom-5 right-5 z-[70] flex w-[calc(100%-2.5rem)] max-w-sm flex-col gap-2.5"
    aria-live="polite"
    aria-atomic="false"
  >
    <TransitionGroup name="toast">
      <div
        v-for="toast in toastStore.toasts"
        :key="toast.id"
        role="status"
        class="pointer-events-auto flex items-start gap-3 rounded-xl border bg-[var(--panel-bg)] px-4 py-3 shadow-xl shadow-black/30 backdrop-blur-md"
        :class="getToastStyles(toast.type).borderClass"
      >
        <span
          class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
          :class="getToastStyles(toast.type).iconBgClass"
        >
          <template v-if="toast.type === 'success'">&#10003;</template>
          <template v-else-if="toast.type === 'error'">!</template>
          <template v-else>i</template>
        </span>

        <p class="flex-1 text-xs font-medium leading-relaxed text-slate-100 sm:text-sm">
          {{ toast.message }}
        </p>

        <button
          type="button"
          class="rounded-md p-0.5 text-slate-400 transition hover:text-white"
          aria-label="Dismiss notification"
          @click="toastStore.dismiss(toast.id)"
        >
          &times;
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
