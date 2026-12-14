<script setup lang="ts">
import axios from "axios";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { apiClient } from "../api/client";
import DonutChart, {
  type DonutChartSegment,
} from "../components/DonutChart.vue";
import { useAuthStore } from "../stores/authStore";
import { useFriendStore } from "../stores/friendStore";
import type { TrackingStatusValue } from "../types/media";
import type {
  UserProfile,
  UserProfileDrilldownEntry,
} from "../types/social";

const STATUS_CHART_META: Record<
  TrackingStatusValue,
  { label: string; colorClass: string }
> = {
  PLAN_TO_WATCH: {
    label: "Planned",
    colorClass: "stroke-sky-400",
  },
  IN_PROGRESS: {
    label: "In Progress",
    colorClass: "stroke-amber-400",
  },
  COMPLETED: {
    label: "Completed",
    colorClass: "stroke-emerald-400",
  },
  DROPPED: {
    label: "Dropped",
    colorClass: "stroke-rose-400",
  },
};

const RATING_STROKE_CLASSES: Record<number, string> = {
  1: "stroke-rose-600",
  2: "stroke-rose-500",
  3: "stroke-rose-400",
  4: "stroke-orange-400",
  5: "stroke-amber-500",
  6: "stroke-amber-400",
  7: "stroke-yellow-400",
  8: "stroke-emerald-400",
  9: "stroke-teal-400",
  10: "stroke-indigo-400",
};

const props = defineProps<{
  username: string;
}>();

const route = useRoute();
const authStore = useAuthStore();
const friendStore = useFriendStore();

const profile = ref<UserProfile | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const isPrivacyLocked = ref(false);
const avatarFailed = ref(false);
const actionError = ref<string | null>(null);
const requestOverrideStatus = ref<"pending" | "accepted" | null>(null);

// Drill-down modal state
const drilldownOpen = ref(false);
const drilldownTitle = ref("");
const drilldownMode = ref<"status" | "rating">("status");
const drilldownLoading = ref(false);
const drilldownError = ref<string | null>(null);
const drilldownItems = ref<UserProfileDrilldownEntry[]>([]);

const resolvedAvatarUrl = computed(() => {
  const raw = profile.value?.avatar_url;
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw;
  }
  const baseUrl = (
    apiClient.defaults.baseURL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
});

const isOwnProfile = computed(
  () =>
    Boolean(authStore.user && profile.value) &&
    authStore.user?.username === profile.value?.username,
);

const formattedJoinDate = computed(() => {
  if (!profile.value?.created_at) return "";
  const parsed = new Date(profile.value.created_at);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(parsed);
});

const formattedAverageRating = computed(() => {
  const avg = profile.value?.stats.average_rating_given;
  if (avg === null || avg === undefined) return "N/A";
  return `${avg.toFixed(1)} / 10`;
});

const statusChartData = computed<DonutChartSegment[]>(() => {
  const countsByStatus = new Map<TrackingStatusValue, number>();
  for (const entry of profile.value?.stats.status_distribution ?? []) {
    countsByStatus.set(entry.status, entry.count);
  }

  return (
    ["COMPLETED", "IN_PROGRESS", "PLAN_TO_WATCH", "DROPPED"] as const
  )
    .map((status) => ({
      id: status,
      label: STATUS_CHART_META[status].label,
      value: countsByStatus.get(status) ?? 0,
      colorClass: STATUS_CHART_META[status].colorClass,
    }))
    .filter((segment) => segment.value > 0);
});

const ratingChartData = computed<DonutChartSegment[]>(() => {
  const distribution = profile.value?.stats.rating_distribution ?? [];
  return [...distribution]
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.rating - a.rating)
    .map((entry) => ({
      id: entry.rating,
      label: `${entry.rating} / 10`,
      value: entry.count,
      colorClass: RATING_STROKE_CLASSES[entry.rating] ?? "stroke-indigo-400",
    }));
});

const isAlreadyFriend = computed(() => {
  if (requestOverrideStatus.value === "accepted") return true;
  if (!profile.value) return false;
  return friendStore.friends.some((friend) => friend.id === profile.value?.id);
});

const incomingPendingRequest = computed(() => {
  if (!profile.value) return undefined;
  return friendStore.pendingRequests.find(
    (req) => req.requester.id === profile.value?.id,
  );
});

const isRequestPending = computed(
  () => requestOverrideStatus.value === "pending",
);

async function fetchProfile(username: string): Promise<void> {
  loading.value = true;
  error.value = null;
  isPrivacyLocked.value = false;
  avatarFailed.value = false;
  actionError.value = null;
  requestOverrideStatus.value = null;

  try {
    const response = await apiClient.get<{ data: UserProfile }>(
      `/api/users/${encodeURIComponent(username)}`,
    );
    profile.value = response.data.data;

    if (authStore.isAuthenticated) {
      await Promise.all([
        friendStore.fetchFriends(),
        friendStore.fetchPendingRequests(),
      ]);
    }
  } catch (err) {
    profile.value = null;
    if (axios.isAxiosError(err)) {
      if (err.response?.status === 403) {
        isPrivacyLocked.value = true;
      }
      const apiMsg = (
        err.response?.data as { error?: { message?: string } } | undefined
      )?.error?.message;
      error.value = apiMsg ?? err.message ?? "Failed to load user profile.";
    } else if (err instanceof Error) {
      error.value = err.message;
    } else {
      error.value = "Failed to load user profile.";
    }
  } finally {
    loading.value = false;
  }
}

async function handleSendFriendRequest(): Promise<void> {
  if (!profile.value) return;
  actionError.value = null;

  const result = await friendStore.sendFriendRequest(profile.value.id);
  if (result.ok) {
    requestOverrideStatus.value = "pending";
    return;
  }

  if (result.code === "FRIEND_REQUEST_EXISTS") {
    requestOverrideStatus.value = "pending";
    return;
  }

  if (result.code === "ALREADY_FRIENDS") {
    requestOverrideStatus.value = "accepted";
    await friendStore.fetchFriends();
    return;
  }

  actionError.value = result.message ?? "Could not send friend request.";
}

async function handleAcceptIncoming(): Promise<void> {
  if (!incomingPendingRequest.value) return;
  actionError.value = null;
  const ok = await friendStore.acceptFriendRequest(
    incomingPendingRequest.value.id,
  );
  if (ok) {
    requestOverrideStatus.value = "accepted";
  } else {
    actionError.value = friendStore.error ?? "Could not accept friend request.";
  }
}

function closeDrilldownModal(): void {
  drilldownOpen.value = false;
}

function handleDrilldownKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && drilldownOpen.value) {
    closeDrilldownModal();
  }
}

watch(
  drilldownOpen,
  (isOpen) => {
    if (typeof window === "undefined") return;
    if (isOpen) {
      window.addEventListener("keydown", handleDrilldownKeydown);
    } else {
      window.removeEventListener("keydown", handleDrilldownKeydown);
    }
  },
);

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleDrilldownKeydown);
  }
});

async function openDrilldown(
  mode: "status" | "rating",
  label: string,
  params: { status?: TrackingStatusValue; rating?: number },
): Promise<void> {
  if (!profile.value) return;
  drilldownMode.value = mode;
  drilldownTitle.value = label;
  drilldownLoading.value = true;
  drilldownError.value = null;
  drilldownItems.value = [];
  drilldownOpen.value = true;

  try {
    const response = await apiClient.get<{ data: UserProfileDrilldownEntry[] }>(
      `/api/users/${encodeURIComponent(profile.value.username)}/items`,
      { params },
    );
    drilldownItems.value = response.data.data;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const apiMsg = (
        err.response?.data as { error?: { message?: string } } | undefined
      )?.error?.message;
      drilldownError.value =
        apiMsg ?? err.message ?? "Failed to load matching items.";
    } else if (err instanceof Error) {
      drilldownError.value = err.message;
    } else {
      drilldownError.value = "Failed to load matching items.";
    }
  } finally {
    drilldownLoading.value = false;
  }
}

function handleSelectStatusSegment(segment: DonutChartSegment): void {
  if (typeof segment.id !== "string") return;
  void openDrilldown("status", segment.label, {
    status: segment.id as TrackingStatusValue,
  });
}

function handleSelectRatingSegment(segment: DonutChartSegment): void {
  if (typeof segment.id !== "number") return;
  void openDrilldown("rating", segment.label, {
    rating: segment.id,
  });
}

onMounted(() => {
  void fetchProfile(props.username);
});

watch(
  () => props.username,
  (newUsername, oldUsername) => {
    if (newUsername !== oldUsername) {
      drilldownOpen.value = false;
      void fetchProfile(newUsername);
    }
  },
);
</script>

<template>
  <section class="mx-auto max-w-4xl space-y-8">
    <RouterLink
      to="/"
      class="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-indigo-300"
    >
      <span>&larr;</span>
      <span>Back to Bookshelf</span>
    </RouterLink>

    <!-- Loading Skeleton -->
    <div
      v-if="loading"
      class="space-y-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 sm:p-8"
      aria-busy="true"
    >
      <div class="flex items-center gap-4">
        <div class="h-16 w-16 animate-pulse rounded-2xl bg-slate-800" />
        <div class="space-y-2">
          <div class="h-7 w-44 animate-pulse rounded bg-slate-800" />
          <div class="h-4 w-32 animate-pulse rounded bg-slate-800" />
        </div>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="h-24 animate-pulse rounded-xl bg-slate-800" />
        <div class="h-24 animate-pulse rounded-xl bg-slate-800" />
      </div>
    </div>

    <!-- Privacy Lockout State (403) -->
    <div
      v-else-if="isPrivacyLocked"
      class="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] px-6 py-14 text-center"
      role="status"
    >
      <div
        class="flex h-12 w-12 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-slate-300"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-6 w-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
      </div>
      <h1 class="text-lg font-bold text-white">This profile is private</h1>
      <p class="max-w-md text-sm text-slate-400">
        {{ error }}
      </p>
    </div>

    <!-- Error State -->
    <div
      v-else-if="error"
      class="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200 sm:flex-row sm:items-center"
      role="alert"
    >
      <div class="space-y-1">
        <p class="text-base font-semibold text-rose-100">
          Profile unavailable
        </p>
        <p class="text-rose-300/90">{{ error }}</p>
      </div>
      <button
        type="button"
        class="rounded-lg bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
        @click="fetchProfile(props.username)"
      >
        Retry
      </button>
    </div>

    <!-- Profile Content -->
    <template v-else-if="profile">
      <header
        class="flex flex-col justify-between gap-6 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6 sm:flex-row sm:items-center sm:p-8"
      >
        <div class="flex items-start gap-4">
          <div
            class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-indigo-600/20 text-2xl font-bold uppercase text-indigo-300 ring-1 ring-indigo-500/40"
          >
            <img
              v-if="resolvedAvatarUrl && !avatarFailed"
              :src="resolvedAvatarUrl"
              :alt="profile.username"
              class="h-full w-full object-cover"
              @error="avatarFailed = true"
            />
            <span v-else>{{ profile.username.slice(0, 1) }}</span>
          </div>
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2.5">
              <h1 class="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {{ profile.username }}
              </h1>
              <span
                v-if="isOwnProfile"
                class="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/30"
              >
                You
              </span>
              <span
                v-if="isOwnProfile"
                class="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-slate-300"
              >
                {{
                  profile.profile_visibility === "PUBLIC"
                    ? "Public"
                    : profile.profile_visibility === "FRIENDS_ONLY"
                      ? "Friends Only"
                      : "Private"
                }}
              </span>
            </div>
            <p class="text-sm text-slate-400">
              Joined {{ formattedJoinDate }}
            </p>
            <p
              v-if="profile.bio"
              class="max-w-xl whitespace-pre-line pt-1 text-sm leading-relaxed text-slate-300"
            >
              {{ profile.bio }}
            </p>
          </div>
        </div>

        <!-- Friend Action Area -->
        <div class="flex flex-col items-start gap-2 sm:items-end">
          <template v-if="isOwnProfile">
            <RouterLink
              :to="{ name: 'friends' }"
              class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-indigo-500/70 hover:text-white"
            >
              Manage Friends
            </RouterLink>
          </template>

          <template v-else-if="!authStore.isAuthenticated">
            <RouterLink
              :to="{ name: 'login', query: { redirect: route.fullPath } }"
              class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-indigo-500/70 hover:text-white"
            >
              Log in to add friend
            </RouterLink>
          </template>

          <template v-else-if="isAlreadyFriend">
            <span
              class="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-300"
            >
              &#10003; Friends
            </span>
          </template>

          <template v-else-if="incomingPendingRequest">
            <button
              type="button"
              :disabled="friendStore.actionLoading"
              class="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
              @click="handleAcceptIncoming"
            >
              {{
                friendStore.actionLoading
                  ? "Accepting..."
                  : "Accept Friend Request"
              }}
            </button>
          </template>

          <template v-else-if="isRequestPending">
            <span
              class="inline-flex items-center rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-300"
            >
              Request Pending
            </span>
          </template>

          <template v-else>
            <button
              type="button"
              :disabled="friendStore.actionLoading"
              class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
              @click="handleSendFriendRequest"
            >
              <span
                v-if="friendStore.actionLoading"
                class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
              <span>{{
                friendStore.actionLoading ? "Sending..." : "Add Friend"
              }}</span>
            </button>
          </template>

          <p v-if="actionError" class="text-xs text-rose-300" role="alert">
            {{ actionError }}
          </p>
        </div>
      </header>

      <!-- User Statistics -->
      <section aria-labelledby="profile-stats-heading" class="space-y-4">
        <h2
          id="profile-stats-heading"
          class="text-sm font-semibold uppercase tracking-wider text-slate-400"
        >
          Statistics
        </h2>

        <div class="grid gap-4 sm:grid-cols-2">
          <div
            class="rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6"
          >
            <p class="text-xs font-medium uppercase tracking-wider text-slate-400">
              Total Reviews
            </p>
            <p class="mt-2 text-3xl font-bold text-white">
              {{ profile.stats.total_reviews }}
            </p>
          </div>

          <div
            class="rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6"
          >
            <p class="text-xs font-medium uppercase tracking-wider text-slate-400">
              Average Rating Given
            </p>
            <p class="mt-2 text-3xl font-bold text-amber-400">
              {{ formattedAverageRating }}
            </p>
          </div>
        </div>

        <div class="grid gap-6 md:grid-cols-2">
          <DonutChart
            title="Item Tracking Breakdown"
            subtitle="Click a status pill to view matching items"
            total-label="Tracked"
            empty-message="No tracked items yet."
            :data="statusChartData"
            @select="handleSelectStatusSegment"
          />

          <DonutChart
            title="Rating Distribution"
            subtitle="Click a score pill to inspect rated items"
            total-label="Reviews"
            empty-message="No reviews submitted yet."
            :data="ratingChartData"
            @select="handleSelectRatingSegment"
          />
        </div>
      </section>

      <!-- Stat Drill-Down Modal -->
      <Teleport to="body">
        <div
          v-if="drilldownOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drilldown-modal-title"
          @click.self="closeDrilldownModal"
        >
          <div
            class="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] shadow-2xl"
          >
            <div
              class="flex items-start justify-between gap-4 border-b border-[var(--border-color)] px-6 py-4"
            >
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                  {{
                    drilldownMode === "status"
                      ? "Tracking Status"
                      : "Review Score"
                  }}
                </p>
                <h3
                  id="drilldown-modal-title"
                  class="mt-0.5 text-lg font-bold text-white"
                >
                  {{ drilldownTitle }}
                  <span
                    v-if="!drilldownLoading && !drilldownError"
                    class="ml-1 text-sm font-normal text-slate-400"
                  >
                    ({{ drilldownItems.length }})
                  </span>
                </h3>
              </div>
              <button
                type="button"
                class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                aria-label="Close modal"
                @click="closeDrilldownModal"
              >
                &times;
              </button>
            </div>

            <div class="flex-1 overflow-y-auto p-4">
              <div
                v-if="drilldownLoading"
                class="flex flex-col items-center justify-center gap-3 py-12 text-xs text-slate-400"
              >
                <span
                  class="h-6 w-6 animate-spin rounded-full border-2 border-indigo-400/30 border-t-indigo-400"
                />
                <span>Loading items...</span>
              </div>

              <div
                v-else-if="drilldownError"
                class="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200"
                role="alert"
              >
                {{ drilldownError }}
              </div>

              <div
                v-else-if="drilldownItems.length === 0"
                class="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--app-bg)] px-4 py-10 text-center text-xs text-slate-400"
              >
                No accessible items found for {{ drilldownTitle }}.
              </div>

              <ul v-else class="space-y-2.5">
                <li
                  v-for="entry in drilldownItems"
                  :key="entry.item.id"
                >
                  <RouterLink
                    :to="{ name: 'item-detail', params: { id: entry.item.id } }"
                    class="flex items-start gap-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--app-bg)] p-3 transition hover:border-indigo-500/60"
                    @click="closeDrilldownModal"
                  >
                    <div
                      class="h-14 w-10 shrink-0 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--panel-bg)]"
                    >
                      <img
                        v-if="entry.item.cover_image_url"
                        :src="entry.item.cover_image_url"
                        :alt="entry.item.title"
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
                      <p class="truncate text-sm font-semibold text-white">
                        {{ entry.item.title }}
                      </p>
                      <p class="text-xs text-slate-400">
                        {{ entry.item.folder.name }}
                      </p>
                      <p
                        v-if="drilldownMode === 'rating' && entry.review_text"
                        class="line-clamp-2 border-l-2 border-[var(--border-subtle)] pl-2 text-xs italic text-slate-300"
                      >
                        "{{ entry.review_text }}"
                      </p>
                    </div>

                    <span class="shrink-0 self-center text-xs font-medium text-indigo-300">
                      View &rarr;
                    </span>
                  </RouterLink>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </Teleport>
    </template>
  </section>
</template>
