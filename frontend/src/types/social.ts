import type { ProfileVisibility } from "./auth";
import type { TrackingStatusValue } from "./media";

export interface StatusDistributionEntry {
  status: TrackingStatusValue;
  count: number;
}

export interface RatingDistributionEntry {
  rating: number;
  count: number;
}

export interface UserProfileStats {
  total_reviews: number;
  average_rating_given: number | null;
  status_distribution: StatusDistributionEntry[];
  rating_distribution: RatingDistributionEntry[];
}

export interface UserProfile {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string;
  profile_visibility: ProfileVisibility;
  created_at: string;
  stats: UserProfileStats;
}

export interface FriendSummary {
  id: string;
  username: string;
}

export interface PendingFriendRequest {
  id: string;
  status: "PENDING";
  created_at: string;
  requester: FriendSummary;
}

export interface UserProfileDrilldownItemRef {
  id: string;
  title: string;
  cover_image_url: string | null;
  folder: {
    id: string;
    name: string;
    slug: string;
  };
}

export interface UserProfileDrilldownEntry {
  status?: TrackingStatusValue;
  rating?: number;
  review_text?: string | null;
  item: UserProfileDrilldownItemRef;
}
