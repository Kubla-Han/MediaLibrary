import axios from "axios";
import { defineStore } from "pinia";
import { ref } from "vue";
import { apiClient } from "../api/client";
import type { FolderCollaborator, FolderSummary } from "../types/folder";

function extractFolderError(err: unknown): string {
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
  return "Failed to communicate with the folders service.";
}

export const useFolderStore = defineStore("folders", () => {
  const folders = ref<FolderSummary[]>([]);
  const loading = ref(false);
  const creating = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);
  const loaded = ref(false);

  let inFlightFetch: Promise<void> | null = null;

  async function fetchFolders(force = true): Promise<void> {
    if (!force && loaded.value) return;
    if (inFlightFetch) return inFlightFetch;

    loading.value = true;
    error.value = null;

    inFlightFetch = (async () => {
      try {
        const response = await apiClient.get<{ data: FolderSummary[] }>(
          "/api/folders",
        );
        folders.value = response.data.data;
        loaded.value = true;
      } catch (err) {
        error.value = extractFolderError(err);
      } finally {
        loading.value = false;
        inFlightFetch = null;
      }
    })();

    return inFlightFetch;
  }

  async function createFolder(
    name: string,
    is_public = true,
  ): Promise<FolderSummary | null> {
    creating.value = true;
    error.value = null;

    try {
      const response = await apiClient.post<{ data: FolderSummary }>(
        "/api/folders",
        { name, is_public },
      );
      folders.value = [response.data.data, ...folders.value];
      loaded.value = true;
      return response.data.data;
    } catch (err) {
      error.value = extractFolderError(err);
      return null;
    } finally {
      creating.value = false;
    }
  }

  async function updateFolder(
    id: string,
    name: string,
  ): Promise<FolderSummary | null> {
    saving.value = true;
    error.value = null;

    try {
      const response = await apiClient.put<{ data: FolderSummary }>(
        `/api/folders/${id}`,
        { name },
      );
      const updated = response.data.data;
      folders.value = folders.value.map((folder) =>
        folder.id === id ? updated : folder,
      );
      return updated;
    } catch (err) {
      error.value = extractFolderError(err);
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function deleteFolder(id: string): Promise<boolean> {
    saving.value = true;
    error.value = null;

    try {
      await apiClient.delete(`/api/folders/${id}`);
      folders.value = folders.value.filter((folder) => folder.id !== id);
      return true;
    } catch (err) {
      error.value = extractFolderError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  async function addCollaborator(
    folderId: string,
    username: string,
  ): Promise<FolderCollaborator | null> {
    saving.value = true;
    error.value = null;

    try {
      const response = await apiClient.post<{ data: FolderCollaborator }>(
        `/api/folders/${folderId}/collaborators`,
        { username },
      );
      const added = response.data.data;
      folders.value = folders.value.map((folder) =>
        folder.id === folderId
          ? {
              ...folder,
              collaborators: [...(folder.collaborators ?? []), added],
            }
          : folder,
      );
      return added;
    } catch (err) {
      error.value = extractFolderError(err);
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function removeCollaborator(
    folderId: string,
    userId: string,
  ): Promise<boolean> {
    saving.value = true;
    error.value = null;

    try {
      await apiClient.delete(`/api/folders/${folderId}/collaborators/${userId}`);
      folders.value = folders.value.map((folder) =>
        folder.id === folderId
          ? {
              ...folder,
              collaborators: (folder.collaborators ?? []).filter(
                (collab) => collab.user_id !== userId,
              ),
            }
          : folder,
      );
      return true;
    } catch (err) {
      error.value = extractFolderError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  async function reorderFolderItems(
    folderId: string,
    itemIds: string[],
  ): Promise<boolean> {
    saving.value = true;
    error.value = null;

    try {
      await apiClient.put(`/api/folders/${folderId}/reorder`, {
        item_ids: itemIds,
      });
      return true;
    } catch (err) {
      error.value = extractFolderError(err);
      return false;
    } finally {
      saving.value = false;
    }
  }

  function findFolderBySlug(slug: string): FolderSummary | undefined {
    const normalized = slug.trim().toLowerCase();
    return folders.value.find((folder) => folder.slug === normalized);
  }

  function clearError(): void {
    error.value = null;
  }

  return {
    folders,
    loading,
    creating,
    saving,
    error,
    loaded,
    fetchFolders,
    createFolder,
    updateFolder,
    deleteFolder,
    addCollaborator,
    removeCollaborator,
    reorderFolderItems,
    findFolderBySlug,
    clearError,
  };
});
