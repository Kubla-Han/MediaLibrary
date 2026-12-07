<script setup lang="ts">
import axios from "axios";
import { computed, onMounted, ref, watch } from "vue";
import { apiClient } from "../api/client";
import { useAuthStore } from "../stores/authStore";
import { useToastStore } from "../stores/toastStore";
import type {
  BgTheme,
  ColorTheme,
  ProfileVisibility,
  ViewLayout,
} from "../types/auth";

const MAX_BG_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_BIO_LENGTH = 500;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface ColorAccentOption {
  value: ColorTheme;
  label: string;
  swatchHex: string;
}

const COLOR_ACCENT_OPTIONS: ReadonlyArray<ColorAccentOption> = [
  { value: "indigo", label: "Indigo", swatchHex: "#4f46e5" },
  { value: "emerald", label: "Emerald", swatchHex: "#059669" },
  { value: "amber", label: "Amber", swatchHex: "#d97706" },
  { value: "rose", label: "Rose", swatchHex: "#e11d48" },
];

interface BgThemeOption {
  value: BgTheme;
  label: string;
  darkSwatchHex: string;
  lightSwatchHex: string;
}

const BG_THEME_OPTIONS: ReadonlyArray<BgThemeOption> = [
  {
    value: "slate",
    label: "Slate",
    darkSwatchHex: "#0f172a",
    lightSwatchHex: "#e2e8f0",
  },
  {
    value: "mocha",
    label: "Mocha",
    darkSwatchHex: "#261f1b",
    lightSwatchHex: "#e8ddd2",
  },
  {
    value: "sage",
    label: "Sage",
    darkSwatchHex: "#1b241e",
    lightSwatchHex: "#dce5d7",
  },
  {
    value: "lavender",
    label: "Lavender",
    darkSwatchHex: "#221e2e",
    lightSwatchHex: "#e3ddf0",
  },
  {
    value: "dusty-blue",
    label: "Dusty Blue",
    darkSwatchHex: "#1b2430",
    lightSwatchHex: "#d7e2ed",
  },
];

const VISIBILITY_OPTIONS: ReadonlyArray<{
  value: ProfileVisibility;
  label: string;
  description: string;
}> = [
  {
    value: "PUBLIC",
    label: "Public",
    description: "Anyone can view your profile, bio, and review stats.",
  },
  {
    value: "FRIENDS_ONLY",
    label: "Friends Only",
    description: "Only accepted friends can view your profile and feed activity.",
  },
  {
    value: "PRIVATE",
    label: "Private",
    description: "Only you can view your profile and activity feed.",
  },
];

const authStore = useAuthStore();
const toastStore = useToastStore();

const bioDraft = ref<string>(authStore.user?.bio ?? "");
const visibilityDraft = ref<ProfileVisibility>(
  authStore.user?.profile_visibility ?? "PUBLIC",
);
const uploadingBg = ref(false);
const uploadingAvatar = ref(false);

const selectedTheme = computed(() =>
  authStore.user?.theme === "light" ? "light" : "dark",
);
const selectedColorTheme = computed<ColorTheme>(
  () => (authStore.user?.color_theme as ColorTheme | undefined) ?? "indigo",
);
const selectedBgTheme = computed<BgTheme>(
  () => (authStore.user?.bg_theme as BgTheme | undefined) ?? "slate",
);
const selectedLayout = computed<ViewLayout>(
  () => authStore.user?.default_layout ?? "GRID",
);
const currentBgUrl = computed(() => authStore.user?.custom_bg_url ?? null);
const currentAvatarUrl = computed(() => authStore.user?.avatar_url ?? null);

function resolveUploadUrl(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw;
  }
  const baseUrl = (
    apiClient.defaults.baseURL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

const resolvedBgPreviewUrl = computed(() =>
  resolveUploadUrl(currentBgUrl.value),
);
const resolvedAvatarPreviewUrl = computed(() =>
  resolveUploadUrl(currentAvatarUrl.value),
);

watch(
  () => authStore.user,
  (nextUser) => {
    if (!nextUser) return;
    bioDraft.value = nextUser.bio ?? "";
    visibilityDraft.value = nextUser.profile_visibility ?? "PUBLIC";
  },
);

onMounted(async () => {
  await authStore.fetchMe();
  if (authStore.user) {
    bioDraft.value = authStore.user.bio ?? "";
    visibilityDraft.value = authStore.user.profile_visibility ?? "PUBLIC";
  }
});

function clearAlerts(): void {
  authStore.clearError();
}

function notifyError(message: string): void {
  toastStore.error(message);
}

function extractAxiosError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const apiMsg = (
      err.response?.data as { error?: { message?: string } } | undefined
    )?.error?.message;
    if (apiMsg) return apiMsg;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

async function handleAvatarChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  clearAlerts();

  if (!ALLOWED_TYPES.has(file.type)) {
    notifyError("Avatar must be a JPEG, PNG, or WebP image.");
    input.value = "";
    return;
  }

  if (file.size > MAX_AVATAR_FILE_SIZE_BYTES) {
    notifyError("Avatar image must be 2 MB or smaller.");
    input.value = "";
    return;
  }

  uploadingAvatar.value = true;
  try {
    const formData = new FormData();
    formData.append("image", file);

    const uploadRes = await apiClient.post<{ data: { url: string } }>(
      "/api/upload/avatar",
      formData,
      { headers: { "Content-Type": "multipart/form-data" } },
    );

    const ok = await authStore.updateSettings({
      avatar_url: uploadRes.data.data.url,
    });
    if (ok) {
      toastStore.success("Profile avatar updated.");
    } else if (authStore.error) {
      notifyError(authStore.error);
    }
  } catch (err) {
    notifyError(extractAxiosError(err, "Failed to upload avatar."));
  } finally {
    uploadingAvatar.value = false;
    input.value = "";
  }
}

async function handleRemoveAvatar(): Promise<void> {
  clearAlerts();
  const ok = await authStore.updateSettings({ avatar_url: null });
  if (ok) {
    toastStore.info("Avatar removed.");
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}

async function handleSaveBio(): Promise<void> {
  clearAlerts();
  const trimmed = bioDraft.value.trim();
  if (trimmed.length > MAX_BIO_LENGTH) {
    notifyError(`Bio cannot exceed ${MAX_BIO_LENGTH} characters.`);
    return;
  }

  const ok = await authStore.updateSettings({ bio: trimmed });
  if (ok) {
    toastStore.success("Profile bio saved.");
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}

async function handleSelectTheme(mode: "dark" | "light"): Promise<void> {
  clearAlerts();
  const ok = await authStore.updateSettings({ theme: mode });
  if (ok) {
    toastStore.success(
      `Theme switched to ${mode === "light" ? "Light" : "Dark"} mode.`,
    );
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}

async function handleSelectColorTheme(accent: ColorTheme): Promise<void> {
  clearAlerts();
  const ok = await authStore.updateSettings({ color_theme: accent });
  if (ok) {
    toastStore.success(`Color accent updated to ${accent}.`);
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}

async function handleSelectBgTheme(bgTheme: BgTheme): Promise<void> {
  clearAlerts();
  const ok = await authStore.updateSettings({ bg_theme: bgTheme });
  if (ok) {
    const label =
      BG_THEME_OPTIONS.find((opt) => opt.value === bgTheme)?.label ?? bgTheme;
    toastStore.success(`Background tint updated to ${label}.`);
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}

async function handleSelectLayout(layout: ViewLayout): Promise<void> {
  clearAlerts();
  const ok = await authStore.updateSettings({ default_layout: layout });
  if (ok) {
    toastStore.success(
      `Default folder layout set to ${layout === "LIST" ? "List" : "Grid"}.`,
    );
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}

async function handleVisibilityChange(): Promise<void> {
  clearAlerts();
  const ok = await authStore.updateSettings({
    profile_visibility: visibilityDraft.value,
  });
  if (ok) {
    toastStore.success("Profile visibility updated.");
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}

async function handleBgFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  clearAlerts();

  if (!ALLOWED_TYPES.has(file.type)) {
    notifyError("Please select a JPEG, PNG, or WebP image file.");
    input.value = "";
    return;
  }

  if (file.size > MAX_BG_FILE_SIZE_BYTES) {
    notifyError("Background image file must be 5 MB or smaller.");
    input.value = "";
    return;
  }

  uploadingBg.value = true;
  try {
    const formData = new FormData();
    formData.append("image", file);

    const uploadResponse = await apiClient.post<{
      data: { url: string };
    }>("/api/upload/background", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });

    const saved = await authStore.updateSettings({
      custom_bg_url: uploadResponse.data.data.url,
    });

    if (saved) {
      toastStore.success("Custom background uploaded and saved to your profile.");
    } else if (authStore.error) {
      notifyError(authStore.error);
    }
  } catch (err) {
    notifyError(extractAxiosError(err, "Failed to upload background."));
  } finally {
    uploadingBg.value = false;
    input.value = "";
  }
}

async function handleRemoveBackground(): Promise<void> {
  clearAlerts();
  const ok = await authStore.updateSettings({ custom_bg_url: null });
  if (ok) {
    toastStore.info("Custom background removed.");
  } else if (authStore.error) {
    notifyError(authStore.error);
  }
}
</script>

<template>
  <section class="mx-auto max-w-3xl space-y-8">
    <header class="border-b border-[var(--border-color)] pb-5">
      <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
        Account &amp; Personalization
      </p>
      <h1 class="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
        Settings
      </h1>
      <p class="mt-1 text-sm text-slate-400">
        Manage your public profile, appearance, folder layout preferences, and privacy.
      </p>
    </header>

    <!-- 1. Profile Section -->
    <section
      class="space-y-6 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6"
      aria-labelledby="settings-profile-heading"
    >
      <div>
        <h2
          id="settings-profile-heading"
          class="text-lg font-semibold text-white"
        >
          Profile
        </h2>
        <p class="text-xs text-slate-400">
          Customize your avatar and short bio shown on your profile page.
        </p>
      </div>

      <!-- Avatar Upload -->
      <div class="flex flex-wrap items-center gap-5">
        <div
          class="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-700 bg-indigo-600/20 text-2xl font-bold uppercase text-indigo-300"
        >
          <img
            v-if="resolvedAvatarPreviewUrl"
            :src="resolvedAvatarPreviewUrl"
            alt="Your profile avatar"
            class="h-full w-full object-cover"
          />
          <span v-else>
            {{ (authStore.user?.username ?? "U").slice(0, 1) }}
          </span>
        </div>

        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2.5">
            <label
              class="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <input
                type="file"
                accept="image/png, image/jpeg, image/webp"
                :disabled="uploadingAvatar || authStore.loading"
                class="sr-only"
                @change="handleAvatarChange"
              />
              <span
                v-if="uploadingAvatar"
                class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
              <span>{{ uploadingAvatar ? "Uploading..." : "Upload Avatar" }}</span>
            </label>

            <button
              v-if="currentAvatarUrl"
              type="button"
              :disabled="uploadingAvatar || authStore.loading"
              class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
              @click="handleRemoveAvatar"
            >
              Remove Avatar
            </button>
          </div>
          <p class="text-xs text-slate-400">
            JPEG, PNG, or WebP &middot; Max 2 MB
          </p>
        </div>
      </div>

      <!-- Bio Form -->
      <form class="space-y-3" @submit.prevent="handleSaveBio">
        <div class="flex items-center justify-between">
          <label
            for="settings-bio"
            class="text-sm font-medium text-slate-200"
          >
            Bio
          </label>
          <span class="text-xs text-slate-400">
            {{ bioDraft.length }} / {{ MAX_BIO_LENGTH }}
          </span>
        </div>

        <textarea
          id="settings-bio"
          v-model="bioDraft"
          rows="3"
          :maxlength="MAX_BIO_LENGTH"
          placeholder="Tell other collectors about your favorite genres, books, films, or games..."
          class="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />

        <div class="flex justify-end">
          <button
            type="submit"
            :disabled="authStore.loading"
            class="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {{ authStore.loading ? "Saving..." : "Save Bio" }}
          </button>
        </div>
      </form>
    </section>

    <!-- 2. Appearance Section -->
    <section
      class="space-y-6 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6"
      aria-labelledby="settings-appearance-heading"
    >
      <div>
        <h2
          id="settings-appearance-heading"
          class="text-lg font-semibold text-white"
        >
          Appearance
        </h2>
        <p class="text-xs text-slate-400">
          Switch between Light/Dark mode, pick an accent palette, or upload a custom backdrop.
        </p>
      </div>

      <!-- Color Mode -->
      <div class="space-y-2.5">
        <p class="text-sm font-medium text-slate-200">Color Mode</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            :disabled="authStore.loading"
            :aria-pressed="selectedTheme === 'dark'"
            class="flex items-center justify-between rounded-xl border p-4 text-left transition"
            :class="
              selectedTheme === 'dark'
                ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40'
                : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
            "
            @click="handleSelectTheme('dark')"
          >
            <div>
              <p class="text-sm font-semibold text-white">Dark Mode</p>
              <p class="text-xs text-slate-400">Low-glare slate surfaces</p>
            </div>
            <span
              class="h-5 w-5 rounded-full border-2"
              :class="
                selectedTheme === 'dark'
                  ? 'border-indigo-400 bg-indigo-500'
                  : 'border-slate-600'
              "
            />
          </button>

          <button
            type="button"
            :disabled="authStore.loading"
            :aria-pressed="selectedTheme === 'light'"
            class="flex items-center justify-between rounded-xl border p-4 text-left transition"
            :class="
              selectedTheme === 'light'
                ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40'
                : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
            "
            @click="handleSelectTheme('light')"
          >
            <div>
              <p class="text-sm font-semibold text-white">Light Mode</p>
              <p class="text-xs text-slate-400">Crisp daylight surfaces</p>
            </div>
            <span
              class="h-5 w-5 rounded-full border-2"
              :class="
                selectedTheme === 'light'
                  ? 'border-indigo-400 bg-indigo-500'
                  : 'border-slate-600'
              "
            />
          </button>
        </div>
      </div>

      <!-- Color Accent Picker -->
      <div class="space-y-2.5">
        <p class="text-sm font-medium text-slate-200">Color Accent</p>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            v-for="accent in COLOR_ACCENT_OPTIONS"
            :key="accent.value"
            type="button"
            :disabled="authStore.loading"
            :aria-pressed="selectedColorTheme === accent.value"
            class="flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm font-medium transition"
            :class="
              selectedColorTheme === accent.value
                ? 'border-indigo-500 bg-indigo-500/15 text-white ring-1 ring-indigo-500/40'
                : 'border-[var(--border-subtle)] bg-[var(--app-bg)] text-slate-300 hover:border-slate-500'
            "
            @click="handleSelectColorTheme(accent.value)"
          >
            <span
              class="h-4 w-4 shrink-0 rounded-full ring-1 ring-white/20"
              :style="{ backgroundColor: accent.swatchHex }"
            />
            <span>{{ accent.label }}</span>
          </button>
        </div>
      </div>

      <!-- Background Tint Picker -->
      <div class="space-y-2.5">
        <div>
          <p class="text-sm font-medium text-slate-200">Background Tint</p>
          <p class="text-xs text-slate-400">
            Subtle, low-saturation canvas and card tones for both Dark and Light mode.
          </p>
        </div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <button
            v-for="bgOpt in BG_THEME_OPTIONS"
            :key="bgOpt.value"
            type="button"
            :disabled="authStore.loading"
            :aria-pressed="selectedBgTheme === bgOpt.value"
            class="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition sm:text-sm"
            :class="
              selectedBgTheme === bgOpt.value
                ? 'border-indigo-500 bg-indigo-500/15 text-white ring-1 ring-indigo-500/40'
                : 'border-[var(--border-subtle)] bg-[var(--app-bg)] text-slate-300 hover:border-slate-500'
            "
            @click="handleSelectBgTheme(bgOpt.value)"
          >
            <span
              class="h-4 w-4 shrink-0 rounded-full border border-white/20"
              :style="{
                backgroundColor:
                  selectedTheme === 'light'
                    ? bgOpt.lightSwatchHex
                    : bgOpt.darkSwatchHex,
              }"
            />
            <span class="truncate">{{ bgOpt.label }}</span>
          </button>
        </div>
      </div>

      <!-- Custom Background -->
      <div class="space-y-3 border-t border-slate-800 pt-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p class="text-sm font-medium text-slate-200">Custom Background</p>
            <p class="text-xs text-slate-400">
              JPEG, PNG, or WebP image (up to 5 MB) displayed behind your shelf.
            </p>
          </div>

          <button
            v-if="currentBgUrl"
            type="button"
            :disabled="authStore.loading || uploadingBg"
            class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
            @click="handleRemoveBackground"
          >
            Remove Background
          </button>
        </div>

        <div
          v-if="resolvedBgPreviewUrl"
          class="overflow-hidden rounded-xl border border-slate-700 bg-slate-950"
        >
          <img
            :src="resolvedBgPreviewUrl"
            alt="Current custom background preview"
            class="h-40 w-full object-cover"
          />
        </div>

        <label
          class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-700 bg-slate-950/60 px-6 py-6 text-center transition hover:border-indigo-500/70"
        >
          <input
            type="file"
            accept="image/png, image/jpeg, image/webp"
            :disabled="uploadingBg"
            class="sr-only"
            @change="handleBgFileChange"
          />
          <span
            v-if="uploadingBg"
            class="h-5 w-5 animate-spin rounded-full border-2 border-indigo-400/30 border-t-indigo-400"
          />
          <span class="text-sm font-semibold text-slate-200">
            {{
              uploadingBg
                ? "Uploading background..."
                : "Click to choose a background image"
            }}
          </span>
          <span class="text-xs text-slate-400">
            PNG, JPG, or WebP &middot; Max 5 MB
          </span>
        </label>
      </div>
    </section>

    <!-- 3. Preferences Section -->
    <section
      class="space-y-4 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6"
      aria-labelledby="settings-preferences-heading"
    >
      <div>
        <h2
          id="settings-preferences-heading"
          class="text-lg font-semibold text-white"
        >
          Preferences
        </h2>
        <p class="text-xs text-slate-400">
          Choose how items appear by default when opening a folder.
        </p>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          :disabled="authStore.loading"
          :aria-pressed="selectedLayout === 'GRID'"
          class="flex items-center justify-between rounded-xl border p-4 text-left transition"
          :class="
            selectedLayout === 'GRID'
              ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40'
              : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
          "
          @click="handleSelectLayout('GRID')"
        >
          <div>
            <p class="text-sm font-semibold text-white">Grid View</p>
            <p class="text-xs text-slate-400">Visual poster cards</p>
          </div>
          <span class="text-xs font-semibold text-indigo-300">GRID</span>
        </button>

        <button
          type="button"
          :disabled="authStore.loading"
          :aria-pressed="selectedLayout === 'LIST'"
          class="flex items-center justify-between rounded-xl border p-4 text-left transition"
          :class="
            selectedLayout === 'LIST'
              ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40'
              : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
          "
          @click="handleSelectLayout('LIST')"
        >
          <div>
            <p class="text-sm font-semibold text-white">List View</p>
            <p class="text-xs text-slate-400">Compact horizontal rows</p>
          </div>
          <span class="text-xs font-semibold text-indigo-300">LIST</span>
        </button>
      </div>
    </section>

    <!-- 4. Privacy Section -->
    <section
      class="space-y-4 rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6"
      aria-labelledby="settings-privacy-heading"
    >
      <div>
        <h2
          id="settings-privacy-heading"
          class="text-lg font-semibold text-white"
        >
          Privacy
        </h2>
        <p class="text-xs text-slate-400">
          Control who can inspect your user profile and activity feed entries.
        </p>
      </div>

      <div class="space-y-2">
        <label
          for="settings-visibility"
          class="block text-sm font-medium text-slate-200"
        >
          Profile Visibility
        </label>
        <select
          id="settings-visibility"
          v-model="visibilityDraft"
          :disabled="authStore.loading"
          class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          @change="handleVisibilityChange"
        >
          <option
            v-for="opt in VISIBILITY_OPTIONS"
            :key="opt.value"
            :value="opt.value"
          >
            {{ opt.label }} &mdash; {{ opt.description }}
          </option>
        </select>
      </div>
    </section>
  </section>
</template>
