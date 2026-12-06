import axios from "axios";
import { defineStore } from "pinia";
import { ref } from "vue";
import { apiClient } from "../api/client";
import type {
  CreateItemPayload,
  MediaItem,
  MediaItemDetail,
  PaginatedItemsResponse,
  PaginationMeta,
  UpsertReviewPayload,
} from "../types/media";

interface FetchItemsParams {
  folder_id?: string;
  search?: string;
  page?: number;
  limit?: number;
}

function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const apiMessage = (
      err.response?.data as { error?: { message?: string } } | undefined
    )?.error?.message;
    if (apiMessage) return apiMessage;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred while communicating with the server.";
}

export const useItemStore = defineStore("items", () => {
  const items = ref<MediaItem[]>([]);
  const currentItem = ref<MediaItemDetail | null>(null);
  const meta = ref<PaginationMeta | null>(null);
  const loading = ref(false);
  const detailLoading = ref(false);
  const error = ref<string | null>(null);

  async function fetchItems(params: FetchItemsParams = {}): Promise<void> {
    loading.value = true;
    error.value = null;

    try {
      const trimmedSearch = params.search?.trim();
      const response = await apiClient.get<PaginatedItemsResponse>(
        "/api/items",
        {
          params: {
            ...(params.folder_id ? { folder_id: params.folder_id } : {}),
            ...(trimmedSearch ? { search: trimmedSearch } : {}),
            page: params.page ?? 1,
            limit: params.limit ?? 20,
          },
        },
      );
      items.value = response.data.data;
      meta.value = response.data.meta;
    } catch (err) {
      error.value = extractErrorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  async function fetchItemById(id: string): Promise<void> {
    detailLoading.value = true;
    error.value = null;

    try {
      const response = await apiClient.get<{ data: MediaItemDetail }>(
        `/api/items/${id}`,
      );
      currentItem.value = response.data.data;
    } catch (err) {
      currentItem.value = null;
      error.value = extractErrorMessage(err);
    } finally {
      detailLoading.value = false;
    }
  }

  async function createItem(
    payload: CreateItemPayload,
  ): Promise<MediaItem | null> {
    error.value = null;
    try {
      const response = await apiClient.post<{ data: MediaItem }>(
        "/api/items",
        payload,
      );
      items.value = [response.data.data, ...items.value];
      return response.data.data;
    } catch (err) {
      error.value = extractErrorMessage(err);
      return null;
    }
  }

  async function submitReview(payload: UpsertReviewPayload): Promise<boolean> {
    error.value = null;
    try {
      await apiClient.post("/api/reviews", payload);
      if (currentItem.value?.id === payload.item_id) {
        await fetchItemById(payload.item_id);
      }
      return true;
    } catch (err) {
      error.value = extractErrorMessage(err);
      return false;
    }
  }

  function clearError(): void {
    error.value = null;
  }

  return {
    items,
    currentItem,
    meta,
    loading,
    detailLoading,
    error,
    fetchItems,
    fetchItemById,
    createItem,
    submitReview,
    clearError,
  };
});
