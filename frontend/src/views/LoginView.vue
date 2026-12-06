<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/authStore";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const email = ref("");
const password = ref("");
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

  const normalizedEmail = email.value.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    validationError.value = "Please enter a valid email address.";
    return;
  }

  if (password.value.length === 0) {
    validationError.value = "Please enter your password.";
    return;
  }

  const ok = await authStore.login({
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
          Welcome Back
        </p>
        <h1 class="text-2xl font-bold tracking-tight text-white">
          Log in to Digital Bookshelf
        </h1>
        <p class="text-sm text-slate-400">
          Sign in to rate and review your favorite media.
        </p>
      </div>

      <form class="mt-6 space-y-5" novalidate @submit.prevent="handleSubmit">
        <div class="space-y-1.5">
          <label for="login-email" class="block text-sm font-medium text-slate-200">
            Email
          </label>
          <input
            id="login-email"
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
            for="login-password"
            class="block text-sm font-medium text-slate-200"
          >
            Password
          </label>
          <input
            id="login-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
            placeholder="Enter your password"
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
          <span>{{ authStore.loading ? "Signing in..." : "Log in" }}</span>
        </button>
      </form>

      <p class="mt-6 text-center text-sm text-slate-400">
        Don&apos;t have an account?
        <RouterLink
          :to="{ name: 'register', query: route.query }"
          class="font-semibold text-indigo-400 transition hover:text-indigo-300"
        >
          Sign up
        </RouterLink>
      </p>
    </div>
  </section>
</template>
