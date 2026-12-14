export interface FolderAuthor {
  id: string;
  username: string;
}

export interface FolderCollaboratorUser {
  id: string;
  username: string;
  avatar_url: string | null;
}

export interface FolderCollaborator {
  id: string;
  folder_id: string;
  user_id: string;
  created_at: string;
  user: FolderCollaboratorUser;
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
  collaborators?: FolderCollaborator[];
  _count?: FolderCounts;
}

export interface CreateFolderPayload {
  name: string;
  is_public: boolean;
}
