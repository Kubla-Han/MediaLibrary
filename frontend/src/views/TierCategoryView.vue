<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { useAuthStore } from "../stores/authStore";
import { useFolderStore } from "../stores/folderStore";
import { useTierStore } from "../stores/tierStore";

const props = defineProps<{
  slug: string;
}>();

const router = useRouter();
const authStore = useAuthStore();
const folderStore = useFolderStore();
const tierStore = useTierStore();

const showCreateModal = ref(false);
const newTitle = ref("");
const formError = ref<string | null>(null);

const currentFolder = computed(() => folderStore.findFolderBySlug(props.slug));

async function loadFolderTierLists(): Promise<void> {
  if (!currentFolder.value) return;
  await tierStore.fetchFolderLists(currentFolder.value.id);
}

function openCreateModal(): void {
  newTitle.value = "";
  formError.value = null;
  tierStore.clearError();
  showCreateModal.value = true;
}

function closeCreateModal(): void {
  showCreateModal.value = false;
  formError.value = null;
}

async function handleCreateList(): Promise<void> {
  if (!currentFolder.value) return;
  formError.value = null;

  const trimmed = newTitle.value.trim();
  if (trimmed.length === 0) {
    formError.value = "Please enter a title for your tier list.";
    return;
  }
  if (trimmed.length > 120) {
    formError.value = "Title cannot exceed 120 characters.";
    return;
  }

  const created = await tierStore.createTierList({
    folder_id: currentFolder.value.id,
    title: trimmed,
  });

  if (created) {
    showCreateModal.value = false;
    await router.push({ name: "tier-list", params: { id: created.id } });
  }
}

function formatCreatedDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

onMounted(async () => {
  await folderStore.fetchFolders(false);
  if (currentFolder.value) {
    await loadFolderTierLists();
  }
});

watch(
  () => currentFolder.value?.id,
  (folderId) => {
    if (folderId) {
      void loadFolderTierLists();
    }
  },
);
</script>

<template>
  <section class="space-y-8">
    <div
      v-if="folderStore.loading && !folderStore.loaded"
      class="h-48 animate-pulse rounded-2xl bg-slate-900"
    />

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
      <header
        class="flex flex-col gap-5 rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/40 p-6 sm:p-8"
      >
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div class="space-y-1">
            <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Community Tier Lists
            </p>
            <h1 class="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {{ currentFolder.name }} Tier Lists
            </h1>
            <p class="text-sm text-slate-400">
              Explore rankings or build your own S–D tier list for
              {{ currentFolder.name }}.
            </p>
          </div>

          <div class="flex items-center gap-3">
            <button
              v-if="authStore.isAuthenticated"
              type="button"
              class="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500"
              @click="openCreateModal"
            >
              + Create New Tier List
            </button>
            <RouterLink
              v-else
              :to="{
                name: 'login',
                query: { redirect: `/tiers/${currentFolder.slug}` },
              }"
              class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-indigo-500/70 hover:text-white"
            >
              Log in to create a list
            </RouterLink>
          </div>
        </div>

        <!-- Folder Switcher Pills -->
        <nav
          aria-label="Tier list folders"
          class="flex flex-wrap gap-2 border-t border-slate-800/80 pt-4"
        >
          <RouterLink
            v-for="folder in folderStore.folders"
            :key="folder.id"
            :to="{ name: 'tier-category', params: { slug: folder.slug } }"
            active-class="border-indigo-500 bg-indigo-600/20 text-indigo-200"
            class="rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1 text-xs font-medium text-slate-300 transition hover:border-indigo-500/60 hover:text-white"
          >
            {{ folder.name }}
          </RouterLink>
        </nav>
      </header>

      <div
        v-if="tierStore.error && !showCreateModal"
        class="flex items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        role="alert"
      >
        <span>{{ tierStore.error }}</span>
        <button
          type="button"
          class="rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
          @click="loadFolderTierLists"
        >
          Retry
        </button>
      </div>

      <div
        v-if="tierStore.loading"
        class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
      >
        <div
          v-for="n in 6"
          :key="n"
          class="h-52 animate-pulse rounded-2xl border border-slate-800 bg-slate-900"
        />
      </div>

      <div
        v-else-if="tierStore.categoryLists.length === 0 && !tierStore.error"
        class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center"
      >
        <p class="text-base font-semibold text-slate-200">
          No {{ currentFolder.name }} tier lists yet
        </p>
        <p class="mt-1 max-w-md text-sm text-slate-400">
          Be the first to rank items in {{ currentFolder.name }}!
        </p>
        <button
          v-if="authStore.isAuthenticated"
          type="button"
          class="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          @click="openCreateModal"
        >
          Create First Tier List
        </button>
      </div>

      <div
        v-else
        class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
      >
        <RouterLink
          v-for="list in tierStore.categoryLists"
          :key="list.id"
          :to="{ name: 'tier-list', params: { id: list.id } }"
          class="group flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 transition hover:-translate-y-1 hover:border-indigo-500/60 hover:bg-slate-900"
        >
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <h2
                class="line-clamp-2 text-lg font-bold text-white transition group-hover:text-indigo-300"
              >
                {{ list.title }}
              </h2>
              <span
                class="shrink-0 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300"
              >
                {{ list._count?.entries ?? list.entries?.length ?? 0 }} items
              </span>
            </div>

            <!-- Thumbnail Strip -->
            <div class="grid grid-cols-4 gap-2">
              <div
                v-for="slot in 4"
                :key="slot"
                class="aspect-[2/3] overflow-hidden rounded-lg border border-slate-800 bg-slate-800/70"
              >
                <img
                  v-if="list.entries?.[slot - 1]?.item.cover_image_url"
                  :src="list.entries[slot - 1]!.item.cover_image_url!"
                  :alt="list.entries[slot - 1]!.item.title"
                  class="h-full w-full object-cover"
                />
                <div
                  v-else-if="list.entries?.[slot - 1]"
                  class="flex h-full items-center justify-center p-1 text-center text-[10px] font-medium text-slate-300"
                >
                  {{ list.entries[slot - 1]!.item.title }}
                </div>
              </div>
            </div>
          </div>

          <div
            class="flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400"
          >
            <span>by {{ list.user.username }}</span>
            <span>{{ formatCreatedDate(list.created_at) }}</span>
          </div>
        </RouterLink>
      </div>
    </template>

    <!-- Create Tier List Modal -->
    <div
      v-if="showCreateModal && currentFolder"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-tierlist-title"
    >
      <div
        class="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
      >
        <div class="flex items-center justify-between">
          <h2 id="create-tierlist-title" class="text-lg font-bold text-white">
            New {{ currentFolder.name }} Tier List
          </h2>
          <button
            type="button"
            class="text-slate-400 hover:text-white"
            aria-label="Close modal"
            @click="closeCreateModal"
          >
            &times;
          </button>
        </div>

        <form class="mt-5 space-y-4" @submit.prevent="handleCreateList">
          <div class="space-y-1.5">
            <label
              for="tierlist-title-input"
              class="block text-sm font-medium text-slate-200"
            >
              Title
            </label>
            <input
              id="tierlist-title-input"
              v-model="newTitle"
              type="text"
              maxlength="120"
              required
              placeholder="e.g., Top Sci-Fi Picks of All Time"
              class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <p v-if="formError" class="text-xs text-amber-300" role="alert">
            {{ formError }}
          </p>
          <p v-if="tierStore.error" class="text-xs text-rose-300" role="alert">
            {{ tierStore.error }}
          </p>

          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
              @click="closeCreateModal"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="tierStore.saving"
              class="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ tierStore.saving ? "Creating..." : "Create & Rank" }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
