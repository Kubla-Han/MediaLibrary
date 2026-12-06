import axios from "axios";
import router from "../router";

export const AUTH_TOKEN_STORAGE_KEY = "auth_token";
export const AUTH_USER_STORAGE_KEY = "auth_user";

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers a callback (e.g., from authStore) to clear reactive auth state on 401.
 */
export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const requestUrl = error.config?.url ?? "";
      const isAuthEndpoint =
        requestUrl.includes("/api/auth/login") ||
        requestUrl.includes("/api/auth/register");

      if (!isAuthEndpoint) {
        localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        localStorage.removeItem(AUTH_USER_STORAGE_KEY);

        if (unauthorizedHandler) {
          unauthorizedHandler();
        }

        const currentRoute = router.currentRoute.value;
        if (currentRoute.name !== "login") {
          await router.push({
            name: "login",
            query: { redirect: currentRoute.fullPath },
          });
        }
      }
    }

    return Promise.reject(error);
  },
);
