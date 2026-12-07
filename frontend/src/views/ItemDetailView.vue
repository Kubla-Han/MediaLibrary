<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import SkeletonLoader from "../components/SkeletonLoader.vue";
import { useAuthStore } from "../stores/authStore";
import { useItemStore } from "../stores/itemStore";
import { useToastStore } from "../stores/toastStore";
import type { TrackingStatusValue } from "../types/media";

const RATING_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const MAX_REVIEW_LENGTH = 5000;

interface TrackingStatusOption {
  value: TrackingStatusValue;
  label: string;
  activeClass: string;
  dotClass: string;
}

const TRACKING_STATUS_OPTIONS: ReadonlyArray<TrackingStatusOption> = [
  {
    value: "PLAN_TO_WATCH",
    label: "Plan to Watch/Play",
    activeClass:
      "border-sky-500/50 bg-sky-500/15 text-sky-200 ring-1 ring-sky-500/30",
    dotClass: "bg-sky-400",
  },
  {
    value: "IN_PROGRESS",
    label: "In Progress",
    activeClass:
      "border-amber-500/50 bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/30",
    dotClass: "bg-amber-400",
  },
  {
    value: "COMPLETED",
    label: "Completed",
    activeClass:
      "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/30",
    dotClass: "bg-emerald-400",
  },
  {
    value: "DROPPED",
    label: "Dropped",
    activeClass:
      "border-rose-500/50 bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/30",
    dotClass: "bg-rose-400",
  },
];

const props = defineProps<{
  id: string;
}>();

const route = useRoute();
const authStore = useAuthStore();
const itemStore = useItemStore();
const toastStore = useToastStore();

const imageFailed = ref(false);
const imageLoaded = ref(false);
const rating = ref<number | null>(null);
const reviewText = ref("");
const validationError = ref<string | null>(null);
const isSubmitting = ref(false);

const item = computed(() => itemStore.currentItem);

const isInitialLoading = computed(
  () => itemStore.detailLoading && itemStore.currentItem?.id !== props.id,
);

const releaseYear = computed(() => {
  if (!item.value?.release_date) return null;
  const parsed = new Date(item.value.release_date);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
});

const formattedReleaseDate = computed(() => {
  if (!item.value?.release_date) return null;
  const parsed = new Date(item.value.release_date);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsed);
});

const formattedAverageRating = computed(() => {
  if (
    item.value?.average_rating === null ||
    item.value?.average_rating === undefined
  ) {
    return null;
  }
  return item.value.average_rating.toFixed(1);
});

const hasExistingUserReview = computed(() => {
  const currentUserId = authStore.user?.id;
  if (!currentUserId) return false;
  return (
    item.value?.reviews.some((review) => review.user_id === currentUserId) ??
    false
  );
});

const currentTrackingStatus = computed<TrackingStatusValue | null>(
  () => item.value?.user_status?.status ?? null,
);

async function handleSelectTrackingStatus(
  status: TrackingStatusValue,
): Promise<void> {
  if (!item.value || itemStore.statusUpdating) return;
  if (currentTrackingStatus.value === status) return;
  const saved = await itemStore.updateItemStatus(item.value.id, status);
  if (saved) {
    const label =
      TRACKING_STATUS_OPTIONS.find((opt) => opt.value === status)?.label ??
      status;
    toastStore.success(`Status updated to "${label}".`);
  } else if (itemStore.statusError) {
    toastStore.error(itemStore.statusError);
  }
}

async function handleClearTrackingStatus(): Promise<void> {
  if (!item.value || itemStore.statusUpdating) return;
  if (!currentTrackingStatus.value) return;
  const ok = await itemStore.deleteItemStatus(item.value.id);
  if (ok) {
    toastStore.info("Tracking status cleared.");
  } else if (itemStore.statusError) {
    toastStore.error(itemStore.statusError);
  }
}

async function loadItem(itemId: string): Promise<void> {
  imageFailed.value = false;
  imageLoaded.value = false;
  validationError.value = null;
  rating.value = null;
  reviewText.value = "";
  itemStore.clearStatusError();
  await itemStore.fetchItemById(itemId);
}

function formatReviewDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

function handleImageLoad(): void {
  imageLoaded.value = true;
}

function handleImageError(): void {
  imageFailed.value = true;
  imageLoaded.value = true;
}

function selectRating(score: number): void {
  rating.value = score;
  validationError.value = null;
}

async function handleSubmitReview(): Promise<void> {
  validationError.value = null;
  itemStore.clearError();

  if (
    rating.value === null ||
    !Number.isInteger(rating.value) ||
    rating.value < 1 ||
    rating.value > 10
  ) {
    validationError.value = "Please select a rating between 1 and 10.";
    return;
  }

  const trimmedText = reviewText.value.trim();
  if (trimmedText.length > MAX_REVIEW_LENGTH) {
    validationError.value = `Review text cannot exceed ${MAX_REVIEW_LENGTH} characters.`;
    return;
  }

  isSubmitting.value = true;
  try {
    const ok = await itemStore.submitReview({
      item_id: props.id,
      rating: rating.value,
      text: trimmedText.length > 0 ? trimmedText : null,
    });

    if (ok) {
      toastStore.success("Your review has been saved.");
      reviewText.value = "";
      rating.value = null;
    } else if (itemStore.error) {
      toastStore.error(itemStore.error);
    }
  } finally {
    isSubmitting.value = false;
  }
}

onMounted(() => {
  void loadItem(props.id);
});

watch(
  () => props.id,
  (newId, oldId) => {
    if (newId !== oldId) {
      void loadItem(newId);
    }
  },
);
</script>

<template>
  <section class="space-y-8">
    <div class="flex items-center justify-between">
      <RouterLink
        to="/"
        class="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-indigo-300"
      >
        <span>&larr;</span>
        <span>Back to Bookshelf</span>
      </RouterLink>
    </div>

    <!-- Full-page loading skeleton -->
    <div
      v-if="isInitialLoading"
      class="space-y-8"
      aria-busy="true"
      aria-label="Loading item details"
    >
      <div
        class="grid gap-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 md:grid-cols-[260px_1fr] md:p-8"
      >
        <div class="aspect-[2/3] animate-pulse rounded-xl bg-slate-800" />
        <div class="space-y-4">
          <div class="flex gap-3">
            <div class="h-6 w-24 animate-pulse rounded-full bg-slate-800" />
            <div class="h-6 w-32 animate-pulse rounded-full bg-slate-800" />
          </div>
          <div class="h-9 w-2/3 animate-pulse rounded-lg bg-slate-800" />
          <div class="space-y-2 pt-2">
            <div class="h-4 w-full animate-pulse rounded bg-slate-800" />
            <div class="h-4 w-5/6 animate-pulse rounded bg-slate-800" />
            <div class="h-4 w-3/4 animate-pulse rounded bg-slate-800" />
          </div>
        </div>
      </div>

      <div class="h-56 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50" />
    </div>

    <!-- Full-page error when item failed to load -->
    <div
      v-else-if="!item && itemStore.error"
      class="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200 sm:flex-row sm:items-center"
      role="alert"
    >
      <div class="space-y-1">
        <p class="text-base font-semibold text-rose-100">
          Failed to load item details
        </p>
        <p class="text-rose-300/90">{{ itemStore.error }}</p>
      </div>
      <button
        type="button"
        class="rounded-lg bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
        @click="loadItem(props.id)"
      >
        Try Again
      </button>
    </div>

    <!-- Loaded Item Content -->
    <template v-else-if="item">
      <article
        class="grid gap-8 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6 shadow-xl shadow-black/20 md:grid-cols-[260px_1fr] md:p-8"
      >
        <!-- Cover Image -->
        <div
          class="relative aspect-[2/3] w-full max-w-[260px] justify-self-center overflow-hidden rounded-xl border border-[var(--border-color)] bg-slate-800 md:justify-self-start"
        >
          <template v-if="item.cover_image_url && !imageFailed">
            <SkeletonLoader
              v-if="!imageLoaded"
              class="absolute inset-0 h-full w-full"
              rounded-class="rounded-none"
            />
            <img
              :src="item.cover_image_url"
              :alt="item.title"
              class="h-full w-full object-cover transition-opacity duration-300"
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
              class="h-12 w-12 text-slate-600"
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
            <span class="text-xs font-medium uppercase tracking-wider">
              No Cover Available
            </span>
          </div>
        </div>

        <!-- Metadata & Description -->
        <div class="flex flex-col justify-between gap-6">
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-3">
              <RouterLink
                v-if="item.folder"
                :to="{ name: 'category-items', params: { slug: item.folder.slug } }"
                class="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-300 ring-1 ring-indigo-500/30 transition hover:bg-indigo-500/25"
              >
                {{ item.folder.name }}
              </RouterLink>
              <span
                v-else
                class="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-300 ring-1 ring-indigo-500/30"
              >
                Shelf
              </span>

              <span
                v-if="releaseYear"
                class="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-300"
                :title="formattedReleaseDate ?? undefined"
              >
                Released {{ releaseYear }}
              </span>
              <span
                v-else
                class="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-500"
              >
                Release date unknown
              </span>
            </div>

            <h1 class="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {{ item.title }}
            </h1>

            <div class="flex flex-wrap items-center gap-4 pt-1">
              <div
                class="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2"
                :class="
                  formattedAverageRating
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                "
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-5 w-5"
                  :class="formattedAverageRating ? 'text-amber-400' : 'text-slate-600'"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
                  />
                </svg>
                <span class="text-base font-bold">
                  {{
                    formattedAverageRating
                      ? `${formattedAverageRating} / 10`
                      : "Unrated"
                  }}
                </span>
              </div>

              <span class="text-sm text-slate-400">
                {{ item.review_count }}
                {{ item.review_count === 1 ? "review" : "reviews" }}
              </span>
            </div>

            <!-- Tracking Status Controls (Authenticated Users) -->
            <div
              v-if="authStore.isAuthenticated"
              class="space-y-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--app-bg)] p-3.5"
              aria-labelledby="tracking-status-heading"
            >
              <div class="flex items-center justify-between gap-2">
                <h2
                  id="tracking-status-heading"
                  class="text-xs font-semibold uppercase tracking-wider text-slate-400"
                >
                  My Tracking Status
                </h2>
                <button
                  v-if="currentTrackingStatus"
                  type="button"
                  :disabled="itemStore.statusUpdating"
                  class="text-xs font-medium text-slate-400 underline-offset-2 transition hover:text-slate-200 hover:underline disabled:opacity-50"
                  @click="handleClearTrackingStatus"
                >
                  Clear Status
                </button>
              </div>

              <div
                class="flex flex-wrap gap-2"
                role="group"
                aria-label="Set item tracking status"
              >
                <button
                  v-for="option in TRACKING_STATUS_OPTIONS"
                  :key="option.value"
                  type="button"
                  :disabled="itemStore.statusUpdating"
                  :aria-pressed="currentTrackingStatus === option.value"
                  class="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60"
                  :class="
                    currentTrackingStatus === option.value
                      ? option.activeClass
                      : 'border-slate-700/80 bg-slate-900 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                  "
                  @click="handleSelectTrackingStatus(option.value)"
                >
                  <span
                    class="h-2 w-2 rounded-full"
                    :class="
                      currentTrackingStatus === option.value
                        ? option.dotClass
                        : 'bg-slate-600'
                    "
                  />
                  <span>{{ option.label }}</span>
                </button>
              </div>

              <p
                v-if="itemStore.statusError"
                class="text-xs text-rose-300"
                role="alert"
              >
                {{ itemStore.statusError }}
              </p>
            </div>

            <div class="space-y-2 pt-2">
              <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Synopsis
              </h2>
              <p class="whitespace-pre-line text-sm leading-relaxed text-slate-300 sm:text-base">
                {{
                  item.description ??
                  "No description has been provided for this item yet."
                }}
              </p>
            </div>
          </div>
        </div>
      </article>

      <!-- Two-column bottom layout: Review Form + Recent Reviews -->
      <div class="grid gap-8 lg:grid-cols-12">
        <!-- Review Submission Form (Authenticated) or Login Prompt -->
        <section
          class="rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6 lg:col-span-5"
          aria-labelledby="review-form-heading"
        >
          <template v-if="!authStore.isAuthenticated">
            <div class="flex h-full flex-col justify-center space-y-4 py-4 text-center">
              <h2
                id="review-form-heading"
                class="text-lg font-semibold text-white"
              >
                Log in to write a review
              </h2>
              <p class="text-sm text-slate-400">
                Sign in to rate {{ item.title }} and share your thoughts with the community.
              </p>
              <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
                <RouterLink
                  :to="{ name: 'login', query: { redirect: route.fullPath } }"
                  class="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500"
                >
                  Log in
                </RouterLink>
                <RouterLink
                  :to="{ name: 'register', query: { redirect: route.fullPath } }"
                  class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
                >
                  Sign up
                </RouterLink>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="space-y-1">
              <h2
                id="review-form-heading"
                class="text-lg font-semibold text-white"
              >
                {{ hasExistingUserReview ? "Update Your Review" : "Write a Review" }}
              </h2>
              <p class="text-xs text-slate-400">
                Posting as <span class="font-semibold text-slate-200">{{ authStore.user?.username }}</span>. Rate from 1 to 10; submitting again updates your existing review.
              </p>
            </div>

            <form class="mt-5 space-y-5" novalidate @submit.prevent="handleSubmitReview">
            <!-- Rating Picker + Numeric Input -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between">
                <label
                  for="review-rating-select"
                  class="text-sm font-medium text-slate-200"
                >
                  Rating <span class="text-rose-400">*</span>
                </label>
                <span class="text-xs font-semibold text-amber-400">
                  {{ rating !== null ? `${rating} / 10` : "Not selected" }}
                </span>
              </div>

              <div
                class="grid grid-cols-5 gap-2"
                role="group"
                aria-label="Select rating from 1 to 10"
              >
                <button
                  v-for="score in RATING_SCALE"
                  :key="score"
                  type="button"
                  :aria-pressed="rating === score"
                  class="rounded-lg border py-2 text-sm font-semibold transition"
                  :class="
                    rating === score
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200 shadow-sm shadow-amber-500/20'
                      : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500 hover:bg-slate-800'
                  "
                  @click="selectRating(score)"
                >
                  {{ score }}
                </button>
              </div>

              <select
                id="review-rating-select"
                v-model.number="rating"
                class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3 py-2 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option :value="null" disabled>Choose a rating (1 - 10)</option>
                <option v-for="score in RATING_SCALE" :key="score" :value="score">
                  {{ score }} / 10
                </option>
              </select>
            </div>

            <!-- Optional Review Text -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <label
                  for="review-text"
                  class="text-sm font-medium text-slate-200"
                >
                  Review <span class="text-xs font-normal text-slate-400">(optional)</span>
                </label>
                <span class="text-xs text-slate-500">
                  {{ reviewText.length }} / {{ MAX_REVIEW_LENGTH }}
                </span>
              </div>

              <textarea
                id="review-text"
                v-model="reviewText"
                rows="4"
                :maxlength="MAX_REVIEW_LENGTH"
                placeholder="Share your thoughts on pacing, writing, gameplay, or presentation..."
                class="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <!-- Validation Feedback -->
            <div
              v-if="validationError"
              class="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200"
              role="alert"
            >
              {{ validationError }}
            </div>

            <button
              type="submit"
              :disabled="isSubmitting"
              class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span
                v-if="isSubmitting"
                class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
              <span>{{ isSubmitting ? "Submitting..." : "Submit Review" }}</span>
            </button>
          </form>
          </template>
        </section>

        <!-- Recent Reviews List -->
        <section
          class="space-y-4 lg:col-span-7"
          aria-labelledby="recent-reviews-heading"
        >
          <div class="flex items-center justify-between">
            <h2
              id="recent-reviews-heading"
              class="text-lg font-semibold text-white"
            >
              Recent Reviews
            </h2>
            <span
              v-if="itemStore.detailLoading"
              class="text-xs font-medium text-indigo-300"
            >
              Refreshing...
            </span>
          </div>

          <div
            v-if="item.reviews.length === 0"
            class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-12 text-center"
          >
            <p class="text-sm font-semibold text-slate-200">
              No reviews yet
            </p>
            <p class="mt-1 max-w-sm text-xs text-slate-400">
              Be the first to rate and share your thoughts on {{ item.title }}.
            </p>
          </div>

          <ul v-else class="space-y-3">
            <li
              v-for="review in item.reviews"
              :key="review.id"
              class="rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-5 transition hover:border-slate-700"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <div
                    class="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold uppercase text-indigo-300"
                  >
                    {{ (review.user?.username ?? "A").slice(0, 1) }}
                  </div>
                  <div>
                    <p class="text-sm font-semibold text-slate-100">
                      {{ review.user?.username ?? "Anonymous Reviewer" }}
                    </p>
                    <p class="text-xs text-slate-500">
                      {{ formatReviewDate(review.created_at) }}
                    </p>
                  </div>
                </div>

                <span
                  class="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300"
                >
                  &#9733; {{ review.rating }} / 10
                </span>
              </div>

              <p
                v-if="review.text"
                class="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300"
              >
                {{ review.text }}
              </p>
              <p v-else class="mt-3 text-xs italic text-slate-500">
                Rated without written commentary.
              </p>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </section>
</template>
