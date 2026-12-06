<script setup lang="ts">
import axios from "axios";
import { computed, onMounted, ref, watch } from "vue";
import { apiClient } from "../api/client";
import { useAuthStore } from "../stores/authStore";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const authStore = useAuthStore();

const selectedTheme = ref<string>(authStore.user?.theme ?? "dark");
const uploading = ref(false);
const uploadError = ref<string | null>(null);
const statusMessage = ref<string | null>(null);

const currentBgUrl = computed(() => authStore.user?.custom_bg_url ?? null);

const resolvedPreviewUrl = computed(() => {
  const raw = currentBgUrl.value;
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw;
  }
  const baseUrl = (
    apiClient.defaults.baseURL ?? "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
});

watch(
  () => authStore.user?.theme,
  (nextTheme) => {
    if (nextTheme) {
      selectedTheme.value = nextTheme;
    }
  },
);

onMounted(async () => {
  await authStore.fetchMe();
  if (authStore.user?.theme) {
    selectedTheme.value = authStore.user.theme;
  }
});

async function handleSelectTheme(mode: "dark" | "light"): Promise<void> {
  selectedTheme.value = mode;
  statusMessage.value = null;
  uploadError.value = null;

  const ok = await authStore.updateTheme({
    theme: mode,
    custom_bg_url: currentBgUrl.value,
  });

  if (ok) {
    statusMessage.value = `Theme switched to ${mode === "light" ? "Light" : "Dark"} mode.`;
  }
}

async function handleFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  uploadError.value = null;
  statusMessage.value = null;
  authStore.clearError();

  if (!ALLOWED_TYPES.has(file.type)) {
    uploadError.value = "Please select a JPEG, PNG, or WebP image file.";
    input.value = "";
    return;
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    uploadError.value = "Image file must be 5 MB or smaller.";
    input.value = "";
    return;
  }

  uploading.value = true;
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

    const uploadedUrl = uploadResponse.data.data.url;
    const saved = await authStore.updateTheme({
      theme: selectedTheme.value,
      custom_bg_url: uploadedUrl,
    });

    if (saved) {
      statusMessage.value =
        "Custom background uploaded and saved to your profile.";
    }
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const apiMsg = (
        err.response?.data as { error?: { message?: string } } | undefined
      )?.error?.message;
      uploadError.value = apiMsg ?? err.message ?? "Failed to upload image.";
    } else if (err instanceof Error) {
      uploadError.value = err.message;
    } else {
      uploadError.value = "Failed to upload image.";
    }
  } finally {
    uploading.value = false;
    input.value = "";
  }
}

async function handleRemoveBackground(): Promise<void> {
  statusMessage.value = null;
  uploadError.value = null;

  const ok = await authStore.updateTheme({
    theme: selectedTheme.value,
    custom_bg_url: null,
  });

  if (ok) {
    statusMessage.value = "Custom background removed.";
  }
}
</script>

<template>
  <section class="mx-auto max-w-3xl space-y-8">
    <header class="border-b border-slate-800 pb-5">
      <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
        Appearance &amp; Preferences
      </p>
      <h1 class="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
        Theme Settings
      </h1>
      <p class="mt-1 text-sm text-slate-400">
        Customize your Digital Bookshelf between Dark and Light mode or upload a
        personal background image.
      </p>
    </header>

    <div
      v-if="statusMessage"
      class="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200"
      role="status"
    >
      {{ statusMessage }}
    </div>

    <div
      v-if="uploadError || authStore.error"
      class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
      role="alert"
    >
      {{ uploadError ?? authStore.error }}
    </div>

    <!-- Color Theme Picker -->
    <div
      class="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6"
    >
      <div>
        <h2 class="text-lg font-semibold text-white">Color Mode</h2>
        <p class="text-xs text-slate-400">
          Choose how cards, navigation, and typography appear across the app.
        </p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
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

    <!-- Custom Background Upload -->
    <div
      class="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-6"
    >
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 class="text-lg font-semibold text-white">Custom Background</h2>
          <p class="text-xs text-slate-400">
            Upload a JPEG, PNG, or WebP image (up to 5 MB) to display behind
            your bookshelf.
          </p>
        </div>

        <button
          v-if="currentBgUrl"
          type="button"
          :disabled="authStore.loading || uploading"
          class="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
          @click="handleRemoveBackground"
        >
          Remove Background
        </button>
      </div>

      <div
        v-if="resolvedPreviewUrl"
        class="overflow-hidden rounded-xl border border-slate-700 bg-slate-950"
      >
        <img
          :src="resolvedPreviewUrl"
          alt="Current custom background preview"
          class="h-44 w-full object-cover"
        />
      </div>

      <label
        class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-700 bg-slate-950/60 px-6 py-8 text-center transition hover:border-indigo-500/70"
      >
        <input
          type="file"
          accept="image/png, image/jpeg, image/webp"
          :disabled="uploading"
          class="sr-only"
          @change="handleFileChange"
        />

        <span
          v-if="uploading"
          class="h-6 w-6 animate-spin rounded-full border-2 border-indigo-400/30 border-t-indigo-400"
        />
        <span class="text-sm font-semibold text-slate-200">
          {{
            uploading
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
</template>
