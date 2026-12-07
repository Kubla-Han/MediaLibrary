import axios from "axios";
import { defineStore } from "pinia";
import { ref } from "vue";
import { apiClient } from "../api/client";
import type { FeedActivity } from "../types/feed";

function extractFeedErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const apiMessage = (
      err.response?.data as { error?: { message?: string } } | undefined
    )?.error?.message;
    if (apiMessage) return apiMessage;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return "Failed to load activity feed.";
}

export const useFeedStore = defineStore("feed", () => {
  const activities = ref<FeedActivity[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function fetchFeed(): Promise<void> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.get<{ data: FeedActivity[] }>(
        "/api/feed",
      );
      activities.value = response.data.data;
    } catch (err) {
      error.value = extractFeedErrorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  function clearFeed(): void {
    activities.value = [];
    error.value = null;
  }

  return {
    activities,
    loading,
    error,
    fetchFeed,
    clearFeed,
  };
});
