export interface ItemFolderRef {
  id: string;
  name: string;
  slug: string;
  is_public?: boolean;
}

export interface ReviewAuthor {
  id: string;
  username: string;
}

export interface ReviewItem {
  id: string;
  rating: number;
  text: string | null;
  user_id: string;
  item_id: string;
  created_at: string;
  updated_at: string;
  user?: ReviewAuthor;
}

export interface MediaItem {
  id: string;
  title: string;
  description: string | null;
  release_date: string | null;
  cover_image_url: string | null;
  position?: number;
  folder_id: string;
  folder?: ItemFolderRef;
  created_at: string;
  updated_at: string;
  average_rating?: number | null;
  review_count?: number;
  user_status?: ItemStatusRecord | null;
}

export type TrackingStatusValue =
  | "PLAN_TO_WATCH"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "DROPPED";

export interface ItemStatusRecord {
  id: string;
  user_id: string;
  item_id: string;
  status: TrackingStatusValue;
  created_at: string;
  updated_at: string;
}

export interface MediaItemDetail extends MediaItem {
  average_rating: number | null;
  review_count: number;
  reviews: ReviewItem[];
  user_status?: ItemStatusRecord | null;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedItemsResponse {
  data: MediaItem[];
  meta: PaginationMeta;
}

export interface CreateItemPayload {
  title: string;
  description?: string | null;
  release_date?: string | null;
  cover_image_url?: string | null;
  folder_id: string;
}

export interface UpsertReviewPayload {
  item_id: string;
  rating: number;
  text?: string | null;
}

export type MetadataSearchType = "movie" | "book" | "game";

export interface MetadataSearchResult {
  external_id: string;
  title: string;
  description: string | null;
  release_date: string | null;
  cover_image_url: string | null;
}
