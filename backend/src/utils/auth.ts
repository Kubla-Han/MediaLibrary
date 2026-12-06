import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { AppError } from "./appError";

const SALT_ROUNDS = 10;
const DEV_FALLBACK_SECRET = "dev-insecure-jwt-secret-change-in-production";

export interface AuthTokenPayload {
  id: string;
  username: string;
}

function getJwtSecret(): string {
  const secret = process.env["JWT_SECRET"];
  if (secret && secret.trim().length > 0) {
    return secret;
  }

  if (process.env["NODE_ENV"] === "production") {
    throw new Error("JWT_SECRET environment variable must be set in production.");
  }

  return DEV_FALLBACK_SECRET;
}

/**
 * Hashes a plaintext password using bcrypt.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

/**
 * Compares a plaintext password against a stored bcrypt hash.
 */
export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

/**
 * Issues a signed JWT containing the user's id and username.
 */
export function generateToken(payload: AuthTokenPayload): string {
  const expiresIn = (process.env["JWT_EXPIRES_IN"] ??
    "7d") as SignOptions["expiresIn"];

  return jwt.sign(
    { id: payload.id, username: payload.username },
    getJwtSecret(),
    { expiresIn },
  );
}

/**
 * Verifies a JWT and extracts the authenticated user payload.
 */
export function verifyToken(token: string): AuthTokenPayload {
  try {
    const decoded = jwt.verify(token, getJwtSecret());

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof decoded["id"] !== "string" ||
      typeof decoded["username"] !== "string"
    ) {
      throw new AppError(401, "Invalid authentication token.", "UNAUTHORIZED");
    }

    return {
      id: decoded["id"],
      username: decoded["username"],
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      401,
      "Invalid or expired authentication token.",
      "UNAUTHORIZED",
    );
  }
}
