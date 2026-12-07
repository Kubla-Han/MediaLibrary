<script setup lang="ts">
import axios from "axios";
import { ref, watch } from "vue";
import { apiClient } from "../api/client";
import { useItemStore } from "../stores/itemStore";
import { useToastStore } from "../stores/toastStore";
import type {
  MediaItem,
  MetadataSearchResult,
  MetadataSearchType,
} from "../types/media";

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
const toastStore = useToastStore();

const METADATA_TYPE_OPTIONS: ReadonlyArray<{
  value: MetadataSearchType;
  label: string;
}> = [
  { value: "movie", label: "Movie / TV" },
  { value: "book", label: "Book" },
  { value: "game", label: "Game" },
];

// Section 1: External Metadata Search state
const searchType = ref<MetadataSearchType>("movie");
const searchQuery = ref("");
const searching = ref(false);
const hasSearched = ref(false);
const searchError = ref<string | null>(null);
const searchResults = ref<MetadataSearchResult[]>([]);
const selectedExternalId = ref<string | null>(null);
const brokenImageIds = ref<Set<string>>(new Set());

// Section 2: Item Form state
const title = ref("");
const description = ref("");
const releaseDate = ref("");
const coverImageUrl = ref("");
const validationError = ref<string | null>(null);
const submitting = ref(false);

function inferDefaultType(folderName: string): MetadataSearchType {
  const lower = folderName.toLowerCase();
  if (lower.includes("book") || lower.includes("книг") || lower.includes("read")) {
    return "book";
  }
  if (lower.includes("game") || lower.includes("игр")) {
    return "game";
  }
  return "movie";
}

function resetModal(): void {
  searchType.value = inferDefaultType(props.folderName);
  searchQuery.value = "";
  searching.value = false;
  hasSearched.value = false;
  searchError.value = null;
  searchResults.value = [];
  selectedExternalId.value = null;
  brokenImageIds.value = new Set();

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
      resetModal();
    }
  },
);

function handleClose(): void {
  if (submitting.value) return;
  itemStore.clearError();
  emit("close");
}

function extractSearchErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const apiMessage = (
      err.response?.data as { error?: { message?: string } } | undefined
    )?.error?.message;
    if (apiMessage) return apiMessage;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return "Failed to search external metadata.";
}

async function handleSearch(): Promise<void> {
  const trimmed = searchQuery.value.trim();
  searchError.value = null;

  if (trimmed.length === 0) {
    searchError.value = "Enter a title or keyword to search.";
    return;
  }

  searching.value = true;
  hasSearched.value = false;
  selectedExternalId.value = null;
  brokenImageIds.value = new Set();

  try {
    const response = await apiClient.get<{ data: MetadataSearchResult[] }>(
      "/api/metadata/search",
      {
        params: {
          query: trimmed,
          type: searchType.value,
        },
      },
    );
    searchResults.value = response.data.data;
    hasSearched.value = true;
  } catch (err) {
    searchResults.value = [];
    const msg = extractSearchErrorMessage(err);
    searchError.value = msg;
    toastStore.error(msg);
  } finally {
    searching.value = false;
  }
}

function handleSelectResult(result: MetadataSearchResult): void {
  selectedExternalId.value = result.external_id;
  title.value = result.title;
  description.value = result.description ?? "";
  releaseDate.value = result.release_date ?? "";
  coverImageUrl.value = result.cover_image_url ?? "";
  validationError.value = null;
  itemStore.clearError();
}

function markImageBroken(externalId: string): void {
  const next = new Set(brokenImageIds.value);
  next.add(externalId);
  brokenImageIds.value = next;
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
      toastStore.success(`"${created.title}" added to ${props.folderName}.`);
      emit("created", created);
      emit("close");
    } else if (itemStore.error) {
      toastStore.error(itemStore.error);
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
      class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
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

      <!-- Section 1: Auto-Fetch External Metadata -->
      <section
        class="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4"
        aria-labelledby="metadata-search-heading"
      >
        <div class="flex items-center justify-between gap-2">
          <h3
            id="metadata-search-heading"
            class="text-xs font-semibold uppercase tracking-wider text-indigo-300"
          >
            1. Search &amp; Auto-Fill (Optional)
          </h3>
          <span class="text-[11px] text-slate-400">
            Click a result to populate the form
          </span>
        </div>

        <form
          class="mt-3 flex flex-col gap-2.5 sm:flex-row"
          @submit.prevent="handleSearch"
        >
          <select
            v-model="searchType"
            aria-label="Media type"
            class="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 sm:w-36"
          >
            <option
              v-for="option in METADATA_TYPE_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>

          <input
            v-model="searchQuery"
            type="search"
            maxlength="120"
            placeholder="Search by title (e.g., Dune, Hades)..."
            aria-label="Search query"
            class="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />

          <button
            type="submit"
            :disabled="searching"
            class="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-600/20 px-4 py-2 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span
              v-if="searching"
              class="h-4 w-4 animate-spin rounded-full border-2 border-indigo-200/30 border-t-indigo-200"
            />
            <span>{{ searching ? "Searching..." : "Search" }}</span>
          </button>
        </form>

        <div
          v-if="searchError"
          class="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200"
          role="alert"
        >
          {{ searchError }}
        </div>

        <div
          v-else-if="hasSearched && searchResults.length === 0"
          class="mt-3 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-xs text-slate-400"
        >
          No matching results found. Try another keyword or fill out the details manually below.
        </div>

        <div
          v-if="searchResults.length > 0"
          class="mt-3 flex gap-3 overflow-x-auto pb-2"
        >
          <button
            v-for="result in searchResults"
            :key="result.external_id"
            type="button"
            class="group flex w-28 shrink-0 flex-col overflow-hidden rounded-xl border text-left transition"
            :class="
              selectedExternalId === result.external_id
                ? 'border-indigo-500 bg-indigo-950/40 ring-2 ring-indigo-500/50'
                : 'border-slate-800 bg-slate-900 hover:border-slate-600'
            "
            @click="handleSelectResult(result)"
          >
            <div
              class="relative aspect-[2/3] w-full overflow-hidden bg-slate-950"
            >
              <img
                v-if="
                  result.cover_image_url &&
                  !brokenImageIds.has(result.external_id)
                "
                :src="result.cover_image_url"
                :alt="result.title"
                loading="lazy"
                class="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                @error="markImageBroken(result.external_id)"
              />
              <div
                v-else
                class="flex h-full w-full items-center justify-center px-2 text-center text-[11px] font-medium text-slate-500"
              >
                No Cover
              </div>
            </div>

            <div class="flex flex-1 flex-col justify-between p-2">
              <p
                class="line-clamp-2 text-xs font-medium leading-snug text-slate-100"
              >
                {{ result.title }}
              </p>
              <span
                v-if="result.release_date"
                class="mt-1 text-[10px] text-slate-400"
              >
                {{ result.release_date.slice(0, 4) }}
              </span>
            </div>
          </button>
        </div>
      </section>

      <!-- Section 2: Manual / Auto-Filled Item Form -->
      <form
        class="mt-5 space-y-4"
        novalidate
        aria-labelledby="item-details-heading"
        @submit.prevent="handleSubmit"
      >
        <div class="flex items-center justify-between">
          <h3
            id="item-details-heading"
            class="text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            2. Item Details
          </h3>
          <span
            v-if="selectedExternalId"
            class="text-[11px] font-medium text-emerald-400"
          >
            Auto-filled from search
          </span>
        </div>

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
