import type { ProfileVisibility } from "./auth";

export interface UserProfileStats {
  total_reviews: number;
  average_rating_given: number | null;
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
