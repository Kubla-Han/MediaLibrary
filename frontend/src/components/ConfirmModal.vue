<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "primary" | "danger";
    loading?: boolean;
  }>(),
  {
    confirmLabel: "Confirm",
    cancelLabel: "Cancel",
    variant: "primary",
    loading: false,
  },
);

const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && props.open && !props.loading) {
    emit("cancel");
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (typeof window === "undefined") return;
    if (isOpen) {
      window.addEventListener("keydown", handleKeydown);
    } else {
      window.removeEventListener("keydown", handleKeydown);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleKeydown);
  }
});

function handleBackdropClick(): void {
  if (props.loading) return;
  emit("cancel");
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="title ? 'confirm-modal-title' : undefined"
      @click.self="handleBackdropClick"
    >
      <div
        class="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] p-6 shadow-2xl"
      >
        <div class="flex items-start justify-between gap-4">
          <h2
            id="confirm-modal-title"
            class="text-lg font-bold text-white"
          >
            {{ title }}
          </h2>
          <button
            type="button"
            :disabled="loading"
            class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
            aria-label="Close dialog"
            @click="handleBackdropClick"
          >
            &times;
          </button>
        </div>

        <p class="mt-3 text-sm leading-relaxed text-slate-300">
          {{ message }}
        </p>

        <div class="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            :disabled="loading"
            class="rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-500 disabled:opacity-50"
            @click="emit('cancel')"
          >
            {{ cancelLabel }}
          </button>
          <button
            type="button"
            :disabled="loading"
            class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60"
            :class="
              variant === 'danger'
                ? 'bg-rose-600 shadow-rose-600/30 hover:bg-rose-500'
                : 'bg-indigo-600 shadow-indigo-600/30 hover:bg-indigo-500'
            "
            @click="emit('confirm')"
          >
            <span
              v-if="loading"
              class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
            />
            <span>{{ confirmLabel }}</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
