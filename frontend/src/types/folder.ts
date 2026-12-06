export interface FolderAuthor {
  id: string;
  username: string;
}

export interface FolderCounts {
  items: number;
  tierLists: number;
}

export interface FolderSummary {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  user: FolderAuthor;
  _count?: FolderCounts;
}

export interface CreateFolderPayload {
  name: string;
  is_public: boolean;
}
