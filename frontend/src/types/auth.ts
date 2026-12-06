export interface AuthUser {
  id: string;
  username: string;
  email: string;
  theme: string;
  custom_bg_url: string | null;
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

export interface AuthResponseData {
  user: AuthUser;
  token: string;
}
