import type { ItemFolderRef } from "./media";

export const TIER_RANKS = ["S", "A", "B", "C", "D"] as const;

export type TierRank = (typeof TIER_RANKS)[number];

export interface TierListItemRef {
  id: string;
  title: string;
  cover_image_url: string | null;
  folder_id: string;
  release_date?: string | null;
}

export interface TierEntry {
  id: string;
  tier_list_id: string;
  item_id: string;
  tier_rank: string;
  item: TierListItemRef;
}

export interface TierListAuthor {
  id: string;
  username: string;
}

export interface TierListSummary {
  id: string;
  user_id: string;
  folder_id: string;
  folder?: ItemFolderRef;
  title: string;
  created_at: string;
  updated_at: string;
  user: TierListAuthor;
  _count?: {
    entries: number;
  };
  entries?: TierEntry[];
}

export interface TierListDetail {
  id: string;
  user_id: string;
  folder_id: string;
  folder?: ItemFolderRef;
  title: string;
  created_at: string;
  updated_at: string;
  user: TierListAuthor;
  entries: TierEntry[];
}

export interface CreateTierListPayload {
  folder_id: string;
  title: string;
}

export interface TierEntryPayload {
  item_id: string;
  tier_rank: string;
}
