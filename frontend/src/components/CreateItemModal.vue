<script setup lang="ts">
import { ref, watch } from "vue";
import { useItemStore } from "../stores/itemStore";
import type { MediaItem } from "../types/media";

const props = defineProps<{
  open: boolean;
  folderId: string;
  folderName: string;
}>();

const emit = defineEmits<{
  close: [];
  created: [item: MediaItem];
}>();

const itemStore = useItemStore();

const title = ref("");
const description = ref("");
const releaseDate = ref("");
const coverImageUrl = ref("");
const validationError = ref<string | null>(null);
const submitting = ref(false);

function resetForm(): void {
  title.value = "";
  description.value = "";
  releaseDate.value = "";
  coverImageUrl.value = "";
  validationError.value = null;
  itemStore.clearError();
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetForm();
    }
  },
);

function handleClose(): void {
  if (submitting.value) return;
  itemStore.clearError();
  emit("close");
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function handleSubmit(): Promise<void> {
  validationError.value = null;
  itemStore.clearError();

  const trimmedTitle = title.value.trim();
  if (trimmedTitle.length === 0) {
    validationError.value = "Title is required.";
    return;
  }
  if (trimmedTitle.length > 255) {
    validationError.value = "Title cannot exceed 255 characters.";
    return;
  }

  const trimmedDescription = description.value.trim();
  if (trimmedDescription.length > 10000) {
    validationError.value = "Description cannot exceed 10000 characters.";
    return;
  }

  const trimmedDate = releaseDate.value.trim();
  if (trimmedDate.length > 0 && Number.isNaN(Date.parse(trimmedDate))) {
    validationError.value = "Please enter a valid release date.";
    return;
  }

  const trimmedCoverUrl = coverImageUrl.value.trim();
  if (trimmedCoverUrl.length > 0) {
    if (trimmedCoverUrl.length > 2048) {
      validationError.value =
        "Cover image URL cannot exceed 2048 characters.";
      return;
    }
    if (!isValidHttpUrl(trimmedCoverUrl)) {
      validationError.value =
        "Cover image URL must be a valid http:// or https:// URL.";
      return;
    }
  }

  submitting.value = true;
  try {
    const created = await itemStore.createItem({
      title: trimmedTitle,
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
      release_date: trimmedDate.length > 0 ? trimmedDate : null,
      cover_image_url: trimmedCoverUrl.length > 0 ? trimmedCoverUrl : null,
      folder_id: props.folderId,
    });

    if (created) {
      emit("created", created);
      emit("close");
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-labelledby="create-item-modal-title"
    @click.self="handleClose"
  >
    <div
      class="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
    >
      <div class="flex items-start justify-between gap-4">
        <div class="space-y-1">
          <span
            class="inline-block rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-300 ring-1 ring-indigo-500/30"
          >
            {{ folderName }}
          </span>
          <h2
            id="create-item-modal-title"
            class="text-lg font-bold text-white"
          >
            Add Item to {{ folderName }}
          </h2>
        </div>

        <button
          type="button"
          class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          aria-label="Close modal"
          @click="handleClose"
        >
          &times;
        </button>
      </div>

      <form class="mt-5 space-y-4" novalidate @submit.prevent="handleSubmit">
        <input type="hidden" :value="folderId" name="folder_id" />

        <div class="space-y-1.5">
          <label
            for="create-item-title"
            class="block text-sm font-medium text-slate-200"
          >
            Title <span class="text-rose-400">*</span>
          </label>
          <input
            id="create-item-title"
            v-model="title"
            type="text"
            maxlength="255"
            required
            placeholder="Enter title..."
            class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div class="space-y-1.5">
          <label
            for="create-item-description"
            class="block text-sm font-medium text-slate-200"
          >
            Description
            <span class="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="create-item-description"
            v-model="description"
            rows="3"
            maxlength="10000"
            placeholder="Brief synopsis or summary..."
            class="w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <label
              for="create-item-release-date"
              class="block text-sm font-medium text-slate-200"
            >
              Release Date
              <span class="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="create-item-release-date"
              v-model="releaseDate"
              type="date"
              class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="create-item-cover-url"
              class="block text-sm font-medium text-slate-200"
            >
              Cover Image URL
              <span class="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="create-item-cover-url"
              v-model="coverImageUrl"
              type="url"
              maxlength="2048"
              placeholder="https://example.com/cover.jpg"
              class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div
          v-if="validationError"
          class="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200"
          role="alert"
        >
          {{ validationError }}
        </div>

        <div
          v-if="itemStore.error"
          class="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200"
          role="alert"
        >
          {{ itemStore.error }}
        </div>

        <div class="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            :disabled="submitting"
            class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
            @click="handleClose"
          >
            Cancel
          </button>
          <button
            type="submit"
            :disabled="submitting"
            class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span
              v-if="submitting"
              class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
            />
            <span>{{ submitting ? "Adding..." : "Add Item" }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
