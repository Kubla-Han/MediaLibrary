<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { RouterLink } from "vue-router";
import { apiClient } from "../api/client";
import SkeletonLoader from "../components/SkeletonLoader.vue";
import { useAuthStore } from "../stores/authStore";
import { useFeedStore } from "../stores/feedStore";
import { useToastStore } from "../stores/toastStore";
import type { ActivityActionType } from "../types/feed";
import type { TrackingStatusValue } from "../types/media";

const authStore = useAuthStore();
const feedStore = useFeedStore();
const toastStore = useToastStore();

const brokenThumbs = ref<Set<string>>(new Set());
const loadedThumbs = ref<Set<string>>(new Set());
const openCommentIds = ref<Set<string>>(new Set());
const commentDrafts = reactive<Record<string, string>>({});

const STATUS_META: Record<
  TrackingStatusValue,
  { label: string; badgeClass: string }
> = {
  PLAN_TO_WATCH: {
    label: "Plan to Watch/Play",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  IN_PROGRESS: {
    label: "In Progress",
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  DROPPED: {
    label: "Dropped",
    badgeClass: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
};

function getActionVisual(actionType: ActivityActionType): {
  nodeClass: string;
  tagLabel: string;
  tagClass: string;
} {
  switch (actionType) {
    case "REVIEWED_ITEM":
      return {
        nodeClass:
          "border-amber-400/50 bg-amber-500/20 text-amber-300 shadow-amber-500/10",
        tagLabel: "Review",
        tagClass: "border-amber-500/30 bg-amber-500/10 text-amber-300",
      };
    case "CHANGED_STATUS":
      return {
        nodeClass:
          "border-emerald-400/50 bg-emerald-500/20 text-emerald-300 shadow-emerald-500/10",
        tagLabel: "Status",
        tagClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
      };
    case "CREATED_TIERLIST":
      return {
        nodeClass:
          "border-indigo-400/50 bg-indigo-500/20 text-indigo-300 shadow-indigo-500/10",
        tagLabel: "Tier List",
        tagClass: "border-indigo-500/30 bg-indigo-500/10 text-indigo-300",
      };
  }
}

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function resolveAvatarUrl(raw?: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw;
  }
  const baseUrl = (
    apiClient.defaults.baseURL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

function markThumbLoaded(activityId: string): void {
  const next = new Set(loadedThumbs.value);
  next.add(activityId);
  loadedThumbs.value = next;
}

function markThumbBroken(activityId: string): void {
  const next = new Set(brokenThumbs.value);
  next.add(activityId);
  brokenThumbs.value = next;
  markThumbLoaded(activityId);
}

function toggleCommentsPanel(activityId: string): void {
  const next = new Set(openCommentIds.value);
  if (next.has(activityId)) {
    next.delete(activityId);
  } else {
    next.add(activityId);
  }
  openCommentIds.value = next;
}

async function handlePostComment(activityId: string): Promise<void> {
  const raw = commentDrafts[activityId] ?? "";
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    toastStore.error("Please enter a comment before posting.");
    return;
  }

  const created = await feedStore.addComment(activityId, trimmed);
  if (created) {
    commentDrafts[activityId] = "";
    const next = new Set(openCommentIds.value);
    next.add(activityId);
    openCommentIds.value = next;
  }
}

onMounted(() => {
  void feedStore.fetchFeed();
});
</script>

<template>
  <section class="mx-auto max-w-4xl space-y-6">
    <header
      class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-color)] pb-5"
    >
      <div class="space-y-1">
        <h1 class="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Activity Feed
        </h1>
        <p class="text-sm text-slate-400">
          Recent reviews, status updates, and tier lists from you and your friends.
        </p>
      </div>

      <button
        type="button"
        :disabled="feedStore.loading"
        class="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-indigo-500/60 hover:bg-slate-800 disabled:opacity-50"
        @click="feedStore.fetchFeed()"
      >
        <span
          v-if="feedStore.loading"
          class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-400/30 border-t-slate-200"
        />
        <span>{{ feedStore.loading ? "Refreshing..." : "Refresh" }}</span>
      </button>
    </header>

    <!-- Loading Skeleton -->
    <div
      v-if="feedStore.loading && feedStore.activities.length === 0"
      class="space-y-4"
      aria-busy="true"
      aria-label="Loading activity feed"
    >
      <div
        v-for="n in 4"
        :key="n"
        class="flex gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
      >
        <div class="h-10 w-10 shrink-0 animate-pulse rounded-full bg-slate-800" />
        <div class="flex-1 space-y-2.5">
          <div class="h-4 w-2/3 animate-pulse rounded bg-slate-800" />
          <div class="h-3 w-1/3 animate-pulse rounded bg-slate-800" />
        </div>
      </div>
    </div>

    <!-- Error State -->
    <div
      v-else-if="feedStore.error"
      class="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 text-sm text-rose-200 sm:flex-row sm:items-center"
      role="alert"
    >
      <div class="space-y-1">
        <p class="font-semibold text-rose-100">Could not load activity feed</p>
        <p class="text-xs text-rose-300/90">{{ feedStore.error }}</p>
      </div>
      <button
        type="button"
        class="rounded-lg bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
        @click="feedStore.fetchFeed()"
      >
        Try Again
      </button>
    </div>

    <!-- Empty State -->
    <div
      v-else-if="feedStore.activities.length === 0"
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
            d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
          />
        </svg>
      </div>
      <h2 class="text-base font-semibold text-white">Your feed is quiet</h2>
      <p class="mt-1.5 max-w-md text-sm text-slate-400">
        Rate items, update your tracking status, create a tier list, or connect with friends to see updates appear here.
      </p>
      <div class="mt-5 flex flex-wrap justify-center gap-3">
        <RouterLink
          :to="{ name: 'home' }"
          class="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
        >
          Browse Shelf
        </RouterLink>
        <RouterLink
          :to="{ name: 'friends' }"
          class="rounded-xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
        >
          Manage Friends
        </RouterLink>
      </div>
    </div>

    <!-- Timeline List -->
    <ol
      v-else
      class="relative space-y-4 before:absolute before:bottom-6 before:left-5 before:top-6 before:w-px before:bg-[var(--border-color)]"
    >
      <li
        v-for="activity in feedStore.activities"
        :key="activity.id"
        class="relative flex gap-4 pl-0"
      >
        <!-- Action Icon Node -->
        <div
          class="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border shadow-sm"
          :class="getActionVisual(activity.action_type).nodeClass"
        >
          <!-- Star Icon for Reviews -->
          <svg
            v-if="activity.action_type === 'REVIEWED_ITEM'"
            xmlns="http://www.w3.org/2000/svg"
            class="h-4 w-4"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
            />
          </svg>

          <!-- Check-Circle Icon for Tracking Status -->
          <svg
            v-else-if="activity.action_type === 'CHANGED_STATUS'"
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
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>

          <!-- Grid/List Icon for Tier Lists -->
          <svg
            v-else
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
              d="M4 6h16M4 12h16M4 18h10"
            />
          </svg>
        </div>

        <!-- Activity Card -->
        <article
          class="flex-1 space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-4 transition hover:border-[var(--border-subtle)]"
        >
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0 flex-1 space-y-2">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <span
                  class="rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
                  :class="getActionVisual(activity.action_type).tagClass"
                >
                  {{ getActionVisual(activity.action_type).tagLabel }}
                </span>
                <span class="text-slate-500">
                  {{ formatRelativeTime(activity.created_at) }}
                </span>
              </div>

              <!-- REVIEWED_ITEM copy -->
              <p
                v-if="activity.action_type === 'REVIEWED_ITEM'"
                class="text-sm leading-relaxed text-slate-200"
              >
                <RouterLink
                  :to="{
                    name: 'user-profile',
                    params: { username: activity.user.username },
                  }"
                  class="font-semibold text-white hover:text-indigo-300"
                >
                  {{ activity.user.username }}
                </RouterLink>
                reviewed
                <RouterLink
                  v-if="activity.item"
                  :to="{ name: 'item-detail', params: { id: activity.item.id } }"
                  class="font-semibold text-indigo-300 hover:underline"
                >
                  {{ activity.item.title }}
                </RouterLink>
                <span v-else class="font-semibold text-slate-300">an item</span>
                <template v-if="activity.review">
                  :
                  <span
                    class="ml-1 inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-xs font-bold text-amber-300"
                  >
                    {{ activity.review.rating }}/10
                  </span>
                </template>
              </p>

              <!-- CHANGED_STATUS copy -->
              <p
                v-else-if="activity.action_type === 'CHANGED_STATUS'"
                class="text-sm leading-relaxed text-slate-200"
              >
                <RouterLink
                  :to="{
                    name: 'user-profile',
                    params: { username: activity.user.username },
                  }"
                  class="font-semibold text-white hover:text-indigo-300"
                >
                  {{ activity.user.username }}
                </RouterLink>
                changed status of
                <RouterLink
                  v-if="activity.item"
                  :to="{ name: 'item-detail', params: { id: activity.item.id } }"
                  class="font-semibold text-indigo-300 hover:underline"
                >
                  {{ activity.item.title }}
                </RouterLink>
                <span v-else class="font-semibold text-slate-300">an item</span>
                <template v-if="activity.item_status">
                  to
                  <span
                    class="ml-1 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold"
                    :class="STATUS_META[activity.item_status].badgeClass"
                  >
                    {{ STATUS_META[activity.item_status].label }}
                  </span>
                </template>
              </p>

              <!-- CREATED_TIERLIST copy -->
              <p v-else class="text-sm leading-relaxed text-slate-200">
                <RouterLink
                  :to="{
                    name: 'user-profile',
                    params: { username: activity.user.username },
                  }"
                  class="font-semibold text-white hover:text-indigo-300"
                >
                  {{ activity.user.username }}
                </RouterLink>
                created a tier list:
                <RouterLink
                  v-if="activity.tierList"
                  :to="{ name: 'tier-list', params: { id: activity.tierList.id } }"
                  class="font-semibold text-indigo-300 hover:underline"
                >
                  {{ activity.tierList.title }}
                </RouterLink>
                <span v-else class="font-semibold text-slate-300">
                  a new tier list
                </span>
                <span
                  v-if="activity.tierList?.folder"
                  class="ml-1.5 rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-400"
                >
                  {{ activity.tierList.folder.name }}
                </span>
              </p>

              <!-- Optional Review Excerpt -->
              <p
                v-if="activity.action_type === 'REVIEWED_ITEM' && activity.review?.text"
                class="line-clamp-2 border-l-2 border-slate-700 pl-3 text-xs italic text-slate-400"
              >
                "{{ activity.review.text }}"
              </p>
            </div>

            <!-- Optional Cover Thumbnail for Item Activities -->
            <RouterLink
              v-if="
                activity.item &&
                activity.item.cover_image_url &&
                !brokenThumbs.has(activity.id)
              "
              :to="{ name: 'item-detail', params: { id: activity.item.id } }"
              class="relative hidden h-16 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--app-bg)] sm:block"
            >
              <SkeletonLoader
                v-if="!loadedThumbs.has(activity.id)"
                class="absolute inset-0 h-full w-full"
                rounded-class="rounded-none"
              />
              <img
                :src="activity.item.cover_image_url"
                :alt="activity.item.title"
                loading="lazy"
                class="h-full w-full object-cover transition-opacity duration-300"
                :class="
                  loadedThumbs.has(activity.id) ? 'opacity-100' : 'opacity-0'
                "
                @load="markThumbLoaded(activity.id)"
                @error="markThumbBroken(activity.id)"
              />
            </RouterLink>
          </div>

          <!-- Interactive Footer: Likes & Comments -->
          <div
            class="flex flex-wrap items-center gap-2.5 border-t border-[var(--border-color)] pt-2.5"
          >
            <button
              type="button"
              :disabled="feedStore.togglingLikeIds.has(activity.id)"
              :aria-pressed="activity.liked_by_me"
              class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition disabled:opacity-60"
              :class="
                activity.liked_by_me
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-[var(--border-color)] bg-[var(--app-bg)] text-slate-300 hover:border-rose-500/40 hover:text-rose-200'
              "
              @click="feedStore.toggleLike(activity.id)"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-3.5 w-3.5"
                :fill="activity.liked_by_me ? 'currentColor' : 'none'"
                viewBox="0 0 24 24"
                stroke="currentColor"
                stroke-width="2"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
              <span>{{ activity.like_count }}</span>
            </button>

            <button
              type="button"
              :aria-expanded="openCommentIds.has(activity.id)"
              class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition"
              :class="
                openCommentIds.has(activity.id)
                  ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                  : 'border-[var(--border-color)] bg-[var(--app-bg)] text-slate-300 hover:border-indigo-500/40 hover:text-indigo-200'
              "
              @click="toggleCommentsPanel(activity.id)"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                stroke-width="2"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
              <span>
                {{ activity.comments.length }}
                {{ activity.comments.length === 1 ? "Comment" : "Comments" }}
              </span>
            </button>
          </div>

          <!-- Collapsible Comments Section -->
          <div
            v-if="openCommentIds.has(activity.id)"
            class="space-y-3 rounded-xl border border-[var(--border-color)] bg-[var(--app-bg)] p-3"
          >
            <p
              v-if="activity.comments.length === 0"
              class="text-xs text-slate-400"
            >
              No comments yet. Start the conversation!
            </p>

            <ul v-else class="space-y-2.5">
              <li
                v-for="comment in activity.comments"
                :key="comment.id"
                class="flex items-start gap-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--panel-bg)] p-2.5"
              >
                <RouterLink
                  :to="{
                    name: 'user-profile',
                    params: { username: comment.user.username },
                  }"
                  class="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-500/20 text-[11px] font-bold uppercase text-indigo-300"
                >
                  <img
                    v-if="resolveAvatarUrl(comment.user.avatar_url)"
                    :src="resolveAvatarUrl(comment.user.avatar_url) ?? undefined"
                    :alt="comment.user.username"
                    class="h-full w-full object-cover"
                  />
                  <span v-else>{{ comment.user.username.slice(0, 1) }}</span>
                </RouterLink>

                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2 text-xs">
                      <RouterLink
                        :to="{
                          name: 'user-profile',
                          params: { username: comment.user.username },
                        }"
                        class="font-semibold text-white hover:text-indigo-300"
                      >
                        {{ comment.user.username }}
                      </RouterLink>
                      <span class="text-[11px] text-slate-500">
                        {{ formatRelativeTime(comment.created_at) }}
                      </span>
                    </div>

                    <button
                      v-if="
                        authStore.user?.id === comment.user.id ||
                        authStore.user?.id === activity.user_id
                      "
                      type="button"
                      :disabled="feedStore.deletingCommentIds.has(comment.id)"
                      class="text-[11px] font-medium text-rose-300 transition hover:text-rose-200 hover:underline disabled:opacity-50"
                      @click="feedStore.deleteComment(activity.id, comment.id)"
                    >
                      {{
                        feedStore.deletingCommentIds.has(comment.id)
                          ? "Deleting..."
                          : "Delete"
                      }}
                    </button>
                  </div>

                  <p class="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                    {{ comment.text }}
                  </p>
                </div>
              </li>
            </ul>

            <form
              class="flex gap-2"
              @submit.prevent="handlePostComment(activity.id)"
            >
              <input
                v-model="commentDrafts[activity.id]"
                type="text"
                maxlength="1000"
                placeholder="Write a comment..."
                aria-label="Write a comment"
                class="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="submit"
                :disabled="feedStore.submittingCommentIds.has(activity.id)"
                class="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {{
                  feedStore.submittingCommentIds.has(activity.id)
                    ? "Posting..."
                    : "Post"
                }}
              </button>
            </form>
          </div>
        </article>
      </li>
    </ol>
  </section>
</template>
