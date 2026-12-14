<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import draggable from "vuedraggable";
import { apiClient } from "../api/client";
import ConfirmModal from "../components/ConfirmModal.vue";
import ContentCard from "../components/ContentCard.vue";
import CreateItemModal from "../components/CreateItemModal.vue";
import PromptModal from "../components/PromptModal.vue";
import SkeletonLoader from "../components/SkeletonLoader.vue";
import { useAuthStore } from "../stores/authStore";
import { useFolderStore } from "../stores/folderStore";
import { useItemStore } from "../stores/itemStore";
import { useToastStore } from "../stores/toastStore";
import type { ViewLayout } from "../types/auth";
import type { MediaItem, TrackingStatusValue } from "../types/media";

type FolderSortOption =
  | "CUSTOM"
  | "CREATED_DESC"
  | "CREATED_ASC"
  | "TITLE_ASC"
  | "TITLE_DESC"
  | "RELEASE_DESC"
  | "RELEASE_ASC";

type StatusFilterOption = "ALL" | TrackingStatusValue;

const SORT_OPTIONS: ReadonlyArray<{ value: FolderSortOption; label: string }> = [
  { value: "CUSTOM", label: "Custom Order (Manual)" },
  { value: "CREATED_DESC", label: "Date Added (Newest)" },
  { value: "CREATED_ASC", label: "Date Added (Oldest)" },
  { value: "TITLE_ASC", label: "Title (A-Z)" },
  { value: "TITLE_DESC", label: "Title (Z-A)" },
  { value: "RELEASE_DESC", label: "Release Date (Newest)" },
  { value: "RELEASE_ASC", label: "Release Date (Oldest)" },
];

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  value: StatusFilterOption;
  label: string;
}> = [
  { value: "ALL", label: "All Statuses" },
  { value: "PLAN_TO_WATCH", label: "Plan to Watch" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "DROPPED", label: "Dropped" },
];

const props = defineProps<{
  slug: string;
}>();

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const folderStore = useFolderStore();
const itemStore = useItemStore();
const toastStore = useToastStore();

const showCreateModal = ref(false);
const showRenameModal = ref(false);
const showDeleteModal = ref(false);
const showCollaboratorsModal = ref(false);
const collaboratorUsername = ref("");
const loadedThumbIds = ref<Set<string>>(new Set());
const viewLayout = ref<ViewLayout>(authStore.user?.default_layout ?? "GRID");
const sortBy = ref<FolderSortOption>("CUSTOM");
const statusFilter = ref<StatusFilterOption>("ALL");
const draggableItems = ref<MediaItem[]>([]);

watch(
  () => authStore.user?.default_layout,
  (nextLayout) => {
    if (nextLayout) {
      viewLayout.value = nextLayout;
    }
  },
);

const currentFolder = computed(() => folderStore.findFolderBySlug(props.slug));
const collaborators = computed(() => currentFolder.value?.collaborators ?? []);

const isFolderOwner = computed(() =>
  Boolean(
    authStore.user?.id &&
      currentFolder.value?.user_id &&
      authStore.user.id === currentFolder.value.user_id,
  ),
);

const isFolderCollaborator = computed(() =>
  Boolean(
    authStore.user?.id &&
      collaborators.value.some((collab) => collab.user_id === authStore.user?.id),
  ),
);

const canEditFolder = computed(
  () => isFolderOwner.value || isFolderCollaborator.value,
);

const searchQuery = computed(() => {
  const raw = route.query["search"];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
});

function parseTimestamp(raw?: string | null): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
}

const displayedItems = computed<MediaItem[]>(() => {
  const filtered =
    statusFilter.value === "ALL"
      ? itemStore.items
      : itemStore.items.filter(
          (item) => item.user_status?.status === statusFilter.value,
        );

  return [...filtered].sort((a, b) => {
    switch (sortBy.value) {
      case "CUSTOM": {
        const posDiff = (a.position ?? 0) - (b.position ?? 0);
        if (posDiff !== 0) return posDiff;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      }
      case "TITLE_ASC":
        return a.title.localeCompare(b.title);
      case "TITLE_DESC":
        return b.title.localeCompare(a.title);
      case "CREATED_ASC":
        return Date.parse(a.created_at) - Date.parse(b.created_at);
      case "CREATED_DESC":
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      case "RELEASE_DESC": {
        const aTime = parseTimestamp(a.release_date);
        const bTime = parseTimestamp(b.release_date);
        if (aTime === null && bTime === null) return 0;
        if (aTime === null) return 1;
        if (bTime === null) return -1;
        return bTime - aTime;
      }
      case "RELEASE_ASC": {
        const aTime = parseTimestamp(a.release_date);
        const bTime = parseTimestamp(b.release_date);
        if (aTime === null && bTime === null) return 0;
        if (aTime === null) return 1;
        if (bTime === null) return -1;
        return aTime - bTime;
      }
    }
  });
});

watch(
  displayedItems,
  (next) => {
    draggableItems.value = [...next];
  },
  { immediate: true },
);

const canDragReorder = computed(
  () =>
    canEditFolder.value &&
    sortBy.value === "CUSTOM" &&
    !searchQuery.value &&
    statusFilter.value === "ALL" &&
    draggableItems.value.length > 1,
);

function resetControls(): void {
  sortBy.value = "CUSTOM";
  statusFilter.value = "ALL";
}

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

async function loadFolderItems(page = 1): Promise<void> {
  if (!currentFolder.value) return;
  await itemStore.fetchItems({
    folder_id: currentFolder.value.id,
    search: searchQuery.value,
    page,
    limit: 50,
  });
}

async function clearSearch(): Promise<void> {
  await router.push({
    name: "category-items",
    params: { slug: props.slug },
  });
}

async function handleItemCreated(): Promise<void> {
  await loadFolderItems(1);
}

function handleEditFolder(): void {
  if (!currentFolder.value || !isFolderOwner.value) return;
  folderStore.clearError();
  showRenameModal.value = true;
}

async function confirmRenameFolder(nextName: string): Promise<void> {
  if (!currentFolder.value || !isFolderOwner.value) return;
  if (nextName === currentFolder.value.name) {
    showRenameModal.value = false;
    return;
  }

  const updated = await folderStore.updateFolder(
    currentFolder.value.id,
    nextName,
  );
  if (updated) {
    showRenameModal.value = false;
    toastStore.success(`Folder renamed to "${updated.name}".`);
    if (updated.slug !== props.slug) {
      await router.replace({
        name: "category-items",
        params: { slug: updated.slug },
        query: route.query,
      });
    }
  } else if (folderStore.error) {
    toastStore.error(folderStore.error);
  }
}

function handleDeleteFolder(): void {
  if (!currentFolder.value || !isFolderOwner.value) return;
  folderStore.clearError();
  showDeleteModal.value = true;
}

async function confirmDeleteFolder(): Promise<void> {
  if (!currentFolder.value || !isFolderOwner.value) return;
  const deletedName = currentFolder.value.name;

  const ok = await folderStore.deleteFolder(currentFolder.value.id);
  if (ok) {
    showDeleteModal.value = false;
    toastStore.success(`Folder "${deletedName}" deleted.`);
    await router.push({ name: "home" });
  } else if (folderStore.error) {
    toastStore.error(folderStore.error);
  }
}

async function handleAddCollaborator(): Promise<void> {
  if (!currentFolder.value || !isFolderOwner.value) return;
  const trimmed = collaboratorUsername.value.trim();
  if (!trimmed) {
    toastStore.error("Enter a username to invite.");
    return;
  }

  const added = await folderStore.addCollaborator(
    currentFolder.value.id,
    trimmed,
  );
  if (added) {
    collaboratorUsername.value = "";
    toastStore.success(`Added ${added.user.username} as collaborator.`);
  } else if (folderStore.error) {
    toastStore.error(folderStore.error);
  }
}

async function handleRemoveCollaborator(
  userId: string,
  username: string,
): Promise<void> {
  if (!currentFolder.value) return;
  const isSelf = authStore.user?.id === userId;
  if (!isFolderOwner.value && !isSelf) return;

  const ok = await folderStore.removeCollaborator(
    currentFolder.value.id,
    userId,
  );
  if (ok) {
    if (isSelf) {
      showCollaboratorsModal.value = false;
      toastStore.info(`Left "${currentFolder.value.name}".`);
      if (!currentFolder.value.is_public) {
        await folderStore.fetchFolders(true);
        await router.push({ name: "home" });
      }
    } else {
      toastStore.info(`Removed ${username} from collaborators.`);
    }
  } else if (folderStore.error) {
    toastStore.error(folderStore.error);
  }
}

async function handleReorderEnd(): Promise<void> {
  if (!currentFolder.value || !canDragReorder.value) return;
  const orderedIds = draggableItems.value.map((item) => item.id);

  // Optimistically sync local position values
  const positionById = new Map<string, number>();
  orderedIds.forEach((id, idx) => positionById.set(id, idx));
  itemStore.items = itemStore.items.map((item) => {
    const pos = positionById.get(item.id);
    return pos !== undefined ? { ...item, position: pos } : item;
  });

  const ok = await folderStore.reorderFolderItems(
    currentFolder.value.id,
    orderedIds,
  );
  if (ok) {
    toastStore.success("Folder order saved.");
  } else {
    toastStore.error(folderStore.error ?? "Failed to save item order.");
    await loadFolderItems(itemStore.meta?.page ?? 1);
  }
}

function markThumbLoaded(itemId: string): void {
  const next = new Set(loadedThumbIds.value);
  next.add(itemId);
  loadedThumbIds.value = next;
}

onMounted(async () => {
  await folderStore.fetchFolders(false);
  if (currentFolder.value) {
    await loadFolderItems(1);
  }
});

watch(
  [() => currentFolder.value?.id, searchQuery],
  ([folderId], [prevFolderId]) => {
    if (folderId !== prevFolderId) {
      statusFilter.value = "ALL";
      sortBy.value = "CUSTOM";
    }
    if (folderId) {
      void loadFolderItems(1);
    }
  },
);
</script>

<template>
  <section class="space-y-6">
    <div
      v-if="folderStore.loading && !folderStore.loaded"
      class="space-y-6"
      aria-busy="true"
    >
      <div class="h-24 animate-pulse rounded-2xl bg-slate-900" />
      <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        <div
          v-for="n in 4"
          :key="n"
          class="aspect-[2/3] animate-pulse rounded-xl bg-slate-800"
        />
      </div>
    </div>

    <div
      v-else-if="!currentFolder"
      class="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center"
    >
      <h1 class="text-xl font-bold text-white">Folder Not Found</h1>
      <p class="mt-2 text-sm text-slate-400">
        No accessible folder matching "{{ slug }}" was found.
      </p>
      <RouterLink
        to="/"
        class="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500"
      >
        Back to Home
      </RouterLink>
    </div>

    <template v-else>
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-color)] pb-4">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Folder Shelf
            </p>
            <span
              v-if="!currentFolder.is_public"
              class="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300"
            >
              Private
            </span>
            <span
              v-if="collaborators.length > 0"
              class="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-300"
            >
              Collaborative ({{ collaborators.length }})
            </span>
          </div>
          <h1 class="text-2xl font-bold text-white sm:text-3xl">
            {{ currentFolder.name }}
          </h1>
          <p class="text-xs text-slate-400">
            Curated by
            <RouterLink
              :to="{
                name: 'user-profile',
                params: { username: currentFolder.user.username },
              }"
              class="font-medium text-indigo-300 hover:underline"
            >
              {{ currentFolder.user.username }}
            </RouterLink>
            <template v-if="collaborators.length > 0">
              &middot; {{ collaborators.length }}
              {{ collaborators.length === 1 ? "collaborator" : "collaborators" }}
            </template>
          </p>
          <div
            v-if="searchQuery"
            class="flex flex-wrap items-center gap-2 pt-1 text-sm text-slate-300"
          >
            <span>
              Showing results for:
              <span class="font-semibold text-indigo-300">'{{ searchQuery }}'</span>
            </span>
            <button
              type="button"
              class="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500 hover:text-white"
              @click="clearSearch"
            >
              Clear
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <span v-if="itemStore.meta" class="text-sm text-slate-400">
            {{ itemStore.meta.total }} {{ itemStore.meta.total === 1 ? "item" : "items" }}
          </span>

          <button
            v-if="isFolderOwner || collaborators.length > 0"
            type="button"
            class="rounded-xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:text-white"
            @click="showCollaboratorsModal = true"
          >
            Collaborators ({{ collaborators.length }})
          </button>

          <button
            v-if="isFolderCollaborator && authStore.user"
            type="button"
            :disabled="folderStore.saving"
            class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
            @click="
              handleRemoveCollaborator(
                authStore.user.id,
                authStore.user.username,
              )
            "
          >
            Leave Folder
          </button>

          <template v-if="isFolderOwner">
            <button
              type="button"
              :disabled="folderStore.saving"
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:text-white disabled:opacity-50"
              @click="handleEditFolder"
            >
              Edit Folder
            </button>
            <button
              type="button"
              :disabled="folderStore.saving"
              class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
              @click="handleDeleteFolder"
            >
              Delete Folder
            </button>
          </template>

          <div
            class="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] p-0.5"
            role="group"
            aria-label="Folder view layout"
          >
            <button
              type="button"
              :aria-pressed="viewLayout === 'GRID'"
              class="rounded-lg px-2.5 py-1.5 text-xs font-medium transition"
              :class="
                viewLayout === 'GRID'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              "
              @click="viewLayout = 'GRID'"
            >
              Grid
            </button>
            <button
              type="button"
              :aria-pressed="viewLayout === 'LIST'"
              class="rounded-lg px-2.5 py-1.5 text-xs font-medium transition"
              :class="
                viewLayout === 'LIST'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              "
              @click="viewLayout = 'LIST'"
            >
              List
            </button>
          </div>

          <button
            v-if="canEditFolder"
            type="button"
            class="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500"
            @click="showCreateModal = true"
          >
            + Add Item
          </button>

          <RouterLink
            :to="{ name: 'tier-category', params: { slug: currentFolder.slug } }"
            class="rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-600 hover:text-white"
          >
            {{ currentFolder.name }} Tier Lists &rarr;
          </RouterLink>
        </div>
      </header>

      <!-- Client-Side Sort & Status Filter Bar -->
      <div
        v-if="!itemStore.loading && itemStore.items.length > 0"
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] px-4 py-3"
      >
        <div class="flex flex-wrap items-center gap-3">
          <div class="flex items-center gap-2">
            <label
              for="folder-sort-select"
              class="text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Sort
            </label>
            <select
              id="folder-sort-select"
              v-model="sortBy"
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-slate-200 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option
                v-for="opt in SORT_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>
          </div>

          <div class="flex items-center gap-2">
            <label
              for="folder-status-filter"
              class="text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Status
            </label>
            <select
              id="folder-status-filter"
              v-model="statusFilter"
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-slate-200 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option
                v-for="opt in STATUS_FILTER_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>
          </div>

          <span
            v-if="canDragReorder"
            class="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300"
          >
            Drag handle to reorder
          </span>
        </div>

        <div class="flex items-center gap-3 text-xs text-slate-400">
          <span>
            Showing {{ displayedItems.length }} of {{ itemStore.items.length }}
          </span>
          <button
            v-if="statusFilter !== 'ALL' || sortBy !== 'CUSTOM'"
            type="button"
            class="font-medium text-indigo-300 transition hover:underline"
            @click="resetControls"
          >
            Reset
          </button>
        </div>
      </div>

      <div
        v-if="itemStore.loading"
        class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
      >
        <SkeletonLoader
          v-for="n in 4"
          :key="n"
          class="aspect-[2/3]"
        />
      </div>

      <div
        v-else-if="itemStore.items.length === 0 && !itemStore.error"
        class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--panel-soft-bg)] px-6 py-16 text-center"
      >
        <div
          class="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--app-bg)] text-indigo-300"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-7 w-7"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="1.5"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
            />
          </svg>
        </div>
        <h2 class="text-base font-semibold text-white">
          <template v-if="searchQuery">No matching items</template>
          <template v-else>{{ currentFolder.name }} is empty</template>
        </h2>
        <p class="mt-1.5 max-w-md text-sm text-slate-400">
          <template v-if="searchQuery">
            No items in {{ currentFolder.name }} matching '{{ searchQuery }}' were found.
          </template>
          <template v-else-if="canEditFolder">
            Start building this shelf by adding your first title via external search or manual entry.
          </template>
          <template v-else>
            No items have been added to {{ currentFolder.name }} yet.
          </template>
        </p>
        <button
          v-if="!searchQuery && canEditFolder"
          type="button"
          class="mt-5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          @click="showCreateModal = true"
        >
          + Add First Item
        </button>
      </div>

      <div
        v-else-if="displayedItems.length === 0"
        class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--panel-soft-bg)] px-6 py-14 text-center"
      >
        <p class="text-sm font-semibold text-slate-200">
          No items match the selected tracking status
        </p>
        <p class="mt-1 text-xs text-slate-400">
          Try selecting another status filter or reset filters to view all items in {{ currentFolder.name }}.
        </p>
        <button
          type="button"
          class="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          @click="resetControls"
        >
          Reset Filters
        </button>
      </div>

      <!-- GRID VIEW (Draggable when Custom Order & Edit Permissions) -->
      <template v-else-if="viewLayout === 'GRID'">
        <draggable
          v-if="canDragReorder"
          v-model="draggableItems"
          item-key="id"
          handle=".drag-handle"
          :animation="180"
          ghost-class="opacity-50"
          class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
          @end="handleReorderEnd"
        >
          <template #item="{ element }">
            <div class="group/drag relative">
              <button
                type="button"
                class="drag-handle absolute bottom-12 right-3 z-20 inline-flex cursor-grab items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--panel-bg)]/95 px-2 py-1 text-[11px] font-semibold text-slate-200 shadow-md backdrop-blur-sm transition hover:border-indigo-500 hover:text-white active:cursor-grabbing"
                title="Drag to reorder"
                aria-label="Drag to reorder item"
                @click.prevent
              >
                &#8942;&#8942; Move
              </button>
              <ContentCard :item="element" />
            </div>
          </template>
        </draggable>

        <div
          v-else
          class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
        >
          <ContentCard
            v-for="item in displayedItems"
            :key="item.id"
            :item="item"
          />
        </div>
      </template>

      <!-- LIST VIEW (Draggable when Custom Order & Edit Permissions) -->
      <template v-else>
        <draggable
          v-if="canDragReorder"
          v-model="draggableItems"
          tag="ul"
          item-key="id"
          handle=".drag-handle"
          :animation="180"
          ghost-class="opacity-50"
          class="divide-y divide-[var(--border-color)] overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)]"
          @end="handleReorderEnd"
        >
          <template #item="{ element }">
            <li class="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-800/40">
              <button
                type="button"
                class="drag-handle shrink-0 cursor-grab rounded-lg border border-[var(--border-subtle)] bg-[var(--app-bg)] px-2 py-1.5 text-xs font-bold text-slate-400 transition hover:border-indigo-500 hover:text-white active:cursor-grabbing"
                title="Drag to reorder"
                aria-label="Drag to reorder item"
              >
                &#8942;&#8942;
              </button>

              <RouterLink
                :to="{ name: 'item-detail', params: { id: element.id } }"
                class="flex min-w-0 flex-1 items-center gap-4"
              >
                <div class="relative h-16 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--app-bg)]">
                  <template v-if="element.cover_image_url">
                    <SkeletonLoader
                      v-if="!loadedThumbIds.has(element.id)"
                      class="absolute inset-0 h-full w-full"
                      rounded-class="rounded-none"
                    />
                    <img
                      :src="element.cover_image_url"
                      :alt="element.title"
                      loading="lazy"
                      class="h-full w-full object-cover transition-opacity duration-300"
                      :class="loadedThumbIds.has(element.id) ? 'opacity-100' : 'opacity-0'"
                      @load="markThumbLoaded(element.id)"
                    />
                  </template>
                  <div
                    v-else
                    class="flex h-full w-full items-center justify-center text-[10px] font-medium text-slate-500"
                  >
                    N/A
                  </div>
                </div>

                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="truncate text-sm font-semibold text-white">
                      {{ element.title }}
                    </h2>
                    <span
                      v-if="element.release_date"
                      class="text-xs text-slate-400"
                    >
                      ({{ new Date(element.release_date).getUTCFullYear() }})
                    </span>
                  </div>
                  <p
                    v-if="element.description"
                    class="line-clamp-1 text-xs text-slate-400"
                  >
                    {{ element.description }}
                  </p>
                </div>

                <span class="shrink-0 text-xs font-medium text-indigo-300">
                  View &rarr;
                </span>
              </RouterLink>
            </li>
          </template>
        </draggable>

        <ul
          v-else
          class="divide-y divide-[var(--border-color)] overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)]"
        >
          <li
            v-for="item in displayedItems"
            :key="item.id"
          >
            <RouterLink
              :to="{ name: 'item-detail', params: { id: item.id } }"
              class="flex items-center gap-4 px-4 py-3 transition hover:bg-slate-800/60"
            >
              <div class="relative h-16 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--app-bg)]">
                <template v-if="item.cover_image_url">
                  <SkeletonLoader
                    v-if="!loadedThumbIds.has(item.id)"
                    class="absolute inset-0 h-full w-full"
                    rounded-class="rounded-none"
                  />
                  <img
                    :src="item.cover_image_url"
                    :alt="item.title"
                    loading="lazy"
                    class="h-full w-full object-cover transition-opacity duration-300"
                    :class="loadedThumbIds.has(item.id) ? 'opacity-100' : 'opacity-0'"
                    @load="markThumbLoaded(item.id)"
                  />
                </template>
                <div
                  v-else
                  class="flex h-full w-full items-center justify-center text-[10px] font-medium text-slate-500"
                >
                  N/A
                </div>
              </div>

              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="truncate text-sm font-semibold text-white">
                    {{ item.title }}
                  </h2>
                  <span
                    v-if="item.release_date"
                    class="text-xs text-slate-400"
                  >
                    ({{ new Date(item.release_date).getUTCFullYear() }})
                  </span>
                </div>
                <p
                  v-if="item.description"
                  class="line-clamp-1 text-xs text-slate-400"
                >
                  {{ item.description }}
                </p>
              </div>

              <span class="shrink-0 text-xs font-medium text-indigo-300">
                View &rarr;
              </span>
            </RouterLink>
          </li>
        </ul>
      </template>

      <nav
        v-if="itemStore.meta && itemStore.meta.totalPages > 1"
        class="flex items-center justify-between border-t border-[var(--border-color)] pt-6 text-sm text-slate-400"
      >
        <span>
          Page {{ itemStore.meta.page }} of {{ itemStore.meta.totalPages }}
        </span>
        <div class="flex gap-2">
          <button
            type="button"
            :disabled="!itemStore.meta.hasPrevPage"
            class="rounded-lg border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3.5 py-1.5 font-medium text-slate-200 transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            @click="loadFolderItems(itemStore.meta.page - 1)"
          >
            Previous
          </button>
          <button
            type="button"
            :disabled="!itemStore.meta.hasNextPage"
            class="rounded-lg border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3.5 py-1.5 font-medium text-slate-200 transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            @click="loadFolderItems(itemStore.meta.page + 1)"
          >
            Next
          </button>
        </div>
      </nav>

      <!-- Collaborators Modal -->
      <Teleport to="body">
        <div
          v-if="showCollaboratorsModal"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="collaborators-modal-title"
          @click.self="showCollaboratorsModal = false"
        >
          <div
            class="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] p-6 shadow-2xl"
          >
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="collaborators-modal-title"
                  class="text-lg font-bold text-white"
                >
                  Folder Collaborators
                </h2>
                <p class="mt-0.5 text-xs text-slate-400">
                  Collaborators can add items and reorder items inside "{{ currentFolder.name }}".
                </p>
              </div>
              <button
                type="button"
                class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                aria-label="Close dialog"
                @click="showCollaboratorsModal = false"
              >
                &times;
              </button>
            </div>

            <!-- Add Collaborator Form (Owner Only) -->
            <form
              v-if="isFolderOwner"
              class="mt-4 flex gap-2"
              @submit.prevent="handleAddCollaborator"
            >
              <input
                v-model="collaboratorUsername"
                type="text"
                maxlength="50"
                placeholder="Username to invite..."
                aria-label="Collaborator username"
                class="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="submit"
                :disabled="folderStore.saving"
                class="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
              >
                Add
              </button>
            </form>

            <!-- Collaborator List -->
            <div class="mt-5 space-y-2.5">
              <div
                v-if="collaborators.length === 0"
                class="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--app-bg)] px-4 py-6 text-center text-xs text-slate-400"
              >
                No collaborators added yet.
              </div>

              <ul v-else class="max-h-60 space-y-2 overflow-y-auto">
                <li
                  v-for="collab in collaborators"
                  :key="collab.id"
                  class="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--app-bg)] px-3.5 py-2.5"
                >
                  <RouterLink
                    :to="{
                      name: 'user-profile',
                      params: { username: collab.user.username },
                    }"
                    class="flex min-w-0 items-center gap-2.5"
                    @click="showCollaboratorsModal = false"
                  >
                    <div
                      class="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-500/20 text-xs font-bold uppercase text-indigo-300"
                    >
                      <img
                        v-if="resolveAvatarUrl(collab.user.avatar_url)"
                        :src="resolveAvatarUrl(collab.user.avatar_url) ?? undefined"
                        :alt="collab.user.username"
                        class="h-full w-full object-cover"
                      />
                      <span v-else>{{ collab.user.username.slice(0, 1) }}</span>
                    </div>
                    <span class="truncate text-sm font-medium text-slate-200 hover:text-indigo-300">
                      {{ collab.user.username }}
                    </span>
                  </RouterLink>

                  <button
                    v-if="isFolderOwner || authStore.user?.id === collab.user_id"
                    type="button"
                    :disabled="folderStore.saving"
                    class="shrink-0 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
                    @click="
                      handleRemoveCollaborator(
                        collab.user_id,
                        collab.user.username,
                      )
                    "
                  >
                    {{ authStore.user?.id === collab.user_id ? "Leave" : "Remove" }}
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </Teleport>

      <CreateItemModal
        :open="showCreateModal"
        :folder-id="currentFolder.id"
        :folder-name="currentFolder.name"
        @close="showCreateModal = false"
        @created="handleItemCreated"
      />

      <PromptModal
        :open="showRenameModal"
        title="Rename Folder"
        label="Folder Name"
        :initial-value="currentFolder.name"
        placeholder="Enter folder name..."
        confirm-label="Save Name"
        :max-length="100"
        :loading="folderStore.saving"
        @confirm="confirmRenameFolder"
        @cancel="showRenameModal = false"
      />

      <ConfirmModal
        :open="showDeleteModal"
        title="Delete Folder"
        :message="`Delete folder &quot;${currentFolder.name}&quot; and all items inside it? This action cannot be undone.`"
        confirm-label="Delete Folder"
        variant="danger"
        :loading="folderStore.saving"
        @confirm="confirmDeleteFolder"
        @cancel="showDeleteModal = false"
      />
    </template>
  </section>
</template>
