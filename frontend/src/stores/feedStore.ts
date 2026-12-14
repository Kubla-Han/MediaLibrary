import axios from "axios";
import { defineStore } from "pinia";
import { ref } from "vue";
import { apiClient } from "../api/client";
import { useToastStore } from "./toastStore";
import type { FeedActivity, FeedComment } from "../types/feed";

function extractFeedErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const apiError = (
      err.response?.data as
        | { error?: { message?: string; details?: Array<{ message?: string }> } }
        | undefined
    )?.error;
    const firstDetail = apiError?.details?.[0]?.message;
    if (firstDetail) return firstDetail;
    if (apiError?.message) return apiError.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return "Failed to load activity feed.";
}

export const useFeedStore = defineStore("feed", () => {
  const activities = ref<FeedActivity[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const togglingLikeIds = ref<Set<string>>(new Set());
  const submittingCommentIds = ref<Set<string>>(new Set());
  const deletingCommentIds = ref<Set<string>>(new Set());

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

  async function toggleLike(activityId: string): Promise<boolean> {
    if (togglingLikeIds.value.has(activityId)) return false;

    const target = activities.value.find((a) => a.id === activityId);
    if (!target) return false;

    const toastStore = useToastStore();
    const prevLiked = target.liked_by_me;
    const prevCount = target.like_count;

    // Optimistic update
    target.liked_by_me = !prevLiked;
    target.like_count = Math.max(0, prevCount + (prevLiked ? -1 : 1));

    const nextBusy = new Set(togglingLikeIds.value);
    nextBusy.add(activityId);
    togglingLikeIds.value = nextBusy;

    try {
      const response = await apiClient.post<{
        data: { activity_id: string; liked: boolean; like_count: number };
      }>(`/api/feed/${activityId}/like`);

      const current = activities.value.find((a) => a.id === activityId);
      if (current) {
        current.liked_by_me = response.data.data.liked;
        current.like_count = response.data.data.like_count;
      }
      return true;
    } catch (err) {
      const current = activities.value.find((a) => a.id === activityId);
      if (current) {
        current.liked_by_me = prevLiked;
        current.like_count = prevCount;
      }
      toastStore.error(extractFeedErrorMessage(err));
      return false;
    } finally {
      const cleaned = new Set(togglingLikeIds.value);
      cleaned.delete(activityId);
      togglingLikeIds.value = cleaned;
    }
  }

  async function addComment(
    activityId: string,
    text: string,
  ): Promise<FeedComment | null> {
    if (submittingCommentIds.value.has(activityId)) return null;

    const toastStore = useToastStore();
    const nextBusy = new Set(submittingCommentIds.value);
    nextBusy.add(activityId);
    submittingCommentIds.value = nextBusy;

    try {
      const response = await apiClient.post<{ data: FeedComment }>(
        `/api/feed/${activityId}/comments`,
        { text },
      );
      const created = response.data.data;

      const target = activities.value.find((a) => a.id === activityId);
      if (target) {
        target.comments = [...target.comments, created];
      }

      return created;
    } catch (err) {
      toastStore.error(extractFeedErrorMessage(err));
      return null;
    } finally {
      const cleaned = new Set(submittingCommentIds.value);
      cleaned.delete(activityId);
      submittingCommentIds.value = cleaned;
    }
  }

  async function deleteComment(
    activityId: string,
    commentId: string,
  ): Promise<boolean> {
    if (deletingCommentIds.value.has(commentId)) return false;

    const toastStore = useToastStore();
    const nextBusy = new Set(deletingCommentIds.value);
    nextBusy.add(commentId);
    deletingCommentIds.value = nextBusy;

    try {
      await apiClient.delete(`/api/feed/comments/${commentId}`);

      const target = activities.value.find((a) => a.id === activityId);
      if (target) {
        target.comments = target.comments.filter((c) => c.id !== commentId);
      }
      toastStore.info("Comment deleted.");
      return true;
    } catch (err) {
      toastStore.error(extractFeedErrorMessage(err));
      return false;
    } finally {
      const cleaned = new Set(deletingCommentIds.value);
      cleaned.delete(commentId);
      deletingCommentIds.value = cleaned;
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
    togglingLikeIds,
    submittingCommentIds,
    deletingCommentIds,
    fetchFeed,
    toggleLike,
    addComment,
    deleteComment,
    clearFeed,
  };
});
