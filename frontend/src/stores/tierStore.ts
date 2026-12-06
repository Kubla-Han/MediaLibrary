import axios from "axios";
import { defineStore } from "pinia";
import { ref } from "vue";
import { apiClient } from "../api/client";
import type {
  CreateTierListPayload,
  TierEntryPayload,
  TierListDetail,
  TierListSummary,
} from "../types/tierlist";

function extractTierError(err: unknown): string {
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
  return "Failed to communicate with the tier list service.";
}

export const useTierStore = defineStore("tiers", () => {
  const categoryLists = ref<TierListSummary[]>([]);
  const currentList = ref<TierListDetail | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);

  async function fetchFolderLists(folderId: string): Promise<void> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.get<{ data: TierListSummary[] }>(
        `/api/tierlists/${folderId}`,
      );
      categoryLists.value = response.data.data;
    } catch (err) {
      error.value = extractTierError(err);
    } finally {
      loading.value = false;
    }
  }

  async function fetchTierListById(id: string): Promise<TierListDetail | null> {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.get<{ data: TierListDetail }>(
        `/api/tierlists/list/${id}`,
      );
      currentList.value = response.data.data;
      return response.data.data;
    } catch (err) {
      currentList.value = null;
      error.value = extractTierError(err);
      return null;
    } finally {
      loading.value = false;
    }
  }

  async function createTierList(
    payload: CreateTierListPayload,
  ): Promise<TierListSummary | null> {
    saving.value = true;
    error.value = null;

    try {
      const response = await apiClient.post<{ data: TierListSummary }>(
        "/api/tierlists",
        payload,
      );
      categoryLists.value = [response.data.data, ...categoryLists.value];
      return response.data.data;
    } catch (err) {
      error.value = extractTierError(err);
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function saveTierEntries(
    tierListId: string,
    entries: TierEntryPayload[],
  ): Promise<boolean> {
    saving.value = true;
    error.value = null;

    try {
      const response = await apiClient.put<{ data: TierListDetail }>(
        `/api/tierlists/list/${tierListId}/entries`,
        { entries },
      );
      currentList.value = response.data.data;
      return true;
    } catch (err) {
      error.value = extractTierError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  async function updateTierListTitle(
    tierListId: string,
    title: string,
  ): Promise<boolean> {
    saving.value = true;
    error.value = null;

    try {
      const response = await apiClient.put<{ data: TierListDetail }>(
        `/api/tierlists/list/${tierListId}`,
        { title },
      );
      currentList.value = response.data.data;
      categoryLists.value = categoryLists.value.map((list) =>
        list.id === tierListId
          ? { ...list, title: response.data.data.title }
          : list,
      );
      return true;
    } catch (err) {
      error.value = extractTierError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  async function deleteTierList(tierListId: string): Promise<boolean> {
    saving.value = true;
    error.value = null;

    try {
      await apiClient.delete(`/api/tierlists/list/${tierListId}`);
      categoryLists.value = categoryLists.value.filter(
        (list) => list.id !== tierListId,
      );
      if (currentList.value?.id === tierListId) {
        currentList.value = null;
      }
      return true;
    } catch (err) {
      error.value = extractTierError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  function clearError(): void {
    error.value = null;
  }

  return {
    categoryLists,
    currentList,
    loading,
    saving,
    error,
    fetchFolderLists,
    fetchTierListById,
    createTierList,
    saveTierEntries,
    updateTierListTitle,
    deleteTierList,
    clearError,
  };
});
