<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { apiClient } from "./api/client";
import Omnibar from "./components/Omnibar.vue";
import ToastContainer from "./components/ToastContainer.vue";
import { useAuthStore } from "./stores/authStore";
import { useFeedStore } from "./stores/feedStore";
import { useFolderStore } from "./stores/folderStore";
import { useFriendStore } from "./stores/friendStore";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const feedStore = useFeedStore();
const folderStore = useFolderStore();
const friendStore = useFriendStore();

const searchQuery = ref(
  typeof route.query["search"] === "string" ? route.query["search"] : "",
);

const showNewFolderModal = ref(false);
const showOmnibar = ref(false);
const newFolderName = ref("");
const newFolderPublic = ref(true);
const folderFormError = ref<string | null>(null);

const firstFolderSlug = computed(
  () => folderStore.folders[0]?.slug ?? null,
);

const isLightTheme = computed(() => authStore.user?.theme === "light");
const activeColorTheme = computed(() => authStore.user?.color_theme || "indigo");
const activeBgTheme = computed(() => authStore.user?.bg_theme || "slate");

function resolveUploadUrl(raw?: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw;
  }
  const baseUrl = (
    apiClient.defaults.baseURL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

const resolvedBackgroundUrl = computed(() =>
  resolveUploadUrl(authStore.user?.custom_bg_url),
);

const resolvedAvatarUrl = computed(() =>
  resolveUploadUrl(authStore.user?.avatar_url),
);

const appContainerStyle = computed(() => {
  if (!resolvedBackgroundUrl.value) return undefined;
  return {
    backgroundImage: `url("${resolvedBackgroundUrl.value}")`,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundAttachment: "fixed",
  };
});

function syncRootThemeClass(light: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("light", light);
  document.body.classList.toggle("light", light);
}

function syncRootColorTheme(colorTheme: string): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", colorTheme);
  document.body.setAttribute("data-theme", colorTheme);
}

function syncRootBgTheme(bgTheme: string): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-bg-theme", bgTheme);
  document.body.setAttribute("data-bg-theme", bgTheme);
}

watch(
  isLightTheme,
  (light) => {
    syncRootThemeClass(light);
  },
  { immediate: true },
);

watch(
  activeColorTheme,
  (colorTheme) => {
    syncRootColorTheme(colorTheme);
  },
  { immediate: true },
);

watch(
  activeBgTheme,
  (bgTheme) => {
    syncRootBgTheme(bgTheme);
  },
  { immediate: true },
);

function handleGlobalKeydown(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    showOmnibar.value = !showOmnibar.value;
  }
}

onMounted(() => {
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", handleGlobalKeydown);
  }
  void folderStore.fetchFolders();
  if (authStore.isAuthenticated) {
    void authStore.fetchMe();
  }
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleGlobalKeydown);
  }
});

watch(
  () => authStore.isAuthenticated,
  () => {
    void folderStore.fetchFolders(true);
  },
);

watch(
  () => route.query["search"],
  (newSearch) => {
    searchQuery.value = typeof newSearch === "string" ? newSearch : "";
  },
);

async function handleSearch(): Promise<void> {
  const trimmed = searchQuery.value.trim();
  if (trimmed.length > 0) {
    await router.push({ name: "home", query: { search: trimmed } });
  } else {
    await router.push({ name: "home" });
  }
}

async function clearSearch(): Promise<void> {
  searchQuery.value = "";
  if (route.name === "home" || route.name === "category-items") {
    const nextQuery = { ...route.query };
    delete nextQuery["search"];
    await router.push({ query: nextQuery });
  }
}

function openNewFolderModal(): void {
  newFolderName.value = "";
  newFolderPublic.value = true;
  folderFormError.value = null;
  folderStore.clearError();
  showNewFolderModal.value = true;
}

function closeNewFolderModal(): void {
  if (folderStore.creating) return;
  showNewFolderModal.value = false;
  folderFormError.value = null;
  folderStore.clearError();
}

async function handleCreateFolder(): Promise<void> {
  folderFormError.value = null;
  folderStore.clearError();

  const trimmedName = newFolderName.value.trim();
  if (trimmedName.length === 0) {
    folderFormError.value = "Folder name is required.";
    return;
  }
  if (trimmedName.length > 100) {
    folderFormError.value = "Folder name cannot exceed 100 characters.";
    return;
  }

  const created = await folderStore.createFolder(
    trimmedName,
    newFolderPublic.value,
  );
  if (created) {
    showNewFolderModal.value = false;
    await router.push({
      name: "category-items",
      params: { slug: created.slug },
    });
  }
}

async function handleLogout(): Promise<void> {
  authStore.logout();
  feedStore.clearFeed();
  friendStore.clearFriendState();
  if (route.meta["requiresAuth"]) {
    await router.push({ name: "home" });
  }
}
</script>

<template>
  <div
    :class="[
      'flex min-h-screen flex-col bg-[var(--app-bg)] transition-colors duration-200',
      isLightTheme
        ? 'light text-slate-900'
        : 'text-slate-100',
    ]"
    :style="appContainerStyle"
  >
    <div
      class="flex min-h-screen flex-col"
      :class="
        resolvedBackgroundUrl
          ? isLightTheme
            ? 'bg-white/70 backdrop-blur-[2px]'
            : 'bg-slate-950/75 backdrop-blur-[2px]'
          : ''
      "
    >
    <header
      class="sticky top-0 z-40 border-b border-[var(--border-color)] bg-[var(--app-soft-bg)] backdrop-blur-md"
    >
      <div class="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <RouterLink
            to="/"
            class="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white"
          >
            <span
              class="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-extrabold text-white shadow-sm shadow-indigo-600/40"
            >
              DB
            </span>
            <span>Digital Bookshelf</span>
          </RouterLink>

          <form
            role="search"
            class="order-3 flex w-full items-center gap-2 sm:order-2 sm:w-auto sm:flex-1 sm:max-w-md"
            @submit.prevent="handleSearch"
          >
            <div class="relative flex-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                stroke-width="2"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                v-model="searchQuery"
                type="search"
                aria-label="Search media items"
                placeholder="Search titles (e.g., Dune, Elden Ring)..."
                class="w-full rounded-xl border border-[var(--border-color)] bg-[var(--panel-bg)] py-2 pl-9 pr-8 text-sm text-slate-100 placeholder-slate-500 transition focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button
                v-if="searchQuery.length > 0"
                type="button"
                aria-label="Clear search"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-200"
                @click="clearSearch"
              >
                &times;
              </button>
            </div>
            <button
              type="submit"
              class="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-indigo-500/70 hover:bg-indigo-600 hover:text-white"
            >
              Search
            </button>
          </form>

          <div class="order-2 flex items-center gap-2 sm:order-3">
            <template v-if="authStore.isAuthenticated && authStore.user">
              <RouterLink
                :to="{ name: 'friends' }"
                active-class="bg-indigo-600/20 text-indigo-300 border-indigo-500/40"
                class="rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white sm:text-sm"
              >
                Friends
              </RouterLink>
              <RouterLink
                :to="{ name: 'settings' }"
                active-class="bg-indigo-600/20 text-indigo-300 border-indigo-500/40"
                class="rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white sm:text-sm"
              >
                Settings
              </RouterLink>
              <RouterLink
                :to="{
                  name: 'user-profile',
                  params: { username: authStore.user.username },
                }"
                class="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--panel-bg)] px-2.5 py-1.5 transition hover:border-indigo-500/60"
                title="View your profile"
              >
                <img
                  v-if="resolvedAvatarUrl"
                  :src="resolvedAvatarUrl"
                  :alt="authStore.user.username"
                  class="h-6 w-6 rounded-full object-cover"
                />
                <span
                  v-else
                  class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold uppercase text-indigo-300"
                >
                  {{ authStore.user.username.slice(0, 1) }}
                </span>
                <span class="hidden text-sm font-medium text-slate-200 sm:inline">
                  {{ authStore.user.username }}
                </span>
              </RouterLink>
              <button
                type="button"
                class="rounded-lg border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 sm:text-sm"
                @click="handleLogout"
              >
                Log out
              </button>
            </template>
            <template v-else>
              <RouterLink
                :to="{ name: 'login' }"
                class="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white sm:text-sm"
              >
                Log in
              </RouterLink>
              <RouterLink
                :to="{ name: 'register' }"
                class="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 sm:px-3.5 sm:text-sm"
              >
                Sign up
              </RouterLink>
            </template>
          </div>
        </div>

        <nav
          aria-label="Primary navigation"
          class="flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          <RouterLink
            to="/"
            exact-active-class="bg-indigo-600 text-white shadow-sm"
            class="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            All
          </RouterLink>

          <RouterLink
            v-for="folder in folderStore.folders"
            :key="folder.id"
            :to="{ name: 'category-items', params: { slug: folder.slug } }"
            active-class="bg-indigo-600 text-white shadow-sm"
            class="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            {{ folder.name }}
            <span
              v-if="!folder.is_public"
              class="ml-1 text-[10px] uppercase tracking-wider text-slate-400"
              title="Private folder"
            >
              (Private)
            </span>
          </RouterLink>

          <button
            v-if="authStore.isAuthenticated"
            type="button"
            class="shrink-0 rounded-lg border border-dashed border-slate-700 px-3 py-1.5 text-xs font-medium text-indigo-300 transition hover:border-indigo-500 hover:bg-indigo-500/10 hover:text-white"
            @click="openNewFolderModal"
          >
            + New Folder
          </button>

          <div class="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              class="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--panel-bg)] px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-indigo-500/60 hover:text-white"
              @click="showOmnibar = true"
            >
              <span>Search</span>
              <kbd
                class="hidden rounded border border-[var(--border-color)] bg-[var(--app-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline-block"
              >
                Ctrl+K
              </kbd>
            </button>

            <RouterLink
              v-if="authStore.isAuthenticated"
              :to="{ name: 'feed' }"
              active-class="bg-indigo-600 text-white shadow-sm"
              class="shrink-0 rounded-lg border border-slate-700/80 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-slate-800 hover:text-white"
            >
              Feed
            </RouterLink>

            <RouterLink
              v-if="firstFolderSlug"
              :to="{ name: 'tier-category', params: { slug: firstFolderSlug } }"
              :class="
                route.name === 'tier-category' || route.name === 'tier-list'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-indigo-300 hover:bg-slate-800 hover:text-white'
              "
              class="shrink-0 rounded-lg border border-indigo-500/30 px-3 py-1.5 text-sm font-medium transition"
            >
              Tier Lists
            </RouterLink>
          </div>
        </nav>
      </div>
    </header>

    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <RouterView v-slot="{ Component }">
        <Transition name="page" mode="out-in">
          <component :is="Component" :key="route.path" />
        </Transition>
      </RouterView>
    </main>

    <footer class="border-t border-[var(--border-color)] bg-[var(--app-bg)] py-6 text-center text-xs text-slate-500">
      Digital Bookshelf &middot; Custom Media Folders, Reviews, Friends &amp; Tier Lists
    </footer>

    <!-- Create Folder Modal -->
    <div
      v-if="showNewFolderModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-folder-modal-title"
      @click.self="closeNewFolderModal"
    >
      <div
        class="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--panel-bg)] p-6 shadow-2xl"
      >
        <div class="flex items-center justify-between">
          <h2 id="create-folder-modal-title" class="text-lg font-bold text-white">
            Create New Folder
          </h2>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
            @click="closeNewFolderModal"
          >
            &times;
          </button>
        </div>

        <form class="mt-5 space-y-4" novalidate @submit.prevent="handleCreateFolder">
          <div class="space-y-1.5">
            <label
              for="new-folder-name"
              class="block text-sm font-medium text-slate-200"
            >
              Folder Name <span class="text-rose-400">*</span>
            </label>
            <input
              id="new-folder-name"
              v-model="newFolderName"
              type="text"
              maxlength="100"
              required
              placeholder="e.g., My Favorite Anime"
              class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <label class="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
            <input
              v-model="newFolderPublic"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Make folder public (visible to everyone)</span>
          </label>

          <p
            v-if="folderFormError"
            class="text-xs text-amber-300"
            role="alert"
          >
            {{ folderFormError }}
          </p>
          <p
            v-if="folderStore.error"
            class="text-xs text-rose-300"
            role="alert"
          >
            {{ folderStore.error }}
          </p>

          <div class="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              :disabled="folderStore.creating"
              class="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
              @click="closeNewFolderModal"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="folderStore.creating"
              class="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ folderStore.creating ? "Creating..." : "Create Folder" }}
            </button>
          </div>
        </form>
      </div>
    </div>
    </div>
    <Omnibar :open="showOmnibar" @close="showOmnibar = false" />
    <ToastContainer />
  </div>
</template>
