import axios from "axios";
import { defineStore } from "pinia";
import { ref } from "vue";
import { apiClient } from "../api/client";
import type {
  CreateItemPayload,
  ItemStatusRecord,
  MediaItem,
  MediaItemDetail,
  PaginatedItemsResponse,
  PaginationMeta,
  TrackingStatusValue,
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
  const statusUpdating = ref(false);
  const statusError = ref<string | null>(null);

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

  function clearStatusError(): void {
    statusError.value = null;
  }

  async function updateItemStatus(
    itemId: string,
    status: TrackingStatusValue,
  ): Promise<ItemStatusRecord | null> {
    statusUpdating.value = true;
    statusError.value = null;

    try {
      const response = await apiClient.put<{ data: ItemStatusRecord }>(
        `/api/items/${itemId}/status`,
        { status },
      );
      const updatedStatus = response.data.data;
      if (currentItem.value?.id === itemId) {
        currentItem.value = {
          ...currentItem.value,
          user_status: updatedStatus,
        };
      }
      return updatedStatus;
    } catch (err) {
      statusError.value = extractErrorMessage(err);
      return null;
    } finally {
      statusUpdating.value = false;
    }
  }

  async function deleteItemStatus(itemId: string): Promise<boolean> {
    statusUpdating.value = true;
    statusError.value = null;

    try {
      await apiClient.delete(`/api/items/${itemId}/status`);
      if (currentItem.value?.id === itemId) {
        currentItem.value = {
          ...currentItem.value,
          user_status: null,
        };
      }
      return true;
    } catch (err) {
      statusError.value = extractErrorMessage(err);
      return false;
    } finally {
      statusUpdating.value = false;
    }
  }

  return {
    items,
    currentItem,
    meta,
    loading,
    detailLoading,
    error,
    statusUpdating,
    statusError,
    fetchItems,
    fetchItemById,
    createItem,
    submitReview,
    updateItemStatus,
    deleteItemStatus,
    clearError,
    clearStatusError,
  };
});
