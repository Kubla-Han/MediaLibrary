<script setup lang="ts">
import axios from "axios";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { apiClient } from "../api/client";

interface SearchUserResult {
  id: string;
  username: string;
  avatar_url: string | null;
}

interface SearchFolderResult {
  id: string;
  name: string;
  slug: string;
  is_public: boolean;
  user: {
    id: string;
    username: string;
  };
}

interface SearchItemResult {
  id: string;
  title: string;
  cover_image_url: string | null;
  release_date: string | null;
  folder: {
    id: string;
    name: string;
    slug: string;
  };
}

interface GlobalSearchPayload {
  users: SearchUserResult[];
  folders: SearchFolderResult[];
  items: SearchItemResult[];
}

type FlatNavTarget =
  | { kind: "item"; id: string }
  | { kind: "folder"; slug: string }
  | { kind: "user"; username: string };

const DEBOUNCE_MS = 250;

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const router = useRouter();

const inputRef = ref<HTMLInputElement | null>(null);
const query = ref("");
const loading = ref(false);
const error = ref<string | null>(null);
const results = ref<GlobalSearchPayload>({
  users: [],
  folders: [],
  items: [],
});
const activeIndex = ref(0);

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let latestRequestId = 0;

const totalResults = computed(
  () =>
    results.value.items.length +
    results.value.folders.length +
    results.value.users.length,
);

const flatTargets = computed<FlatNavTarget[]>(() => {
  const list: FlatNavTarget[] = [];
  for (const item of results.value.items) {
    list.push({ kind: "item", id: item.id });
  }
  for (const folder of results.value.folders) {
    list.push({ kind: "folder", slug: folder.slug });
  }
  for (const user of results.value.users) {
    list.push({ kind: "user", username: user.username });
  }
  return list;
});

function resolveAvatarUrl(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw;
  }
  const baseUrl = (
    apiClient.defaults.baseURL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

function resetState(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  latestRequestId++;
  query.value = "";
  loading.value = false;
  error.value = null;
  results.value = { users: [], folders: [], items: [] };
  activeIndex.value = 0;
}

async function runSearch(trimmedQuery: string): Promise<void> {
  const requestId = ++latestRequestId;
  loading.value = true;
  error.value = null;

  try {
    const response = await apiClient.get<{ data: GlobalSearchPayload }>(
      "/api/search",
      { params: { q: trimmedQuery } },
    );

    if (requestId !== latestRequestId) return;
    results.value = response.data.data;
    activeIndex.value = 0;
  } catch (err) {
    if (requestId !== latestRequestId) return;
    results.value = { users: [], folders: [], items: [] };
    if (axios.isAxiosError(err)) {
      const apiMsg = (
        err.response?.data as { error?: { message?: string } } | undefined
      )?.error?.message;
      error.value = apiMsg ?? err.message ?? "Search failed.";
    } else if (err instanceof Error) {
      error.value = err.message;
    } else {
      error.value = "Search failed.";
    }
  } finally {
    if (requestId === latestRequestId) {
      loading.value = false;
    }
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      resetState();
      await nextTick();
      inputRef.value?.focus();
    } else if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  },
);

watch(query, (nextValue) => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }

  const trimmed = nextValue.trim();
  if (trimmed.length === 0) {
    latestRequestId++;
    loading.value = false;
    error.value = null;
    results.value = { users: [], folders: [], items: [] };
    activeIndex.value = 0;
    return;
  }

  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void runSearch(trimmed);
  }, DEBOUNCE_MS);
});

onBeforeUnmount(() => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
});

async function navigateToTarget(target: FlatNavTarget): Promise<void> {
  emit("close");
  if (target.kind === "item") {
    await router.push({ name: "item-detail", params: { id: target.id } });
  } else if (target.kind === "folder") {
    await router.push({ name: "category-items", params: { slug: target.slug } });
  } else {
    await router.push({
      name: "user-profile",
      params: { username: target.username },
    });
  }
}

function handleInputKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.preventDefault();
    emit("close");
    return;
  }

  const total = flatTargets.value.length;
  if (total === 0) return;

  if (event.key === "ArrowDown") {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % total;
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + total) % total;
  } else if (event.key === "Enter") {
    const selected = flatTargets.value[activeIndex.value];
    if (selected) {
      event.preventDefault();
      void navigateToTarget(selected);
    }
  }
}

function getFlatIndex(
  kind: "item" | "folder" | "user",
  localIdx: number,
): number {
  if (kind === "item") return localIdx;
  if (kind === "folder") return results.value.items.length + localIdx;
  return results.value.items.length + results.value.folders.length + localIdx;
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[60] flex items-start justify-center bg-black/75 p-4 pt-16 backdrop-blur-sm sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
      @click.self="emit('close')"
    >
      <div
        class="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] shadow-2xl"
      >
        <!-- Search Input Row -->
        <div
          class="flex items-center gap-3 border-b border-[var(--border-color)] px-4 py-3.5"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-5 w-5 shrink-0 text-indigo-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="2"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>

          <input
            ref="inputRef"
            v-model="query"
            type="search"
            maxlength="100"
            placeholder="Search items, folders, or users..."
            aria-label="Global search query"
            class="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none sm:text-base"
            @keydown="handleInputKeydown"
          />

          <span
            v-if="loading"
            class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-indigo-400/30 border-t-indigo-400"
          />

          <button
            type="button"
            class="rounded-lg border border-[var(--border-color)] bg-[var(--app-bg)] px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:text-white"
            @click="emit('close')"
          >
            Esc
          </button>
        </div>

        <!-- Results Body -->
        <div class="max-h-[60vh] overflow-y-auto p-3">
          <div
            v-if="error"
            class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            role="alert"
          >
            {{ error }}
          </div>

          <div
            v-else-if="query.trim().length === 0"
            class="px-4 py-10 text-center text-sm text-slate-400"
          >
            Type to jump to any media item, custom folder, or user profile.
          </div>

          <div
            v-else-if="!loading && totalResults === 0"
            class="px-4 py-10 text-center text-sm text-slate-400"
          >
            No matching items, folders, or users for "{{ query.trim() }}".
          </div>

          <div v-else class="space-y-4">
            <!-- Items Group -->
            <div v-if="results.items.length > 0" class="space-y-1.5">
              <p
                class="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                Items
              </p>
              <button
                v-for="(item, idx) in results.items"
                :key="item.id"
                type="button"
                class="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition"
                :class="
                  activeIndex === getFlatIndex('item', idx)
                    ? 'bg-indigo-600/20 text-white ring-1 ring-indigo-500/50'
                    : 'hover:bg-[var(--app-bg)]'
                "
                @mouseenter="activeIndex = getFlatIndex('item', idx)"
                @click="navigateToTarget({ kind: 'item', id: item.id })"
              >
                <div
                  class="h-10 w-7 shrink-0 overflow-hidden rounded border border-[var(--border-color)] bg-[var(--app-bg)]"
                >
                  <img
                    v-if="item.cover_image_url"
                    :src="item.cover_image_url"
                    :alt="item.title"
                    class="h-full w-full object-cover"
                  />
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-slate-100">
                    {{ item.title }}
                  </p>
                  <p class="truncate text-xs text-slate-400">
                    {{ item.folder.name }}
                    <template v-if="item.release_date">
                      &middot; {{ new Date(item.release_date).getUTCFullYear() }}
                    </template>
                  </p>
                </div>
                <span class="text-xs text-indigo-300">Item &rarr;</span>
              </button>
            </div>

            <!-- Folders Group -->
            <div v-if="results.folders.length > 0" class="space-y-1.5">
              <p
                class="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                Folders
              </p>
              <button
                v-for="(folder, idx) in results.folders"
                :key="folder.id"
                type="button"
                class="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition"
                :class="
                  activeIndex === getFlatIndex('folder', idx)
                    ? 'bg-indigo-600/20 text-white ring-1 ring-indigo-500/50'
                    : 'hover:bg-[var(--app-bg)]'
                "
                @mouseenter="activeIndex = getFlatIndex('folder', idx)"
                @click="navigateToTarget({ kind: 'folder', slug: folder.slug })"
              >
                <span
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
                    />
                  </svg>
                </span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-slate-100">
                    {{ folder.name }}
                  </p>
                  <p class="truncate text-xs text-slate-400">
                    by {{ folder.user.username }}
                    <span v-if="!folder.is_public">&middot; Private</span>
                  </p>
                </div>
                <span class="text-xs text-indigo-300">Folder &rarr;</span>
              </button>
            </div>

            <!-- Users Group -->
            <div v-if="results.users.length > 0" class="space-y-1.5">
              <p
                class="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                Users
              </p>
              <button
                v-for="(user, idx) in results.users"
                :key="user.id"
                type="button"
                class="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition"
                :class="
                  activeIndex === getFlatIndex('user', idx)
                    ? 'bg-indigo-600/20 text-white ring-1 ring-indigo-500/50'
                    : 'hover:bg-[var(--app-bg)]'
                "
                @mouseenter="activeIndex = getFlatIndex('user', idx)"
                @click="
                  navigateToTarget({ kind: 'user', username: user.username })
                "
              >
                <div
                  class="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-500/20 text-xs font-bold uppercase text-indigo-300"
                >
                  <img
                    v-if="resolveAvatarUrl(user.avatar_url)"
                    :src="resolveAvatarUrl(user.avatar_url) ?? undefined"
                    :alt="user.username"
                    class="h-full w-full object-cover"
                  />
                  <span v-else>{{ user.username.slice(0, 1) }}</span>
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-slate-100">
                    {{ user.username }}
                  </p>
                  <p class="text-xs text-slate-400">User Profile</p>
                </div>
                <span class="text-xs text-indigo-300">Profile &rarr;</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
