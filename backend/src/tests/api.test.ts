import assert from "node:assert/strict";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import multer from "multer";
import { ActivityActionType, Prisma } from "../generated/prisma/client";
import { requireAuth } from "../middlewares/auth.middleware";
import { errorMiddleware } from "../middlewares/error.middleware";
import { validate } from "../middlewares/validate";
import { loginBodySchema, registerBodySchema } from "../schemas/auth.schema";
import {
  activityIdParamSchema,
  commentIdParamSchema,
  createActivityCommentBodySchema,
} from "../schemas/feed.schema";
import {
  addCollaboratorBodySchema,
  createFolderBodySchema,
  folderCollaboratorParamsSchema,
  folderIdParamSchema,
  folderSlugParamSchema,
  reorderFolderItemsBodySchema,
  slugifyFolderName,
  updateFolderBodySchema,
} from "../schemas/folder.schema";
import {
  acceptFriendRequestParamSchema,
  sendFriendRequestBodySchema,
} from "../schemas/friend.schema";
import {
  createItemBodySchema,
  getItemsQuerySchema,
  itemIdParamSchema,
} from "../schemas/item.schema";
import { searchMetadataQuerySchema } from "../schemas/metadata.schema";
import { upsertReviewBodySchema } from "../schemas/review.schema";
import { globalSearchQuerySchema } from "../schemas/search.schema";
import { upsertItemStatusBodySchema } from "../schemas/status.schema";
import {
  createTierListBodySchema,
  tierListFolderParamSchema,
  tierListIdParamSchema,
  updateTierEntriesBodySchema,
  updateTierListTitleBodySchema,
} from "../schemas/tierlist.schema";
import {
  getUserItemsQuerySchema,
  updateSettingsBodySchema,
  updateThemeBodySchema,
  userUsernameParamSchema,
} from "../schemas/user.schema";
import { searchMetadata, type FetchLike } from "../services/metadata.service";
import { AppError } from "../utils/appError";
import {
  generateToken,
  hashPassword,
  verifyPassword,
  verifyToken,
} from "../utils/auth";

interface DispatchResult {
  statusCode: number;
  body: Record<string, unknown>;
}

/**
 * Dispatches an in-memory HTTP request through an Express app without opening a TCP socket.
 */
async function dispatchRequest(
  app: express.Express,
  method: string,
  url: string,
  headers: Record<string, string> = {},
): Promise<DispatchResult> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: "localhost", ...headers };

    const res = new ServerResponse(req);
    const chunks: Buffer[] = [];

    const originalWrite = res.write.bind(res);
    res.write = ((
      chunk: Uint8Array | string,
      encoding?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void,
    ) => {
      chunks.push(
        typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk),
      );
      if (typeof encoding === "function") {
        return originalWrite(chunk, encoding);
      }
      return encoding
        ? originalWrite(chunk, encoding, cb)
        : originalWrite(chunk);
    }) as typeof res.write;

    const originalEnd = res.end.bind(res);
    res.end = ((
      chunk?: Uint8Array | string | (() => void),
      encoding?: BufferEncoding | (() => void),
      cb?: () => void,
    ) => {
      if (chunk && typeof chunk !== "function") {
        chunks.push(
          typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk),
        );
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      try {
        const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        resolve({ statusCode: res.statusCode, body: parsed });
      } catch (err) {
        reject(err);
      }
      if (typeof chunk === "function") {
        return originalEnd(chunk);
      }
      if (typeof encoding === "function") {
        return originalEnd(chunk, encoding);
      }
      return encoding
        ? originalEnd(chunk, encoding, cb)
        : originalEnd(chunk);
    }) as typeof res.end;

    app(req, res);
    req.push(null);
  });
}

describe("Zod validation schemas", () => {
  it("applies default pagination values and parses folder_id and search filters", () => {
    const folderId = "20000000-0000-4000-8000-000000000001";
    const parsed = getItemsQuerySchema.parse({
      folder_id: folderId,
      search: "  vagabond ",
    });
    assert.equal(parsed.folder_id, folderId);
    assert.equal(parsed.search, "vagabond");
    assert.equal(parsed.page, 1);
    assert.equal(parsed.limit, 20);

    const blankSearch = getItemsQuerySchema.parse({ search: "   " });
    assert.equal(blankSearch.search, undefined);
  });

  it("rejects out-of-bounds pagination limit and invalid folder_id", () => {
    const res = getItemsQuerySchema.safeParse({
      folder_id: "not-a-uuid",
      limit: "500",
    });
    assert.equal(res.success, false);
  });

  it("validates item UUID param", () => {
    const valid = itemIdParamSchema.safeParse({
      id: "550e8400-e29b-41d4-a716-446655440000",
    });
    assert.equal(valid.success, true);

    const invalid = itemIdParamSchema.safeParse({ id: "not-a-uuid" });
    assert.equal(invalid.success, false);
  });

  it("prevents null release_date from coercing to Unix epoch", () => {
    const parsed = createItemBodySchema.parse({
      title: "Dune",
      folder_id: "20000000-0000-4000-8000-000000000001",
      release_date: null,
    });
    assert.equal(parsed.release_date, null);
  });

  it("rejects non-http(s) cover_image_url values", () => {
    const res = createItemBodySchema.safeParse({
      title: "Dune",
      folder_id: "20000000-0000-4000-8000-000000000001",
      cover_image_url: "javascript:alert(1)",
    });
    assert.equal(res.success, false);
  });

  it("validates review rating bounds (1-10 integer) without user_id in body", () => {
    const valid = upsertReviewBodySchema.safeParse({
      item_id: "550e8400-e29b-41d4-a716-446655440000",
      rating: 10,
      text: "Masterpiece",
    });
    assert.equal(valid.success, true);

    const floatRating = upsertReviewBodySchema.safeParse({
      item_id: "550e8400-e29b-41d4-a716-446655440000",
      rating: 8.5,
    });
    assert.equal(floatRating.success, false);
  });

  it("lowercases email in auth schemas and enforces password rules", () => {
    const reg = registerBodySchema.parse({
      username: "alice_99",
      email: "  Alice.Smith@Example.COM ",
      password: "strongpassword123",
    });
    assert.equal(reg.email, "alice.smith@example.com");

    const weak = registerBodySchema.safeParse({
      username: "alice",
      email: "alice@example.com",
      password: "short",
    });
    assert.equal(weak.success, false);

    const login = loginBodySchema.parse({
      email: "USER@Example.COM",
      password: "secret",
    });
    assert.equal(login.email, "user@example.com");
  });
});

describe("Auth utilities & requireAuth middleware", () => {
  process.env["NODE_ENV"] = "test";
  process.env["JWT_SECRET"] = "test-jwt-secret";

  it("hashes and verifies passwords with bcryptjs", async () => {
    const hash = await hashPassword("mySecretPass123");
    assert.notEqual(hash, "mySecretPass123");
    assert.equal(await verifyPassword("mySecretPass123", hash), true);
    assert.equal(await verifyPassword("wrongPass", hash), false);
  });

  it("signs and verifies JWT payloads containing id and username", () => {
    const token = generateToken({
      id: "00000000-0000-4000-8000-000000000001",
      username: "demo_user",
    });
    const decoded = verifyToken(token);
    assert.deepEqual(decoded, {
      id: "00000000-0000-4000-8000-000000000001",
      username: "demo_user",
    });
  });

  const authApp = express();
  authApp.get("/protected", requireAuth, (_req, res) => {
    res.status(200).json({ user: res.locals["user"] });
  });
  authApp.use(errorMiddleware);

  it("returns 401 when Authorization header is missing or invalid", async () => {
    const missing = await dispatchRequest(authApp, "GET", "/protected");
    assert.equal(missing.statusCode, 401);

    const badToken = await dispatchRequest(authApp, "GET", "/protected", {
      authorization: "Bearer invalid.jwt.token",
    });
    assert.equal(badToken.statusCode, 401);
  });

  it("attaches decoded user to res.locals.user when Bearer token is valid", async () => {
    const token = generateToken({
      id: "00000000-0000-4000-8000-000000000001",
      username: "demo_user",
    });
    const ok = await dispatchRequest(authApp, "GET", "/protected", {
      authorization: `Bearer ${token}`,
    });
    assert.equal(ok.statusCode, 200);
    assert.deepEqual(ok.body["user"], {
      id: "00000000-0000-4000-8000-000000000001",
      username: "demo_user",
    });
  });
});

describe("Express 5 validation & errorMiddleware", () => {
  process.env["NODE_ENV"] = "test";
  const app = express();
  app.use(express.json());

  app.get(
    "/test/items",
    validate({ query: getItemsQuerySchema }),
    (_req, res) => {
      res.status(200).json({ ok: true, validated: res.locals["validated"] });
    },
  );

  app.get("/test/async-not-found", async () => {
    throw new AppError(404, "Item not found.", "ITEM_NOT_FOUND");
  });

  app.get("/test/prisma-p2002", async () => {
    throw new Prisma.PrismaClientKnownRequestError("Unique failed", {
      code: "P2002",
      clientVersion: "7.10.1",
      meta: { target: ["user_id", "item_id"] },
    });
  });

  app.use(errorMiddleware);

  it("handles valid query params without mutating Express 5 req.query getter", async () => {
    const folderId = "20000000-0000-4000-8000-000000000001";
    const res = await dispatchRequest(
      app,
      "GET",
      `/test/items?folder_id=${folderId}&page=2&limit=10`,
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body["ok"], true);
    const validated = res.body["validated"] as {
      query: { folder_id: string; page: number; limit: number };
    };
    assert.deepEqual(validated.query, {
      folder_id: folderId,
      page: 2,
      limit: 10,
    });
  });

  it("returns 400 VALIDATION_ERROR on invalid query params", async () => {
    const res = await dispatchRequest(app, "GET", "/test/items?page=0");
    assert.equal(res.statusCode, 400);
    const err = res.body["error"] as { code: string };
    assert.equal(err.code, "VALIDATION_ERROR");
  });

  it("forwards async AppError natively in Express 5", async () => {
    const res = await dispatchRequest(app, "GET", "/test/async-not-found");
    assert.equal(res.statusCode, 404);
    const err = res.body["error"] as { code: string };
    assert.equal(err.code, "ITEM_NOT_FOUND");
  });

  it("maps Prisma P2002 unique constraint error to 409", async () => {
    const res = await dispatchRequest(app, "GET", "/test/prisma-p2002");
    assert.equal(res.statusCode, 409);
    const err = res.body["error"] as { code: string };
    assert.equal(err.code, "UNIQUE_CONSTRAINT_VIOLATION");
  });
});

describe("User & Friend schemas and route guards", () => {
  it("validates user profile username and friend UUID schemas", () => {
    assert.equal(
      userUsernameParamSchema.safeParse({ username: "demo_user" }).success,
      true,
    );
    assert.equal(
      userUsernameParamSchema.safeParse({ username: "   " }).success,
      false,
    );
    assert.equal(
      sendFriendRequestBodySchema.safeParse({
        addressee_id: "550e8400-e29b-41d4-a716-446655440000",
      }).success,
      true,
    );
    assert.equal(
      sendFriendRequestBodySchema.safeParse({ addressee_id: "bad-id" }).success,
      false,
    );
    assert.equal(
      acceptFriendRequestParamSchema.safeParse({
        id: "550e8400-e29b-41d4-a716-446655440000",
      }).success,
      true,
    );
  });

  it("enforces requireAuth on /api/friends endpoints and validates accept param", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const unauthFriends = await dispatchRequest(fullApp, "GET", "/api/friends");
    assert.equal(unauthFriends.statusCode, 401);

    const unauthRequests = await dispatchRequest(
      fullApp,
      "GET",
      "/api/friends/requests",
    );
    assert.equal(unauthRequests.statusCode, 401);

    const token = generateToken({
      id: "00000000-0000-4000-8000-000000000001",
      username: "demo_user",
    });

    const badAcceptId = await dispatchRequest(
      fullApp,
      "PUT",
      "/api/friends/accept/not-a-uuid",
      { authorization: `Bearer ${token}` },
    );
    assert.equal(badAcceptId.statusCode, 400);
    const err = badAcceptId.body["error"] as { code: string };
    assert.equal(err.code, "VALIDATION_ERROR");
  });
});

describe("Folder & TierList schemas and route guards", () => {
  it("validates folder schemas and generates URL-safe slugs including Cyrillic", () => {
    const folder = createFolderBodySchema.parse({ name: "My Anime" });
    assert.equal(folder.name, "My Anime");
    assert.equal(folder.is_public, true);

    const cyrillicFolder = createFolderBodySchema.parse({ name: "Картины" });
    assert.equal(cyrillicFolder.name, "Картины");
    assert.equal(slugifyFolderName("Картины"), "kartiny");
    assert.equal(slugifyFolderName("Любимое Аниме"), "lyubimoe-anime");

    assert.equal(slugifyFolderName("My Anime"), "my-anime");
    assert.equal(
      slugifyFolderName("  Sci-Fi & Fantasy 2026! "),
      "sci-fi-and-fantasy-2026",
    );
    assert.throws(() => slugifyFolderName("!!!"), AppError);
    assert.equal(
      createFolderBodySchema.safeParse({ name: "!!!" }).success,
      false,
    );

    const slugParam = folderSlugParamSchema.parse({ slug: "  My-Anime " });
    assert.equal(slugParam.slug, "my-anime");
  });

  it("enforces requireAuth on POST /api/folders and optionalAuth rejects malformed tokens", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const unauthCreate = await dispatchRequest(fullApp, "POST", "/api/folders");
    assert.equal(unauthCreate.statusCode, 401);

    const badOptionalToken = await dispatchRequest(
      fullApp,
      "GET",
      "/api/folders",
      { authorization: "Bearer invalid.token.here" },
    );
    assert.equal(badOptionalToken.statusCode, 401);

    const unauthUpdate = await dispatchRequest(
      fullApp,
      "PUT",
      "/api/folders/20000000-0000-4000-8000-000000000001",
    );
    assert.equal(unauthUpdate.statusCode, 401);

    const unauthDelete = await dispatchRequest(
      fullApp,
      "DELETE",
      "/api/folders/20000000-0000-4000-8000-000000000001",
    );
    assert.equal(unauthDelete.statusCode, 401);

    const token = generateToken({
      id: "00000000-0000-4000-8000-000000000001",
      username: "demo_user",
    });

    const badDeleteId = await dispatchRequest(
      fullApp,
      "DELETE",
      "/api/folders/not-a-uuid",
      { authorization: `Bearer ${token}` },
    );
    assert.equal(badDeleteId.statusCode, 400);

    const validRename = updateFolderBodySchema.parse({ name: "  Кино 2026  " });
    assert.equal(validRename.name, "Кино 2026");
    assert.equal(
      folderIdParamSchema.safeParse({
        id: "20000000-0000-4000-8000-000000000001",
      }).success,
      true,
    );
  });

  it("validates create tier list body and folderId param", () => {
    const folderId = "20000000-0000-4000-8000-000000000004";
    const body = createTierListBodySchema.parse({
      folder_id: folderId,
      title: "  My Top 2020s Anime ",
    });
    assert.equal(body.folder_id, folderId);
    assert.equal(body.title, "My Top 2020s Anime");

    const folderParam = tierListFolderParamSchema.parse({ folderId });
    assert.equal(folderParam.folderId, folderId);

    const badFolder = tierListFolderParamSchema.safeParse({
      folderId: "not-a-uuid",
    });
    assert.equal(badFolder.success, false);

    assert.equal(
      tierListIdParamSchema.safeParse({
        id: "550e8400-e29b-41d4-a716-446655440000",
      }).success,
      true,
    );
  });

  it("validates bulk entries in both object and array formats and rejects duplicates", () => {
    const objectPayload = updateTierEntriesBodySchema.parse({
      entries: [
        { item_id: "550e8400-e29b-41d4-a716-446655440000", tier_rank: "S" },
        { item_id: "550e8400-e29b-41d4-a716-446655440001", tier_rank: "A" },
      ],
    });
    assert.equal(objectPayload.entries.length, 2);

    const arrayPayload = updateTierEntriesBodySchema.parse([
      { item_id: "550e8400-e29b-41d4-a716-446655440000", tier_rank: "S" },
    ]);
    assert.equal(arrayPayload.entries.length, 1);

    const duplicatePayload = updateTierEntriesBodySchema.safeParse({
      entries: [
        { item_id: "550e8400-e29b-41d4-a716-446655440000", tier_rank: "S" },
        { item_id: "550e8400-e29b-41d4-a716-446655440000", tier_rank: "B" },
      ],
    });
    assert.equal(duplicatePayload.success, false);
  });

  it("enforces requireAuth on mutating tierlist routes and validates GET params", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const unauthCreate = await dispatchRequest(
      fullApp,
      "POST",
      "/api/tierlists",
    );
    assert.equal(unauthCreate.statusCode, 401);

    const unauthUpdate = await dispatchRequest(
      fullApp,
      "PUT",
      "/api/tierlists/list/550e8400-e29b-41d4-a716-446655440000/entries",
    );
    assert.equal(unauthUpdate.statusCode, 401);

    const unauthRename = await dispatchRequest(
      fullApp,
      "PUT",
      "/api/tierlists/list/550e8400-e29b-41d4-a716-446655440000",
    );
    assert.equal(unauthRename.statusCode, 401);

    const unauthDelete = await dispatchRequest(
      fullApp,
      "DELETE",
      "/api/tierlists/list/550e8400-e29b-41d4-a716-446655440000",
    );
    assert.equal(unauthDelete.statusCode, 401);

    const token = generateToken({
      id: "00000000-0000-4000-8000-000000000001",
      username: "demo_user",
    });

    const badDeleteId = await dispatchRequest(
      fullApp,
      "DELETE",
      "/api/tierlists/list/not-a-uuid",
      { authorization: `Bearer ${token}` },
    );
    assert.equal(badDeleteId.statusCode, 400);

    const validRename = updateTierListTitleBodySchema.parse({
      title: "  Updated Title  ",
    });
    assert.equal(validRename.title, "Updated Title");
    assert.equal(
      updateTierListTitleBodySchema.safeParse({ title: "   " }).success,
      false,
    );

    const badListId = await dispatchRequest(
      fullApp,
      "GET",
      "/api/tierlists/list/not-a-uuid",
    );
    assert.equal(badListId.statusCode, 400);

    const badFolderId = await dispatchRequest(
      fullApp,
      "GET",
      "/api/tierlists/not-a-uuid",
    );
    assert.equal(badFolderId.statusCode, 400);
  });
});

describe("Theme settings, upload route guards & Multer error handling", () => {
  it("validates theme payload and rejects unsafe custom_bg_url values", () => {
    const validUploadPath = updateThemeBodySchema.parse({
      theme: "custom",
      custom_bg_url: "/uploads/backgrounds/12345.jpg",
    });
    assert.equal(validUploadPath.theme, "custom");
    assert.equal(
      validUploadPath.custom_bg_url,
      "/uploads/backgrounds/12345.jpg",
    );

    const validReset = updateThemeBodySchema.parse({
      theme: "light",
      custom_bg_url: null,
    });
    assert.equal(validReset.custom_bg_url, null);

    const unsafeUrl = updateThemeBodySchema.safeParse({
      theme: "custom",
      custom_bg_url: "javascript:alert(1)",
    });
    assert.equal(unsafeUrl.success, false);
  });

  it("enforces requireAuth on /api/users/me, /api/users/me/theme, and /api/upload/background", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const unauthMe = await dispatchRequest(fullApp, "GET", "/api/users/me");
    assert.equal(unauthMe.statusCode, 401);

    const unauthTheme = await dispatchRequest(
      fullApp,
      "PUT",
      "/api/users/me/theme",
    );
    assert.equal(unauthTheme.statusCode, 401);

    const unauthUpload = await dispatchRequest(
      fullApp,
      "POST",
      "/api/upload/background",
    );
    assert.equal(unauthUpload.statusCode, 401);
  });

  it("maps Multer LIMIT_FILE_SIZE error to 400", async () => {
    const uploadErrApp = express();
    uploadErrApp.post("/upload-err", () => {
      throw new multer.MulterError("LIMIT_FILE_SIZE");
    });
    uploadErrApp.use(errorMiddleware);

    const res = await dispatchRequest(uploadErrApp, "POST", "/upload-err");
    assert.equal(res.statusCode, 400);
    const err = res.body["error"] as { code: string };
    assert.equal(err.code, "UPLOAD_LIMIT_FILE_SIZE");
  });
});

describe("External Metadata search schema, route guards & normalization", () => {
  it("validates metadata search query params", () => {
    const parsed = searchMetadataQuerySchema.parse({
      query: "  Dune  ",
      type: "movie",
    });
    assert.equal(parsed.query, "Dune");
    assert.equal(parsed.type, "movie");

    assert.equal(
      searchMetadataQuerySchema.safeParse({ query: "   ", type: "book" })
        .success,
      false,
    );
    assert.equal(
      searchMetadataQuerySchema.safeParse({ query: "Halo", type: "music" })
        .success,
      false,
    );
  });

  it("enforces requireAuth and Zod query validation on GET /api/metadata/search", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const unauth = await dispatchRequest(
      fullApp,
      "GET",
      "/api/metadata/search?query=Dune&type=book",
    );
    assert.equal(unauth.statusCode, 401);

    const token = generateToken({
      id: "550e8400-e29b-41d4-a716-446655440000",
      username: "alice",
    });

    const badType = await dispatchRequest(
      fullApp,
      "GET",
      "/api/metadata/search?query=Dune&type=invalid",
      { authorization: `Bearer ${token}` },
    );
    assert.equal(badType.statusCode, 400);

    const emptyQuery = await dispatchRequest(
      fullApp,
      "GET",
      "/api/metadata/search?query=%20&type=book",
      { authorization: `Bearer ${token}` },
    );
    assert.equal(emptyQuery.statusCode, 400);
  });

  it("normalizes Google Books, TMDB, and RAWG payloads and handles missing keys", async () => {
    const requestedBookUrls: string[] = [];
    const mockBookFetch: FetchLike = async (input) => {
      requestedBookUrls.push(String(input));
      return new Response(
        JSON.stringify({
          items: [
            {
              id: "gb-1",
              volumeInfo: {
                title: "Dune",
                description: "Desert planet saga.",
                publishedDate: "1965-08",
                imageLinks: {
                  thumbnail: "http://books.google.com/books/content?id=1",
                },
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const prevGoogleBooks = process.env["GOOGLE_BOOKS_API_KEY"];
    delete process.env["GOOGLE_BOOKS_API_KEY"];

    const bookResults = await searchMetadata("book", "Dune", mockBookFetch);
    assert.equal(bookResults.length, 1);
    assert.equal(requestedBookUrls[0]?.includes("&key="), false);
    assert.deepEqual(bookResults[0], {
      external_id: "gb-1",
      title: "Dune",
      description: "Desert planet saga.",
      release_date: "1965-08-01",
      cover_image_url: "https://books.google.com/books/content?id=1",
    });

    process.env["GOOGLE_BOOKS_API_KEY"] = "test-google-key";
    await searchMetadata("book", "Dune", mockBookFetch);
    assert.equal(
      requestedBookUrls[1]?.includes("&key=test-google-key"),
      true,
    );
    if (prevGoogleBooks === undefined) {
      delete process.env["GOOGLE_BOOKS_API_KEY"];
    } else {
      process.env["GOOGLE_BOOKS_API_KEY"] = prevGoogleBooks;
    }

    const prevTmdb = process.env["TMDB_API_KEY"];
    delete process.env["TMDB_API_KEY"];
    await assert.rejects(
      () => searchMetadata("movie", "Dune", mockBookFetch),
      (err: unknown) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === "METADATA_API_KEY_MISSING",
    );

    process.env["TMDB_API_KEY"] = "test-tmdb-key";
    const mockTmdbFetch: FetchLike = async () =>
      new Response(
        JSON.stringify({
          results: [
            { id: 1, media_type: "person", name: "Actor Name" },
            {
              id: 438631,
              media_type: "movie",
              title: "Dune",
              overview: "Feature adaptation.",
              release_date: "2021-09-15",
              poster_path: "/d5NXSklXo0qyIYkgV94XAgMIckC.jpg",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );

    const movieResults = await searchMetadata("movie", "Dune", mockTmdbFetch);
    assert.equal(movieResults.length, 1);
    assert.deepEqual(movieResults[0], {
      external_id: "438631",
      title: "Dune",
      description: "Feature adaptation.",
      release_date: "2021-09-15",
      cover_image_url:
        "https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94XAgMIckC.jpg",
    });
    if (prevTmdb === undefined) delete process.env["TMDB_API_KEY"];
    else process.env["TMDB_API_KEY"] = prevTmdb;

    const prevRawg = process.env["RAWG_API_KEY"];
    delete process.env["RAWG_API_KEY"];
    await assert.rejects(
      () => searchMetadata("game", "Hades", mockBookFetch),
      (err: unknown) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === "METADATA_API_KEY_MISSING",
    );

    process.env["RAWG_API_KEY"] = "test-rawg-key";
    const mockRawgFetch: FetchLike = async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              id: 3498,
              name: "Hades",
              released: "2020-09-17",
              background_image: "https://media.rawg.io/media/games/hades.jpg",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );

    const gameResults = await searchMetadata("game", "Hades", mockRawgFetch);
    assert.equal(gameResults.length, 1);
    assert.deepEqual(gameResults[0], {
      external_id: "3498",
      title: "Hades",
      description: null,
      release_date: "2020-09-17",
      cover_image_url: "https://media.rawg.io/media/games/hades.jpg",
    });
    if (prevRawg === undefined) delete process.env["RAWG_API_KEY"];
    else process.env["RAWG_API_KEY"] = prevRawg;
  });
});

describe("ItemStatus schema and route guards", () => {
  it("validates ItemStatus enum values", () => {
    for (const status of [
      "PLAN_TO_WATCH",
      "IN_PROGRESS",
      "COMPLETED",
      "DROPPED",
    ] as const) {
      const parsed = upsertItemStatusBodySchema.parse({ status });
      assert.equal(parsed.status, status);
    }

    assert.equal(
      upsertItemStatusBodySchema.safeParse({ status: "WATCHING" }).success,
      false,
    );
    assert.equal(upsertItemStatusBodySchema.safeParse({}).success, false);
  });

  it("enforces requireAuth and Zod validation on /api/items/:id/status and optionalAuth on GET /api/items/:id", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const itemId = "550e8400-e29b-41d4-a716-446655440000";
    const token = generateToken({
      id: "550e8400-e29b-41d4-a716-446655440001",
      username: "alice",
    });

    const unauthPut = await dispatchRequest(
      fullApp,
      "PUT",
      `/api/items/${itemId}/status`,
    );
    assert.equal(unauthPut.statusCode, 401);

    const unauthDelete = await dispatchRequest(
      fullApp,
      "DELETE",
      `/api/items/${itemId}/status`,
    );
    assert.equal(unauthDelete.statusCode, 401);

    const badStatusBody = await dispatchRequest(
      fullApp,
      "PUT",
      `/api/items/${itemId}/status`,
      { authorization: `Bearer ${token}` },
    );
    assert.equal(badStatusBody.statusCode, 400);

    const badItemUuid = await dispatchRequest(
      fullApp,
      "DELETE",
      "/api/items/not-a-uuid/status",
      { authorization: `Bearer ${token}` },
    );
    assert.equal(badItemUuid.statusCode, 400);

    const malformedGetAuth = await dispatchRequest(
      fullApp,
      "GET",
      `/api/items/${itemId}`,
      { authorization: "Bearer bad-token" },
    );
    assert.equal(malformedGetAuth.statusCode, 401);
  });
});

describe("Social Activity Feed enum & route guards", () => {
  it("exposes ActivityActionType enum values", () => {
    assert.deepEqual(Object.values(ActivityActionType), [
      "REVIEWED_ITEM",
      "CHANGED_STATUS",
      "CREATED_TIERLIST",
    ]);
  });

  it("enforces requireAuth on GET /api/feed", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const unauthFeed = await dispatchRequest(fullApp, "GET", "/api/feed");
    assert.equal(unauthFeed.statusCode, 401);

    const invalidTokenFeed = await dispatchRequest(
      fullApp,
      "GET",
      "/api/feed",
      { authorization: "Bearer invalid-token" },
    );
    assert.equal(invalidTokenFeed.statusCode, 401);
  });
});

describe("Extended user settings, avatar upload & privacy route guards", () => {
  it("validates updateSettingsBodySchema fields", () => {
    const valid = updateSettingsBodySchema.parse({
      avatar_url: "/uploads/avatars/avatar-1.png",
      bio: "  Avid sci-fi reader and RPG fan.  ",
      profile_visibility: "FRIENDS_ONLY",
      color_theme: "emerald",
      bg_theme: "sage",
      default_layout: "LIST",
      theme: "light",
    });

    assert.equal(valid.bio, "Avid sci-fi reader and RPG fan.");
    assert.equal(valid.profile_visibility, "FRIENDS_ONLY");
    assert.equal(valid.color_theme, "emerald");
    assert.equal(valid.bg_theme, "sage");
    assert.equal(valid.default_layout, "LIST");

    assert.equal(
      updateSettingsBodySchema.safeParse({ bio: "a".repeat(501) }).success,
      false,
    );
    assert.equal(
      updateSettingsBodySchema.safeParse({ color_theme: "purple" }).success,
      false,
    );
    assert.equal(
      updateSettingsBodySchema.safeParse({ bg_theme: "neon-pink" }).success,
      false,
    );
    assert.equal(
      updateSettingsBodySchema.safeParse({ avatar_url: "ftp://bad/a.png" })
        .success,
      false,
    );
  });

  it("enforces requireAuth on /api/users/me/settings and /api/upload/avatar and optionalAuth on /api/users/:username", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const unauthSettings = await dispatchRequest(
      fullApp,
      "PUT",
      "/api/users/me/settings",
    );
    assert.equal(unauthSettings.statusCode, 401);

    const unauthAvatar = await dispatchRequest(
      fullApp,
      "POST",
      "/api/upload/avatar",
    );
    assert.equal(unauthAvatar.statusCode, 401);

    const badProfileToken = await dispatchRequest(
      fullApp,
      "GET",
      "/api/users/alice",
      { authorization: "Bearer bad-token" },
    );
    assert.equal(badProfileToken.statusCode, 401);
  });
});

describe("Global search schema & route validation", () => {
  it("validates globalSearchQuerySchema", () => {
    const parsed = globalSearchQuerySchema.parse({ q: "  Dune  " });
    assert.equal(parsed.q, "Dune");

    assert.equal(globalSearchQuerySchema.safeParse({ q: "   " }).success, false);
    assert.equal(
      globalSearchQuerySchema.safeParse({ q: "a".repeat(101) }).success,
      false,
    );
  });

  it("validates query params and optionalAuth on GET /api/search and GET /api/items", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const emptySearch = await dispatchRequest(fullApp, "GET", "/api/search?q=%20");
    assert.equal(emptySearch.statusCode, 400);

    const badSearchToken = await dispatchRequest(
      fullApp,
      "GET",
      "/api/search?q=dune",
      { authorization: "Bearer bad-token" },
    );
    assert.equal(badSearchToken.statusCode, 401);

    const badItemsToken = await dispatchRequest(fullApp, "GET", "/api/items", {
      authorization: "Bearer bad-token",
    });
    assert.equal(badItemsToken.statusCode, 401);
  });
});

describe("Collaborative folders & item reorder validation", () => {
  it("validates collaborator and reorder schemas and rejects duplicates", () => {
    const collab = addCollaboratorBodySchema.parse({ username: "  bob  " });
    assert.equal(collab.username, "bob");
    assert.equal(
      addCollaboratorBodySchema.safeParse({ username: "   " }).success,
      false,
    );

    const ids = folderCollaboratorParamsSchema.parse({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "550e8400-e29b-41d4-a716-446655440001",
    });
    assert.equal(ids.id, "550e8400-e29b-41d4-a716-446655440000");

    const validReorder = reorderFolderItemsBodySchema.parse({
      item_ids: [
        "550e8400-e29b-41d4-a716-446655440000",
        "550e8400-e29b-41d4-a716-446655440001",
      ],
    });
    assert.equal(validReorder.item_ids.length, 2);

    assert.equal(
      reorderFolderItemsBodySchema.safeParse({ item_ids: [] }).success,
      false,
    );
    assert.equal(
      reorderFolderItemsBodySchema.safeParse({
        item_ids: [
          "550e8400-e29b-41d4-a716-446655440000",
          "550e8400-e29b-41d4-a716-446655440000",
        ],
      }).success,
      false,
    );
  });

  it("enforces requireAuth and param validation on collaborator, reorder, and item creation routes", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const folderId = "550e8400-e29b-41d4-a716-446655440000";
    const userId = "550e8400-e29b-41d4-a716-446655440001";
    const token = generateToken({ id: userId, username: "alice" });

    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "POST",
          `/api/folders/${folderId}/collaborators`,
        )
      ).statusCode,
      401,
    );

    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "DELETE",
          `/api/folders/${folderId}/collaborators/${userId}`,
        )
      ).statusCode,
      401,
    );

    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "PUT",
          `/api/folders/${folderId}/reorder`,
        )
      ).statusCode,
      401,
    );

    assert.equal(
      (await dispatchRequest(fullApp, "POST", "/api/items")).statusCode,
      401,
    );

    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "DELETE",
          `/api/folders/${folderId}/collaborators/not-a-uuid`,
          { authorization: `Bearer ${token}` },
        )
      ).statusCode,
      400,
    );

    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "PUT",
          "/api/folders/not-a-uuid/reorder",
          { authorization: `Bearer ${token}` },
        )
      ).statusCode,
      400,
    );
  });
});

describe("Feed likes & comments schemas and route guards", () => {
  it("validates feed interaction schemas", () => {
    const activityParam = activityIdParamSchema.parse({
      activityId: "550e8400-e29b-41d4-a716-446655440000",
    });
    assert.equal(
      activityParam.activityId,
      "550e8400-e29b-41d4-a716-446655440000",
    );
    assert.equal(
      commentIdParamSchema.safeParse({ commentId: "not-a-uuid" }).success,
      false,
    );

    const parsedComment = createActivityCommentBodySchema.parse({
      text: "  Great pick!  ",
    });
    assert.equal(parsedComment.text, "Great pick!");
    assert.equal(
      createActivityCommentBodySchema.safeParse({ text: "   " }).success,
      false,
    );
    assert.equal(
      createActivityCommentBodySchema.safeParse({ text: "a".repeat(1001) })
        .success,
      false,
    );
  });

  it("enforces requireAuth and UUID validation on feed like and comment endpoints", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    const validId = "550e8400-e29b-41d4-a716-446655440000";
    const token = generateToken({ id: validId, username: "alice" });

    assert.equal(
      (await dispatchRequest(fullApp, "POST", `/api/feed/${validId}/like`))
        .statusCode,
      401,
    );
    assert.equal(
      (await dispatchRequest(fullApp, "POST", `/api/feed/${validId}/comments`))
        .statusCode,
      401,
    );
    assert.equal(
      (await dispatchRequest(fullApp, "DELETE", `/api/feed/comments/${validId}`))
        .statusCode,
      401,
    );

    assert.equal(
      (
        await dispatchRequest(fullApp, "POST", "/api/feed/not-a-uuid/like", {
          authorization: `Bearer ${token}`,
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "DELETE",
          "/api/feed/comments/not-a-uuid",
          { authorization: `Bearer ${token}` },
        )
      ).statusCode,
      400,
    );
  });
});

describe("Profile items drill-down schema & route validation", () => {
  it("validates getUserItemsQuerySchema requiring status or rating", () => {
    assert.equal(
      getUserItemsQuerySchema.parse({ status: "COMPLETED" }).status,
      "COMPLETED",
    );
    assert.equal(
      getUserItemsQuerySchema.parse({ rating: "10" }).rating,
      10,
    );

    assert.equal(getUserItemsQuerySchema.safeParse({}).success, false);
    assert.equal(
      getUserItemsQuerySchema.safeParse({ rating: "11" }).success,
      false,
    );
    assert.equal(
      getUserItemsQuerySchema.safeParse({ rating: "0" }).success,
      false,
    );
    assert.equal(
      getUserItemsQuerySchema.safeParse({ status: "WATCHING" }).success,
      false,
    );
  });

  it("validates query params and optionalAuth on GET /api/users/:username/items", async () => {
    process.env["DATABASE_URL"] ??=
      "postgresql://postgres:postgres@localhost:5432/digital_bookshelf?schema=public";
    process.env["JWT_SECRET"] = "test-jwt-secret";
    const { createApp } = await import("../app");
    const fullApp = createApp();

    assert.equal(
      (await dispatchRequest(fullApp, "GET", "/api/users/alice/items"))
        .statusCode,
      400,
    );
    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "GET",
          "/api/users/alice/items?rating=99",
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await dispatchRequest(
          fullApp,
          "GET",
          "/api/users/alice/items?status=COMPLETED",
          { authorization: "Bearer bad-token" },
        )
      ).statusCode,
      401,
    );
  });
});
