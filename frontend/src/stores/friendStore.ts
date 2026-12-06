import axios from "axios";
import { defineStore } from "pinia";
import { ref } from "vue";
import { apiClient } from "../api/client";
import type { FriendSummary, PendingFriendRequest } from "../types/social";

export interface FriendRequestActionResult {
  ok: boolean;
  code?: string;
  message?: string;
}

function extractApiError(err: unknown): { code?: string; message: string } {
  if (axios.isAxiosError(err)) {
    const apiError = (
      err.response?.data as
        | { error?: { code?: string; message?: string } }
        | undefined
    )?.error;
    if (apiError?.message) {
      return { code: apiError.code, message: apiError.message };
    }
    if (err.message) {
      return { message: err.message };
    }
  }
  if (err instanceof Error) {
    return { message: err.message };
  }
  return { message: "Unable to complete friendship request." };
}

export const useFriendStore = defineStore("friends", () => {
  const friends = ref<FriendSummary[]>([]);
  const pendingRequests = ref<PendingFriendRequest[]>([]);
  const loading = ref(false);
  const actionLoading = ref(false);
  const error = ref<string | null>(null);

  async function fetchFriends(): Promise<void> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.get<{ data: FriendSummary[] }>(
        "/api/friends",
      );
      friends.value = response.data.data;
    } catch (err) {
      error.value = extractApiError(err).message;
    } finally {
      loading.value = false;
    }
  }

  async function fetchPendingRequests(): Promise<void> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.get<{ data: PendingFriendRequest[] }>(
        "/api/friends/requests",
      );
      pendingRequests.value = response.data.data;
    } catch (err) {
      error.value = extractApiError(err).message;
    } finally {
      loading.value = false;
    }
  }

  async function sendFriendRequest(
    addresseeId: string,
  ): Promise<FriendRequestActionResult> {
    actionLoading.value = true;
    error.value = null;

    try {
      await apiClient.post("/api/friends/request", {
        addressee_id: addresseeId,
      });
      return { ok: true };
    } catch (err) {
      const parsed = extractApiError(err);
      error.value = parsed.message;
      return {
        ok: false,
        code: parsed.code,
        message: parsed.message,
      };
    } finally {
      actionLoading.value = false;
    }
  }

  async function acceptFriendRequest(friendshipId: string): Promise<boolean> {
    actionLoading.value = true;
    error.value = null;

    try {
      await apiClient.put(`/api/friends/accept/${friendshipId}`);
      await Promise.all([fetchFriends(), fetchPendingRequests()]);
      return true;
    } catch (err) {
      error.value = extractApiError(err).message;
      return false;
    } finally {
      actionLoading.value = false;
    }
  }

  function clearFriendState(): void {
    friends.value = [];
    pendingRequests.value = [];
    error.value = null;
  }

  return {
    friends,
    pendingRequests,
    loading,
    actionLoading,
    error,
    fetchFriends,
    fetchPendingRequests,
    sendFriendRequest,
    acceptFriendRequest,
    clearFriendState,
  };
});
