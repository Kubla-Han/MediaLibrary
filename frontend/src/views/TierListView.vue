<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import draggable from "vuedraggable";
import { apiClient } from "../api/client";
import { useAuthStore } from "../stores/authStore";
import { useFolderStore } from "../stores/folderStore";
import { useTierStore } from "../stores/tierStore";
import type { PaginatedItemsResponse } from "../types/media";
import {
  TIER_RANKS,
  type TierEntryPayload,
  type TierListDetail,
  type TierListItemRef,
  type TierRank,
} from "../types/tierlist";

interface TierRowConfig {
  rank: TierRank;
  label: string;
  badgeClass: string;
  rowBorderClass: string;
}

const TIER_ROWS: readonly TierRowConfig[] = [
  {
    rank: "S",
    label: "S",
    badgeClass: "bg-rose-500 text-slate-950",
    rowBorderClass: "border-rose-500/30",
  },
  {
    rank: "A",
    label: "A",
    badgeClass: "bg-orange-400 text-slate-950",
    rowBorderClass: "border-orange-400/30",
  },
  {
    rank: "B",
    label: "B",
    badgeClass: "bg-amber-300 text-slate-950",
    rowBorderClass: "border-amber-300/30",
  },
  {
    rank: "C",
    label: "C",
    badgeClass: "bg-emerald-400 text-slate-950",
    rowBorderClass: "border-emerald-400/30",
  },
  {
    rank: "D",
    label: "D",
    badgeClass: "bg-sky-400 text-slate-950",
    rowBorderClass: "border-sky-400/30",
  },
];

const props = defineProps<{
  id: string;
}>();

const router = useRouter();
const authStore = useAuthStore();
const folderStore = useFolderStore();
const tierStore = useTierStore();

const rankBuckets = reactive<Record<TierRank, TierListItemRef[]>>({
  S: [],
  A: [],
  B: [],
  C: [],
  D: [],
});

const unrankedPool = ref<TierListItemRef[]>([]);
const categoryItems = ref<TierListItemRef[]>([]);
const poolLoading = ref(false);
const saveSuccess = ref(false);
const isEditingTitle = ref(false);
const editedTitle = ref("");
const titleValidationError = ref<string | null>(null);

const tierList = computed(() => tierStore.currentList);

const canEdit = computed(() =>
  Boolean(
    authStore.user?.id &&
      tierList.value?.user.id &&
      authStore.user.id === tierList.value.user.id,
  ),
);

const folderSlug = computed(() => {
  if (tierList.value?.folder?.slug) return tierList.value.folder.slug;
  const matched = folderStore.folders.find(
    (folder) => folder.id === tierList.value?.folder_id,
  );
  return matched?.slug ?? folderStore.folders[0]?.slug ?? "";
});

const folderName = computed(() => {
  if (tierList.value?.folder?.name) return tierList.value.folder.name;
  const matched = folderStore.folders.find(
    (folder) => folder.id === tierList.value?.folder_id,
  );
  return matched?.name ?? "Folder";
});

function populateBoard(
  list: TierListDetail,
  allCategoryItems: TierListItemRef[],
): void {
  for (const rank of TIER_RANKS) {
    rankBuckets[rank] = [];
  }

  const rankedItemIds = new Set<string>();

  for (const entry of list.entries) {
    const rankKey = entry.tier_rank.toUpperCase() as TierRank;
    if (TIER_RANKS.includes(rankKey)) {
      rankBuckets[rankKey].push(entry.item);
      rankedItemIds.add(entry.item.id);
    }
  }

  unrankedPool.value = allCategoryItems.filter(
    (item) => !rankedItemIds.has(item.id),
  );
}

async function loadTierListAndPool(listId: string): Promise<void> {
  saveSuccess.value = false;
  isEditingTitle.value = false;
  titleValidationError.value = null;
  tierStore.clearError();

  const fetchedList = await tierStore.fetchTierListById(listId);
  if (!fetchedList) return;

  poolLoading.value = true;
  try {
    const response = await apiClient.get<PaginatedItemsResponse>("/api/items", {
      params: {
        folder_id: fetchedList.folder_id,
        page: 1,
        limit: 100,
      },
    });
    categoryItems.value = response.data.data.map((item) => ({
      id: item.id,
      title: item.title,
      cover_image_url: item.cover_image_url,
      folder_id: item.folder_id,
      release_date: item.release_date,
    }));
    populateBoard(fetchedList, categoryItems.value);
  } catch {
    // Still render existing ranked entries even if unranked pool fails to fetch.
    categoryItems.value = [];
    populateBoard(fetchedList, []);
  } finally {
    poolLoading.value = false;
  }
}

async function handleSave(): Promise<void> {
  if (!canEdit.value || !tierList.value) return;
  saveSuccess.value = false;
  tierStore.clearError();

  const entries: TierEntryPayload[] = [];
  for (const rank of TIER_RANKS) {
    for (const item of rankBuckets[rank]) {
      entries.push({
        item_id: item.id,
        tier_rank: rank,
      });
    }
  }

  const ok = await tierStore.saveTierEntries(tierList.value.id, entries);
  if (ok && tierStore.currentList) {
    populateBoard(tierStore.currentList, categoryItems.value);
    saveSuccess.value = true;
  }
}

function handleResetBoard(): void {
  if (!tierList.value) return;
  saveSuccess.value = false;
  populateBoard(tierList.value, categoryItems.value);
}

function startEditingTitle(): void {
  if (!tierList.value) return;
  editedTitle.value = tierList.value.title;
  titleValidationError.value = null;
  tierStore.clearError();
  isEditingTitle.value = true;
}

function cancelEditingTitle(): void {
  isEditingTitle.value = false;
  titleValidationError.value = null;
}

async function handleSaveTitle(): Promise<void> {
  if (!tierList.value) return;
  titleValidationError.value = null;

  const trimmed = editedTitle.value.trim();
  if (trimmed.length === 0) {
    titleValidationError.value = "Title cannot be empty.";
    return;
  }
  if (trimmed.length > 120) {
    titleValidationError.value = "Title cannot exceed 120 characters.";
    return;
  }

  const ok = await tierStore.updateTierListTitle(tierList.value.id, trimmed);
  if (ok) {
    isEditingTitle.value = false;
  }
}

async function handleDeleteList(): Promise<void> {
  if (!canEdit.value || !tierList.value) return;
  const confirmed = window.confirm(
    `Delete "${tierList.value.title}"? This action cannot be undone.`,
  );
  if (!confirmed) return;

  const targetSlug = folderSlug.value;
  const ok = await tierStore.deleteTierList(tierList.value.id);
  if (ok) {
    if (targetSlug) {
      await router.push({
        name: "tier-category",
        params: { slug: targetSlug },
      });
    } else {
      await router.push({ name: "home" });
    }
  }
}

onMounted(() => {
  void loadTierListAndPool(props.id);
});

watch(
  () => props.id,
  (newId, oldId) => {
    if (newId !== oldId) {
      void loadTierListAndPool(newId);
    }
  },
);
</script>

<template>
  <section class="space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <RouterLink
        :to="
          folderSlug
            ? { name: 'tier-category', params: { slug: folderSlug } }
            : { name: 'home' }
        "
        class="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-indigo-300"
      >
        <span>&larr;</span>
        <span>Back to Tier Lists</span>
      </RouterLink>
    </div>

    <!-- Loading Skeleton -->
    <div
      v-if="tierStore.loading && !tierList"
      class="space-y-4"
      aria-busy="true"
    >
      <div class="h-24 animate-pulse rounded-2xl bg-slate-900" />
      <div
        v-for="n in 5"
        :key="n"
        class="h-24 animate-pulse rounded-xl bg-slate-900"
      />
    </div>

    <!-- Error State -->
    <div
      v-else-if="!tierList && tierStore.error"
      class="flex items-center justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200"
      role="alert"
    >
      <div>
        <p class="font-semibold text-rose-100">Unable to load tier list</p>
        <p class="text-rose-300/90">{{ tierStore.error }}</p>
      </div>
      <button
        type="button"
        class="rounded-lg bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
        @click="loadTierListAndPool(props.id)"
      >
        Retry
      </button>
    </div>

    <!-- Loaded Tier List Board -->
    <template v-else-if="tierList">
      <header
        class="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 sm:flex-row sm:items-center"
      >
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2.5">
            <span
              class="rounded-full bg-indigo-500/15 px-3 py-0.5 text-xs font-semibold uppercase tracking-wide text-indigo-300 ring-1 ring-indigo-500/30"
            >
              {{ folderName }}
            </span>
            <span
              v-if="!canEdit"
              class="rounded-full border border-slate-700 bg-slate-800 px-3 py-0.5 text-xs font-medium text-slate-300"
            >
              Read-only view
            </span>
          </div>

          <div v-if="isEditingTitle && canEdit" class="space-y-2">
            <form
              class="flex flex-wrap items-center gap-2"
              @submit.prevent="handleSaveTitle"
            >
              <input
                v-model="editedTitle"
                type="text"
                maxlength="120"
                aria-label="Tier list title"
                class="w-full max-w-md rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-lg font-bold text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="submit"
                :disabled="tierStore.saving"
                class="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
              >
                Save Title
              </button>
              <button
                type="button"
                :disabled="tierStore.saving"
                class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                @click="cancelEditingTitle"
              >
                Cancel
              </button>
            </form>
            <p
              v-if="titleValidationError"
              class="text-xs text-amber-300"
              role="alert"
            >
              {{ titleValidationError }}
            </p>
          </div>
          <h1
            v-else
            class="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          >
            {{ tierList.title }}
          </h1>

          <p class="text-sm text-slate-400">
            Created by
            <RouterLink
              :to="{
                name: 'user-profile',
                params: { username: tierList.user.username },
              }"
              class="font-semibold text-indigo-300 hover:underline"
            >
              {{ tierList.user.username }}
            </RouterLink>
          </p>
        </div>

        <div v-if="canEdit" class="flex flex-wrap items-center gap-2.5">
          <button
            v-if="!isEditingTitle"
            type="button"
            :disabled="tierStore.saving"
            class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-indigo-500/60 hover:text-white disabled:opacity-50"
            @click="startEditingTitle"
          >
            Edit Title
          </button>
          <button
            type="button"
            :disabled="tierStore.saving"
            class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-sm font-medium text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
            @click="handleDeleteList"
          >
            Delete List
          </button>
          <button
            type="button"
            :disabled="tierStore.saving"
            class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-50"
            @click="handleResetBoard"
          >
            Reset
          </button>
          <button
            type="button"
            :disabled="tierStore.saving"
            class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            @click="handleSave"
          >
            <span
              v-if="tierStore.saving"
              class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
            />
            <span>{{ tierStore.saving ? "Saving..." : "Save Tier List" }}</span>
          </button>
        </div>
      </header>

      <div
        v-if="tierStore.error"
        class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
        role="alert"
      >
        {{ tierStore.error }}
      </div>

      <div
        v-if="saveSuccess"
        class="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200"
        role="status"
      >
        Tier list rankings saved successfully!
      </div>

      <!-- Tier Rows (S, A, B, C, D) -->
      <div class="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950">
        <div
          v-for="tier in TIER_ROWS"
          :key="tier.rank"
          class="flex flex-col border-b border-slate-800 last:border-b-0 sm:flex-row"
        >
          <!-- Colored Rank Badge -->
          <div
            class="flex shrink-0 items-center justify-center py-3 text-xl font-extrabold tracking-wider sm:w-24 sm:py-0"
            :class="tier.badgeClass"
          >
            {{ tier.label }}
          </div>

          <!-- Draggable Rank Dropzone -->
          <draggable
            v-model="rankBuckets[tier.rank]"
            group="tier-items"
            item-key="id"
            :disabled="!canEdit"
            :animation="180"
            ghost-class="opacity-40"
            class="flex min-h-[104px] flex-1 flex-wrap items-center gap-2.5 bg-slate-900/60 p-3"
          >
            <template #item="{ element }">
              <div
                class="group relative flex h-24 w-16 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-700 bg-slate-800 shadow-sm transition"
                :class="
                  canEdit
                    ? 'cursor-grab hover:border-indigo-400 active:cursor-grabbing'
                    : 'cursor-default'
                "
                :title="element.title"
              >
                <img
                  v-if="element.cover_image_url"
                  :src="element.cover_image_url"
                  :alt="element.title"
                  class="h-full w-full object-cover"
                />
                <div
                  v-else
                  class="flex h-full w-full items-center justify-center p-1 text-center text-[10px] font-semibold leading-tight text-slate-200"
                >
                  {{ element.title }}
                </div>

                <div
                  class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-1 py-1 opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <p class="truncate text-[10px] font-medium text-white">
                    {{ element.title }}
                  </p>
                </div>
              </div>
            </template>
          </draggable>
        </div>
      </div>

      <!-- Unranked Pool -->
      <section
        aria-labelledby="unranked-pool-heading"
        class="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="unranked-pool-heading"
              class="text-base font-semibold text-white"
            >
              Unranked Pool
            </h2>
            <p class="text-xs text-slate-400">
              {{
                canEdit
                  ? "Drag items from here into any tier above, or drag items back to unrank them."
                  : "Remaining unranked items in this category."
              }}
            </p>
          </div>
          <span class="text-xs font-medium text-slate-400">
            {{ unrankedPool.length }} unranked
          </span>
        </div>

        <div
          v-if="poolLoading"
          class="flex min-h-[112px] items-center justify-center text-xs text-slate-400"
        >
          Loading category items...
        </div>

        <draggable
          v-else
          v-model="unrankedPool"
          group="tier-items"
          item-key="id"
          :disabled="!canEdit"
          :animation="180"
          ghost-class="opacity-40"
          class="flex min-h-[112px] flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-700/80 bg-slate-950/60 p-3"
        >
          <template #item="{ element }">
            <div
              class="group relative flex h-24 w-16 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-700 bg-slate-800 shadow-sm transition"
              :class="
                canEdit
                  ? 'cursor-grab hover:border-indigo-400 active:cursor-grabbing'
                  : 'cursor-default'
              "
              :title="element.title"
            >
              <img
                v-if="element.cover_image_url"
                :src="element.cover_image_url"
                :alt="element.title"
                class="h-full w-full object-cover"
              />
              <div
                v-else
                class="flex h-full w-full items-center justify-center p-1 text-center text-[10px] font-semibold leading-tight text-slate-200"
              >
                {{ element.title }}
              </div>

              <div
                class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-1 py-1 opacity-0 transition-opacity group-hover:opacity-100"
              >
                <p class="truncate text-[10px] font-medium text-white">
                  {{ element.title }}
                </p>
              </div>
            </div>
          </template>
        </draggable>
      </section>
    </template>
  </section>
</template>
