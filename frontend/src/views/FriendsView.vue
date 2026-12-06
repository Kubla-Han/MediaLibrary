<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { useFriendStore } from "../stores/friendStore";

const friendStore = useFriendStore();
const acceptingId = ref<string | null>(null);

async function loadFriendData(): Promise<void> {
  await Promise.all([
    friendStore.fetchFriends(),
    friendStore.fetchPendingRequests(),
  ]);
}

function formatRequestDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

async function handleAccept(friendshipId: string): Promise<void> {
  acceptingId.value = friendshipId;
  try {
    await friendStore.acceptFriendRequest(friendshipId);
  } finally {
    acceptingId.value = null;
  }
}

onMounted(() => {
  void loadFriendData();
});
</script>

<template>
  <section class="mx-auto max-w-5xl space-y-8">
    <header
      class="flex flex-col justify-between gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-end"
    >
      <div>
        <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          Social Connections
        </p>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Friends &amp; Requests
        </h1>
      </div>

      <span class="text-sm text-slate-400">
        {{ friendStore.friends.length }}
        {{ friendStore.friends.length === 1 ? "friend" : "friends" }}
      </span>
    </header>

    <div
      v-if="friendStore.error"
      class="flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200 sm:flex-row sm:items-center"
      role="alert"
    >
      <div>
        <p class="font-semibold text-rose-100">Unable to load social data</p>
        <p class="text-rose-300/90">{{ friendStore.error }}</p>
      </div>
      <button
        type="button"
        class="rounded-lg bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
        @click="loadFriendData"
      >
        Retry
      </button>
    </div>

    <!-- Pending Incoming Requests -->
    <section aria-labelledby="pending-requests-heading" class="space-y-4">
      <div class="flex items-center justify-between">
        <h2
          id="pending-requests-heading"
          class="text-lg font-semibold text-white"
        >
          Pending Requests
        </h2>
        <span
          v-if="friendStore.pendingRequests.length > 0"
          class="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30"
        >
          {{ friendStore.pendingRequests.length }} pending
        </span>
      </div>

      <div
        v-if="friendStore.loading && friendStore.pendingRequests.length === 0"
        class="space-y-3"
      >
        <div
          v-for="n in 2"
          :key="n"
          class="h-16 animate-pulse rounded-xl border border-slate-800 bg-slate-900"
        />
      </div>

      <div
        v-else-if="friendStore.pendingRequests.length === 0"
        class="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400"
      >
        No pending friend requests right now.
      </div>

      <ul v-else class="space-y-3">
        <li
          v-for="request in friendStore.pendingRequests"
          :key="request.id"
          class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
        >
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-bold uppercase text-indigo-300"
            >
              {{ request.requester.username.slice(0, 1) }}
            </div>
            <div>
              <RouterLink
                :to="{
                  name: 'user-profile',
                  params: { username: request.requester.username },
                }"
                class="text-sm font-semibold text-white transition hover:text-indigo-300"
              >
                {{ request.requester.username }}
              </RouterLink>
              <p class="text-xs text-slate-500">
                Requested {{ formatRequestDate(request.created_at) }}
              </p>
            </div>
          </div>

          <button
            type="button"
            :disabled="acceptingId === request.id"
            class="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            @click="handleAccept(request.id)"
          >
            <span
              v-if="acceptingId === request.id"
              class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white"
            />
            <span>{{
              acceptingId === request.id ? "Accepting..." : "Accept"
            }}</span>
          </button>
        </li>
      </ul>
    </section>

    <!-- Accepted Friends Grid -->
    <section aria-labelledby="friends-list-heading" class="space-y-4">
      <h2 id="friends-list-heading" class="text-lg font-semibold text-white">
        Your Friends
      </h2>

      <div
        v-if="friendStore.loading && friendStore.friends.length === 0"
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3"
      >
        <div
          v-for="n in 3"
          :key="n"
          class="h-20 animate-pulse rounded-2xl border border-slate-800 bg-slate-900"
        />
      </div>

      <div
        v-else-if="friendStore.friends.length === 0"
        class="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400"
      >
        You haven&apos;t added any friends yet. Visit a user&apos;s profile to
        send a friend request!
      </div>

      <div
        v-else
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3"
      >
        <RouterLink
          v-for="friend in friendStore.friends"
          :key="friend.id"
          :to="{
            name: 'user-profile',
            params: { username: friend.username },
          }"
          class="group flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-4 transition hover:-translate-y-0.5 hover:border-indigo-500/60 hover:bg-slate-900"
        >
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-bold uppercase text-indigo-300"
            >
              {{ friend.username.slice(0, 1) }}
            </div>
            <span
              class="text-sm font-semibold text-slate-100 transition group-hover:text-indigo-300"
            >
              {{ friend.username }}
            </span>
          </div>
          <span
            class="text-xs font-medium text-slate-500 transition group-hover:text-indigo-400"
          >
            Profile &rarr;
          </span>
        </RouterLink>
      </div>
    </section>
  </section>
</template>
