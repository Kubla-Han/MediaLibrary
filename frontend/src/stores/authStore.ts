import axios from "axios";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import {
  AUTH_TOKEN_STORAGE_KEY,
  AUTH_USER_STORAGE_KEY,
  apiClient,
  setUnauthorizedHandler,
} from "../api/client";
import type {
  AuthResponseData,
  AuthUser,
  LoginPayload,
  RegisterPayload,
  UpdateSettingsPayload,
  UpdateThemePayload,
} from "../types/auth";

function loadStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(AUTH_USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthUser;
    return {
      ...parsed,
      theme: parsed.theme ?? "dark",
      custom_bg_url: parsed.custom_bg_url ?? null,
      avatar_url: parsed.avatar_url ?? null,
      bio: parsed.bio ?? "",
      profile_visibility: parsed.profile_visibility ?? "PUBLIC",
      color_theme: parsed.color_theme ?? "indigo",
      bg_theme: parsed.bg_theme ?? "slate",
      default_layout: parsed.default_layout ?? "GRID",
    };
  } catch {
    localStorage.removeItem(AUTH_USER_STORAGE_KEY);
    return null;
  }
}

function extractAuthError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | {
          error?: {
            message?: string;
            details?: Array<{ message?: string }>;
          };
        }
      | undefined;

    const firstDetail = data?.error?.details?.[0]?.message;
    if (firstDetail) return firstDetail;
    if (data?.error?.message) return data.error.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return "Authentication failed. Please try again.";
}

export const useAuthStore = defineStore("auth", () => {
  const token = ref<string | null>(
    localStorage.getItem(AUTH_TOKEN_STORAGE_KEY),
  );
  const user = ref<AuthUser | null>(loadStoredUser());
  const loading = ref(false);
  const error = ref<string | null>(null);

  const isAuthenticated = computed(() => Boolean(token.value && user.value));

  function persistUser(nextUser: AuthUser): void {
    user.value = nextUser;
    localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(nextUser));
  }

  function setSession(nextUser: AuthUser, nextToken: string): void {
    persistUser(nextUser);
    token.value = nextToken;
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, nextToken);
  }

  function clearSession(): void {
    user.value = null;
    token.value = null;
    localStorage.removeItem(AUTH_USER_STORAGE_KEY);
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  }

  setUnauthorizedHandler(() => {
    clearSession();
  });

  async function login(credentials: LoginPayload): Promise<boolean> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.post<{ data: AuthResponseData }>(
        "/api/auth/login",
        credentials,
      );
      setSession(response.data.data.user, response.data.data.token);
      return true;
    } catch (err) {
      error.value = extractAuthError(err);
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function register(credentials: RegisterPayload): Promise<boolean> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.post<{ data: AuthResponseData }>(
        "/api/auth/register",
        credentials,
      );
      setSession(response.data.data.user, response.data.data.token);
      return true;
    } catch (err) {
      error.value = extractAuthError(err);
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function fetchMe(): Promise<AuthUser | null> {
    if (!token.value) return null;

    try {
      const response = await apiClient.get<{ data: AuthUser }>("/api/users/me");
      persistUser(response.data.data);
      return response.data.data;
    } catch {
      return null;
    }
  }

  async function updateTheme(payload: UpdateThemePayload): Promise<boolean> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.put<{ data: AuthUser }>(
        "/api/users/me/theme",
        payload,
      );
      persistUser(response.data.data);
      return true;
    } catch (err) {
      error.value = extractAuthError(err);
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function updateSettings(
    payload: UpdateSettingsPayload,
  ): Promise<boolean> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.put<{ data: AuthUser }>(
        "/api/users/me/settings",
        payload,
      );
      persistUser(response.data.data);
      return true;
    } catch (err) {
      error.value = extractAuthError(err);
      return false;
    } finally {
      loading.value = false;
    }
  }

  function logout(): void {
    error.value = null;
    clearSession();
  }

  function clearError(): void {
    error.value = null;
  }

  return {
    user,
    token,
    loading,
    error,
    isAuthenticated,
    login,
    register,
    fetchMe,
    updateTheme,
    updateSettings,
    logout,
    clearError,
  };
});
