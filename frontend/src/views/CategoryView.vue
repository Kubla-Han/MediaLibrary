<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import ContentCard from "../components/ContentCard.vue";
import CreateItemModal from "../components/CreateItemModal.vue";
import { useAuthStore } from "../stores/authStore";
import { useFolderStore } from "../stores/folderStore";
import { useItemStore } from "../stores/itemStore";
import type { ViewLayout } from "../types/auth";

const props = defineProps<{
  slug: string;
}>();

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const folderStore = useFolderStore();
const itemStore = useItemStore();

const showCreateModal = ref(false);
const viewLayout = ref<ViewLayout>(authStore.user?.default_layout ?? "GRID");

watch(
  () => authStore.user?.default_layout,
  (nextLayout) => {
    if (nextLayout) {
      viewLayout.value = nextLayout;
    }
  },
);

const currentFolder = computed(() => folderStore.findFolderBySlug(props.slug));

const isFolderOwner = computed(() =>
  Boolean(
    authStore.user?.id &&
      currentFolder.value?.user_id &&
      authStore.user.id === currentFolder.value.user_id,
  ),
);

const searchQuery = computed(() => {
  const raw = route.query["search"];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
});

async function loadFolderItems(page = 1): Promise<void> {
  if (!currentFolder.value) return;
  await itemStore.fetchItems({
    folder_id: currentFolder.value.id,
    search: searchQuery.value,
    page,
    limit: 12,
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

async function handleEditFolder(): Promise<void> {
  if (!currentFolder.value || !isFolderOwner.value) return;
  folderStore.clearError();

  const input = window.prompt(
    "Enter a new name for this folder:",
    currentFolder.value.name,
  );
  if (input === null) return;

  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed === currentFolder.value.name) return;

  const updated = await folderStore.updateFolder(
    currentFolder.value.id,
    trimmed,
  );
  if (updated && updated.slug !== props.slug) {
    await router.replace({
      name: "category-items",
      params: { slug: updated.slug },
      query: route.query,
    });
  }
}

async function handleDeleteFolder(): Promise<void> {
  if (!currentFolder.value || !isFolderOwner.value) return;
  folderStore.clearError();

  const confirmed = window.confirm(
    `Delete folder "${currentFolder.value.name}" and all items inside it? This action cannot be undone.`,
  );
  if (!confirmed) return;

  const ok = await folderStore.deleteFolder(currentFolder.value.id);
  if (ok) {
    await router.push({ name: "home" });
  }
}

onMounted(async () => {
  await folderStore.fetchFolders(false);
  if (currentFolder.value) {
    await loadFolderItems(1);
  }
});

watch([() => currentFolder.value?.id, searchQuery], ([folderId]) => {
  if (folderId) {
    void loadFolderItems(1);
  }
});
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
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Folder Shelf
            </p>
            <span
              v-if="!currentFolder.is_public"
              class="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300"
            >
              Private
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

        <div class="flex flex-wrap items-center gap-3">
          <span v-if="itemStore.meta" class="text-sm text-slate-400">
            {{ itemStore.meta.total }} {{ itemStore.meta.total === 1 ? "item" : "items" }}
          </span>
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
            type="button"
            class="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500"
            @click="showCreateModal = true"
          >
            Missing a {{ currentFolder.name }} item? Add it to the database
          </button>
          <RouterLink
            :to="{ name: 'tier-category', params: { slug: currentFolder.slug } }"
            class="rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-600 hover:text-white"
          >
            {{ currentFolder.name }} Tier Lists &rarr;
          </RouterLink>
        </div>
      </header>

      <div
        v-if="folderStore.error"
        class="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        role="alert"
      >
        {{ folderStore.error }}
      </div>

      <div
        v-if="itemStore.error && !showCreateModal"
        class="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
      >
        {{ itemStore.error }}
      </div>

      <div
        v-if="itemStore.loading"
        class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
      >
        <div
          v-for="n in 4"
          :key="n"
          class="aspect-[2/3] animate-pulse rounded-xl bg-slate-800"
        />
      </div>

      <div
        v-else-if="itemStore.items.length === 0 && !itemStore.error"
        class="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--panel-soft-bg)] p-12 text-center text-sm text-slate-400"
      >
        <template v-if="searchQuery">
          No items in {{ currentFolder.name }} matching '{{ searchQuery }}' found.
        </template>
        <template v-else>
          No items in {{ currentFolder.name }} yet.
        </template>
      </div>

      <div
        v-else-if="viewLayout === 'GRID'"
        class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
      >
        <ContentCard
          v-for="item in itemStore.items"
          :key="item.id"
          :item="item"
        />
      </div>

      <ul v-else class="divide-y divide-[var(--border-color)] overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)]">
        <li
          v-for="item in itemStore.items"
          :key="item.id"
        >
          <RouterLink
            :to="{ name: 'item-detail', params: { id: item.id } }"
            class="flex items-center gap-4 px-4 py-3 transition hover:bg-slate-800/60"
          >
            <div class="h-16 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--app-bg)]">
              <img
                v-if="item.cover_image_url"
                :src="item.cover_image_url"
                :alt="item.title"
                loading="lazy"
                class="h-full w-full object-cover"
              />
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

      <nav
        v-if="itemStore.meta && itemStore.meta.totalPages > 1"
        class="flex items-center justify-between border-t border-slate-800 pt-6 text-sm text-slate-400"
      >
        <span>
          Page {{ itemStore.meta.page }} of {{ itemStore.meta.totalPages }}
        </span>
        <div class="flex gap-2">
          <button
            type="button"
            :disabled="!itemStore.meta.hasPrevPage"
            class="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-1.5 font-medium text-slate-200 transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            @click="loadFolderItems(itemStore.meta.page - 1)"
          >
            Previous
          </button>
          <button
            type="button"
            :disabled="!itemStore.meta.hasNextPage"
            class="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-1.5 font-medium text-slate-200 transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            @click="loadFolderItems(itemStore.meta.page + 1)"
          >
            Next
          </button>
        </div>
      </nav>

      <CreateItemModal
        :open="showCreateModal"
        :folder-id="currentFolder.id"
        :folder-name="currentFolder.name"
        @close="showCreateModal = false"
        @created="handleItemCreated"
      />
    </template>
  </section>
</template>
