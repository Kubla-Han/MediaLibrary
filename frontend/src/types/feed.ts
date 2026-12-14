import type { TrackingStatusValue } from "./media";

export type ActivityActionType =
  | "REVIEWED_ITEM"
  | "CHANGED_STATUS"
  | "CREATED_TIERLIST";

export interface FeedUserRef {
  id: string;
  username: string;
  avatar_url?: string | null;
}

export interface FeedFolderRef {
  id: string;
  name: string;
  slug: string;
}

export interface FeedItemRef {
  id: string;
  title: string;
  cover_image_url: string | null;
  folder: FeedFolderRef;
}

export interface FeedTierListRef {
  id: string;
  title: string;
  folder_id: string;
  folder: FeedFolderRef;
}

export interface FeedReviewSummary {
  rating: number;
  text: string | null;
}

export interface FeedComment {
  id: string;
  text: string;
  created_at: string;
  user: FeedUserRef;
}

export interface FeedActivity {
  id: string;
  user_id: string;
  action_type: ActivityActionType;
  item_id: string | null;
  tier_list_id: string | null;
  created_at: string;
  user: FeedUserRef;
  item: FeedItemRef | null;
  tierList: FeedTierListRef | null;
  review: FeedReviewSummary | null;
  item_status: TrackingStatusValue | null;
  like_count: number;
  liked_by_me: boolean;
  comments: FeedComment[];
}
