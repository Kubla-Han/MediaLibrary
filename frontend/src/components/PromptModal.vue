<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message?: string;
    label?: string;
    initialValue?: string;
    placeholder?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    maxLength?: number;
    loading?: boolean;
  }>(),
  {
    message: "",
    label: "",
    initialValue: "",
    placeholder: "",
    confirmLabel: "Save",
    cancelLabel: "Cancel",
    maxLength: 120,
    loading: false,
  },
);

const emit = defineEmits<{
  confirm: [value: string];
  cancel: [];
}>();

const inputValue = ref("");
const validationError = ref<string | null>(null);
const inputRef = ref<HTMLInputElement | null>(null);

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && props.open && !props.loading) {
    emit("cancel");
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (typeof window !== "undefined") {
      if (isOpen) {
        window.addEventListener("keydown", handleKeydown);
      } else {
        window.removeEventListener("keydown", handleKeydown);
      }
    }

    if (isOpen) {
      inputValue.value = props.initialValue;
      validationError.value = null;
      await nextTick();
      inputRef.value?.focus();
      inputRef.value?.select();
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

function handleSubmit(): void {
  if (props.loading) return;
  const trimmed = inputValue.value.trim();
  if (trimmed.length === 0) {
    validationError.value = "Value cannot be empty.";
    return;
  }
  validationError.value = null;
  emit("confirm", trimmed);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-modal-title"
      @click.self="handleBackdropClick"
    >
      <div
        class="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] p-6 shadow-2xl"
      >
        <div class="flex items-start justify-between gap-4">
          <h2 id="prompt-modal-title" class="text-lg font-bold text-white">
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

        <p v-if="message" class="mt-2 text-sm text-slate-400">
          {{ message }}
        </p>

        <form class="mt-4 space-y-4" novalidate @submit.prevent="handleSubmit">
          <div class="space-y-1.5">
            <label
              v-if="label"
              for="prompt-modal-input"
              class="block text-sm font-medium text-slate-200"
            >
              {{ label }}
            </label>
            <input
              id="prompt-modal-input"
              ref="inputRef"
              v-model="inputValue"
              type="text"
              :maxlength="maxLength"
              :placeholder="placeholder"
              class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <p v-if="validationError" class="text-xs text-rose-300" role="alert">
              {{ validationError }}
            </p>
          </div>

          <div class="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              :disabled="loading"
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-500 disabled:opacity-50"
              @click="emit('cancel')"
            >
              {{ cancelLabel }}
            </button>
            <button
              type="submit"
              :disabled="loading"
              class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span
                v-if="loading"
                class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
              <span>{{ confirmLabel }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
