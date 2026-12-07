export type ProfileVisibility = "PUBLIC" | "FRIENDS_ONLY" | "PRIVATE";
export type ViewLayout = "GRID" | "LIST";
export type ColorTheme = "indigo" | "emerald" | "amber" | "rose";
export type BgTheme = "slate" | "mocha" | "sage" | "lavender" | "dusty-blue";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  theme: string;
  custom_bg_url: string | null;
  avatar_url: string | null;
  bio: string;
  profile_visibility: ProfileVisibility;
  color_theme: string;
  bg_theme: string;
  default_layout: ViewLayout;
  created_at: string;
  updated_at: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

export interface UpdateThemePayload {
  theme: string;
  custom_bg_url?: string | null;
}

export interface UpdateSettingsPayload {
  theme?: "dark" | "light";
  custom_bg_url?: string | null;
  avatar_url?: string | null;
  bio?: string;
  profile_visibility?: ProfileVisibility;
  color_theme?: ColorTheme;
  bg_theme?: BgTheme;
  default_layout?: ViewLayout;
}

export interface AuthResponseData {
  user: AuthUser;
  token: string;
}
