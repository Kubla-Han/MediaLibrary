<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/authStore";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const username = ref("");
const email = ref("");
const password = ref("");
const confirmPassword = ref("");
const validationError = ref<string | null>(null);

function resolveSafeRedirect(): string {
  const raw = route.query["redirect"];
  if (typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  return "/";
}

async function handleSubmit(): Promise<void> {
  validationError.value = null;
  authStore.clearError();

  const trimmedUsername = username.value.trim();
  if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
    validationError.value = "Username must be between 3 and 50 characters.";
    return;
  }

  if (!USERNAME_REGEX.test(trimmedUsername)) {
    validationError.value =
      "Username may only contain letters, numbers, and underscores.";
    return;
  }

  const normalizedEmail = email.value.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    validationError.value = "Please enter a valid email address.";
    return;
  }

  if (password.value.length < 8) {
    validationError.value = "Password must be at least 8 characters long.";
    return;
  }

  if (password.value !== confirmPassword.value) {
    validationError.value = "Passwords do not match.";
    return;
  }

  const ok = await authStore.register({
    username: trimmedUsername,
    email: normalizedEmail,
    password: password.value,
  });

  if (ok) {
    await router.push(resolveSafeRedirect());
  }
}

onMounted(() => {
  authStore.clearError();
});
</script>

<template>
  <section class="mx-auto flex max-w-md flex-col justify-center py-8 sm:py-12">
    <div
      class="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl shadow-black/25 sm:p-8"
    >
      <div class="space-y-1.5 text-center">
        <p class="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          Create Account
        </p>
        <h1 class="text-2xl font-bold tracking-tight text-white">
          Join Digital Bookshelf
        </h1>
        <p class="text-sm text-slate-400">
          Build your shelf and share reviews across every medium.
        </p>
      </div>

      <form class="mt-6 space-y-4" novalidate @submit.prevent="handleSubmit">
        <div class="space-y-1.5">
          <label
            for="register-username"
            class="block text-sm font-medium text-slate-200"
          >
            Username
          </label>
          <input
            id="register-username"
            v-model="username"
            type="text"
            autocomplete="username"
            required
            placeholder="demo_user"
            class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <p class="text-xs text-slate-500">
            3–50 characters: letters, numbers, and underscores only.
          </p>
        </div>

        <div class="space-y-1.5">
          <label
            for="register-email"
            class="block text-sm font-medium text-slate-200"
          >
            Email
          </label>
          <input
            id="register-email"
            v-model="email"
            type="email"
            autocomplete="email"
            required
            placeholder="you@example.com"
            class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div class="space-y-1.5">
          <label
            for="register-password"
            class="block text-sm font-medium text-slate-200"
          >
            Password
          </label>
          <input
            id="register-password"
            v-model="password"
            type="password"
            autocomplete="new-password"
            required
            placeholder="At least 8 characters"
            class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div class="space-y-1.5">
          <label
            for="register-confirm-password"
            class="block text-sm font-medium text-slate-200"
          >
            Confirm Password
          </label>
          <input
            id="register-confirm-password"
            v-model="confirmPassword"
            type="password"
            autocomplete="new-password"
            required
            placeholder="Repeat your password"
            class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div
          v-if="validationError"
          class="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200"
          role="alert"
        >
          {{ validationError }}
        </div>

        <div
          v-if="authStore.error"
          class="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200"
          role="alert"
        >
          {{ authStore.error }}
        </div>

        <button
          type="submit"
          :disabled="authStore.loading"
          class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span
            v-if="authStore.loading"
            class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
          />
          <span>{{ authStore.loading ? "Creating account..." : "Sign up" }}</span>
        </button>
      </form>

      <p class="mt-6 text-center text-sm text-slate-400">
        Already have an account?
        <RouterLink
          :to="{ name: 'login', query: route.query }"
          class="font-semibold text-indigo-400 transition hover:text-indigo-300"
        >
          Log in
        </RouterLink>
      </p>
    </div>
  </section>
</template>
