<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import ContentCard from "../components/ContentCard.vue";
import { useFolderStore } from "../stores/folderStore";
import { useItemStore } from "../stores/itemStore";

const route = useRoute();
const router = useRouter();
const folderStore = useFolderStore();
const itemStore = useItemStore();

const searchQuery = computed(() => {
  const raw = route.query["search"];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
});

async function loadPage(page = 1): Promise<void> {
  await itemStore.fetchItems({
    page,
    limit: 12,
    search: searchQuery.value,
  });
}

async function clearSearch(): Promise<void> {
  await router.push({ name: "home" });
}

onMounted(() => {
  void loadPage(1);
});

watch(searchQuery, () => {
  void loadPage(1);
});
</script>

<template>
  <section class="space-y-8">
    <header
      class="flex flex-col gap-4 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8"
    >
      <div class="space-y-2">
        <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          Unified Digital Bookshelf
        </p>
        <h1 class="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {{ searchQuery ? "Search Results" : "Recently Added Media" }}
        </h1>
        <div
          v-if="searchQuery"
          class="flex flex-wrap items-center gap-3 text-sm text-slate-300"
        >
          <span>
            Showing results for:
            <span class="font-semibold text-indigo-300">'{{ searchQuery }}'</span>
          </span>
          <button
            type="button"
            class="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500 hover:text-white"
            @click="clearSearch"
          >
            Clear search
          </button>
        </div>
        <p v-else class="max-w-2xl text-sm text-slate-400">
          Track, rate, and review your favorite movies, books, video games,
          anime, comics, manga, and board games in one place.
        </p>
      </div>

      <div class="flex flex-wrap gap-2">
        <RouterLink
          v-for="folder in folderStore.folders"
          :key="folder.id"
          :to="{
            name: 'category-items',
            params: { slug: folder.slug },
            query: searchQuery ? { search: searchQuery } : undefined,
          }"
          class="rounded-full border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-indigo-500/70 hover:bg-indigo-500/15 hover:text-indigo-200"
        >
          {{ folder.name }}
        </RouterLink>
      </div>
    </header>

    <div
      v-if="itemStore.error"
      class="flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200 sm:flex-row sm:items-center"
    >
      <div>
        <p class="font-semibold text-rose-100">Unable to load media items</p>
        <p class="text-rose-300/90">{{ itemStore.error }}</p>
      </div>
      <button
        type="button"
        class="rounded-lg bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
        @click="loadPage(itemStore.meta?.page ?? 1)"
      >
        Retry
      </button>
    </div>

    <div
      v-if="itemStore.loading"
      class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
    >
      <div
        v-for="n in 8"
        :key="n"
        class="overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
      >
        <div class="aspect-[2/3] animate-pulse bg-slate-800" />
        <div class="space-y-2 p-4">
          <div class="h-4 w-3/4 animate-pulse rounded bg-slate-800" />
          <div class="h-3 w-1/3 animate-pulse rounded bg-slate-800" />
        </div>
      </div>
    </div>

    <div
      v-else-if="itemStore.items.length === 0 && !itemStore.error"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--panel-soft-bg)] px-6 py-16 text-center"
    >
      <div
        class="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--app-bg)] text-indigo-300"
      >
        <svg
          v-if="searchQuery"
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
            d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <svg
          v-else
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
            d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
          />
        </svg>
      </div>
      <template v-if="searchQuery">
        <p class="text-base font-semibold text-slate-200">
          No media found matching '{{ searchQuery }}'
        </p>
        <p class="mt-1 max-w-md text-sm text-slate-400">
          Try a shorter keyword or clear the search filter to browse all items.
        </p>
        <button
          type="button"
          class="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          @click="clearSearch"
        >
          Show all media
        </button>
      </template>
      <template v-else>
        <p class="text-base font-semibold text-slate-200">
          Your digital bookshelf is empty
        </p>
        <p class="mt-1 max-w-md text-sm text-slate-400">
          Pick a folder from the navigation bar above and add your first book, movie, or game to get started.
        </p>
      </template>
    </div>

    <div
      v-else
      class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
    >
      <ContentCard
        v-for="item in itemStore.items"
        :key="item.id"
        :item="item"
      />
    </div>

    <nav
      v-if="itemStore.meta && itemStore.meta.totalPages > 1"
      class="flex items-center justify-between border-t border-[var(--border-color)] pt-6 text-sm text-slate-400"
      aria-label="Pagination"
    >
      <span>
        Page {{ itemStore.meta.page }} of {{ itemStore.meta.totalPages }}
        ({{ itemStore.meta.total }} items)
      </span>
      <div class="flex gap-2">
        <button
          type="button"
          :disabled="!itemStore.meta.hasPrevPage"
          class="rounded-lg border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3.5 py-1.5 font-medium text-slate-200 transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          @click="loadPage(itemStore.meta.page - 1)"
        >
          Previous
        </button>
        <button
          type="button"
          :disabled="!itemStore.meta.hasNextPage"
          class="rounded-lg border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3.5 py-1.5 font-medium text-slate-200 transition hover:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          @click="loadPage(itemStore.meta.page + 1)"
        >
          Next
        </button>
      </div>
    </nav>
  </section>
</template>
