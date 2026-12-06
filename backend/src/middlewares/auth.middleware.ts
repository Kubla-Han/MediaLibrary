import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError";
import { type AuthTokenPayload, verifyToken } from "../utils/auth";

function parseBearerToken(authHeader: string): string {
  const parts = authHeader.trim().split(/\s+/);
  const scheme = parts[0];
  const token = parts[1];

  if (parts.length !== 2 || scheme?.toLowerCase() !== "bearer" || !token) {
    throw new AppError(
      401,
      "Authorization header must use Bearer <token> format.",
      "UNAUTHORIZED",
    );
  }

  return token;
}

/**
 * Retrieves the authenticated user attached to `res.locals.user` by `requireAuth`.
 */
export function getAuthenticatedUser(res: Response): AuthTokenPayload {
  const user = res.locals["user"] as AuthTokenPayload | undefined;
  if (!user) {
    throw new AppError(401, "Authentication required.", "UNAUTHORIZED");
  }
  return user;
}

/**
 * Retrieves the authenticated user if `optionalAuth` decoded a valid token.
 */
export function getOptionalAuthenticatedUser(
  res: Response,
): AuthTokenPayload | undefined {
  return res.locals["user"] as AuthTokenPayload | undefined;
}

/**
 * Express middleware that requires a valid `Authorization: Bearer <token>` JWT.
 * Attaches the decoded user payload `{ id, username }` to `res.locals.user`.
 */
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers["authorization"];

  if (!authHeader) {
    throw new AppError(401, "Authorization header is missing.", "UNAUTHORIZED");
  }

  const token = parseBearerToken(authHeader);
  res.locals["user"] = verifyToken(token);
  next();
}

/**
 * Express middleware that attaches `res.locals.user` when a Bearer token is supplied,
 * but allows unauthenticated requests to proceed anonymously.
 */
export function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers["authorization"];

  if (!authHeader) {
    next();
    return;
  }

  const token = parseBearerToken(authHeader);
  res.locals["user"] = verifyToken(token);
  next();
}
