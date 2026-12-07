<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import SkeletonLoader from "./SkeletonLoader.vue";
import type { MediaItem } from "../types/media";

const props = defineProps<{
  item: MediaItem;
}>();

const imageFailed = ref(false);
const imageLoaded = ref(false);

watch(
  () => props.item.cover_image_url,
  () => {
    imageFailed.value = false;
    imageLoaded.value = false;
  },
);

const folderLabel = computed(() => props.item.folder?.name ?? "Shelf");

const releaseYear = computed(() => {
  if (!props.item.release_date) return null;
  const parsed = new Date(props.item.release_date);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
});

const formattedRating = computed(() => {
  if (
    props.item.average_rating === null ||
    props.item.average_rating === undefined
  ) {
    return null;
  }
  return props.item.average_rating.toFixed(1);
});

function handleImageLoad() {
  imageLoaded.value = true;
}

function handleImageError() {
  imageFailed.value = true;
  imageLoaded.value = true;
}
</script>

<template>
  <RouterLink
    :to="{ name: 'item-detail', params: { id: item.id } }"
    class="group flex flex-col overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--panel-bg)] shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-indigo-500/60 hover:shadow-lg hover:shadow-indigo-950/30"
  >
    <div class="relative aspect-[2/3] w-full overflow-hidden bg-slate-800">
      <template v-if="item.cover_image_url && !imageFailed">
        <SkeletonLoader
          v-if="!imageLoaded"
          class="absolute inset-0 h-full w-full"
          rounded-class="rounded-none"
        />
        <img
          :src="item.cover_image_url"
          :alt="item.title"
          loading="lazy"
          class="h-full w-full object-cover transition-all duration-300 group-hover:scale-105"
          :class="imageLoaded ? 'opacity-100' : 'opacity-0'"
          @load="handleImageLoad"
          @error="handleImageError"
        />
      </template>
      <div
        v-else
        class="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-800 to-slate-900 px-4 text-center text-slate-500"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-10 w-10 text-slate-600"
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
        <span class="text-xs font-medium uppercase tracking-wider text-slate-500">
          No Cover
        </span>
      </div>

      <span
        class="absolute left-3 top-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-200 backdrop-blur-sm"
      >
        {{ folderLabel }}
      </span>

      <div
        class="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-slate-950/85 px-2.5 py-1 text-xs font-semibold backdrop-blur-sm"
        :class="formattedRating ? 'text-amber-400' : 'text-slate-400'"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-3.5 w-3.5"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
          />
        </svg>
        <span>{{ formattedRating ? `${formattedRating}/10` : "Unrated" }}</span>
      </div>
    </div>

    <div class="flex flex-1 flex-col justify-between gap-2 p-4">
      <h3
        class="line-clamp-2 text-base font-semibold leading-snug text-slate-100 transition-colors group-hover:text-indigo-300"
      >
        {{ item.title }}
      </h3>

      <div class="flex items-center justify-between text-xs text-slate-400">
        <span>{{ releaseYear ?? "Release TBD" }}</span>
        <span class="font-medium text-indigo-400 opacity-0 transition-opacity group-hover:opacity-100">
          View details &rarr;
        </span>
      </div>
    </div>
  </RouterLink>
</template>
