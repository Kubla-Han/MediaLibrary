import type { MetadataType } from "../schemas/metadata.schema";
import { AppError } from "../utils/appError";

export interface NormalizedMetadataItem {
  external_id: string;
  title: string;
  description: string | null;
  release_date: string | null;
  cover_image_url: string | null;
}

export type FetchLike = typeof fetch;

const EXTERNAL_TIMEOUT_MS = 8000;
const TMDB_IMAGE_BASE_URL = "https://image.tmdb.org/t/p/w500";

interface GoogleBooksResponse {
  items?: Array<{
    id?: string;
    volumeInfo?: {
      title?: string;
      description?: string;
      publishedDate?: string;
      imageLinks?: {
        thumbnail?: string;
        smallThumbnail?: string;
      };
    };
  }>;
}

interface TmdbSearchResponse {
  results?: Array<{
    id?: number;
    media_type?: string;
    title?: string;
    name?: string;
    overview?: string;
    release_date?: string;
    first_air_date?: string;
    poster_path?: string | null;
  }>;
}

interface RawgSearchResponse {
  results?: Array<{
    id?: number;
    name?: string;
    released?: string | null;
    background_image?: string | null;
    description_raw?: string | null;
  }>;
}

function normalizeReleaseDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    return `${trimmed}-01`;
  }
  if (/^\d{4}$/.test(trimmed)) {
    return `${trimmed}-01-01`;
  }

  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return null;
  }

  return new Date(parsed).toISOString().slice(0, 10);
}

function normalizeCoverUrl(
  raw?: string | null,
  upgradeToHttps = false,
): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;

  if (upgradeToHttps && candidate.startsWith("http://")) {
    candidate = `https://${candidate.slice("http://".length)}`;
  }

  if (!candidate.startsWith("http://") && !candidate.startsWith("https://")) {
    return null;
  }

  if (candidate.length > 2048) {
    return null;
  }

  return candidate;
}

async function fetchJson<T>(
  url: string,
  providerName: string,
  fetchFn: FetchLike,
): Promise<T> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Network error";
    throw new AppError(
      502,
      `Failed to contact ${providerName}: ${detail}`,
      "EXTERNAL_METADATA_ERROR",
    );
  }

  if (!response.ok) {
    throw new AppError(
      502,
      `${providerName} returned status ${response.status}.`,
      "EXTERNAL_METADATA_ERROR",
    );
  }

  return (await response.json()) as T;
}

async function searchBooks(
  query: string,
  fetchFn: FetchLike,
): Promise<NormalizedMetadataItem[]> {
  const apiKey = process.env["GOOGLE_BOOKS_API_KEY"]?.trim();
  const baseUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=12`;
  const url = apiKey ? `${baseUrl}&key=${encodeURIComponent(apiKey)}` : baseUrl;
  const payload = await fetchJson<GoogleBooksResponse>(
    url,
    "Google Books API",
    fetchFn,
  );

  const items = payload.items ?? [];
  const normalized: NormalizedMetadataItem[] = [];

  for (const item of items) {
    const title = item.volumeInfo?.title?.trim();
    if (!item.id || !title) continue;

    normalized.push({
      external_id: String(item.id),
      title: title.slice(0, 255),
      description: item.volumeInfo?.description?.trim() || null,
      release_date: normalizeReleaseDate(item.volumeInfo?.publishedDate),
      cover_image_url: normalizeCoverUrl(
        item.volumeInfo?.imageLinks?.thumbnail ??
          item.volumeInfo?.imageLinks?.smallThumbnail,
        true,
      ),
    });
  }

  return normalized;
}

async function searchMoviesAndTv(
  query: string,
  fetchFn: FetchLike,
): Promise<NormalizedMetadataItem[]> {
  const apiKey = process.env["TMDB_API_KEY"]?.trim();
  if (!apiKey) {
    throw new AppError(
      503,
      "TMDB_API_KEY is not configured. Please add TMDB_API_KEY to backend/.env to enable Movie/TV search.",
      "METADATA_API_KEY_MISSING",
    );
  }

  const url = `https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(query)}&api_key=${encodeURIComponent(apiKey)}&include_adult=false`;
  const payload = await fetchJson<TmdbSearchResponse>(url, "TMDB API", fetchFn);

  const results = payload.results ?? [];
  const normalized: NormalizedMetadataItem[] = [];

  for (const item of results) {
    if (item.media_type === "person") continue;
    const title = (item.title ?? item.name ?? "").trim();
    if (item.id === undefined || !title) continue;

    normalized.push({
      external_id: String(item.id),
      title: title.slice(0, 255),
      description: item.overview?.trim() || null,
      release_date: normalizeReleaseDate(
        item.release_date ?? item.first_air_date,
      ),
      cover_image_url: item.poster_path
        ? normalizeCoverUrl(`${TMDB_IMAGE_BASE_URL}${item.poster_path}`)
        : null,
    });
  }

  return normalized;
}

async function searchGames(
  query: string,
  fetchFn: FetchLike,
): Promise<NormalizedMetadataItem[]> {
  const apiKey = process.env["RAWG_API_KEY"]?.trim();
  if (!apiKey) {
    throw new AppError(
      503,
      "RAWG_API_KEY is not configured. Please add RAWG_API_KEY to backend/.env to enable Game search.",
      "METADATA_API_KEY_MISSING",
    );
  }

  const url = `https://api.rawg.io/api/games?search=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}&page_size=12`;
  const payload = await fetchJson<RawgSearchResponse>(url, "RAWG API", fetchFn);

  const results = payload.results ?? [];
  const normalized: NormalizedMetadataItem[] = [];

  for (const game of results) {
    const title = game.name?.trim();
    if (game.id === undefined || !title) continue;

    normalized.push({
      external_id: String(game.id),
      title: title.slice(0, 255),
      description: game.description_raw?.trim() || null,
      release_date: normalizeReleaseDate(game.released),
      cover_image_url: normalizeCoverUrl(game.background_image),
    });
  }

  return normalized;
}

export async function searchMetadata(
  type: MetadataType,
  query: string,
  fetchFn: FetchLike = fetch,
): Promise<NormalizedMetadataItem[]> {
  switch (type) {
    case "book":
      return searchBooks(query, fetchFn);
    case "movie":
      return searchMoviesAndTv(query, fetchFn);
    case "game":
      return searchGames(query, fetchFn);
  }
}
