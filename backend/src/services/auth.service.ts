import { prisma } from "../prisma/client";
import type { LoginBody, RegisterBody } from "../schemas/auth.schema";
import { AppError } from "../utils/appError";
import { generateToken, hashPassword, verifyPassword } from "../utils/auth";

export interface PublicUser {
  id: string;
  username: string;
  email: string;
  theme: string;
  custom_bg_url: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

/**
 * Registers a new user, hashes their password, and issues a JWT.
 */
export async function registerUser(input: RegisterBody): Promise<AuthResult> {
  const normalizedEmail = input.email.toLowerCase();
  const passwordHash = await hashPassword(input.password);

  const user = await prisma.user.create({
    data: {
      username: input.username,
      email: normalizedEmail,
      password_hash: passwordHash,
    },
    select: {
      id: true,
      username: true,
      email: true,
      theme: true,
      custom_bg_url: true,
      created_at: true,
      updated_at: true,
    },
  });

  const token = generateToken({ id: user.id, username: user.username });

  return { user, token };
}

/**
 * Authenticates an existing user by email and password, returning safe user data and a JWT.
 */
export async function loginUser(input: LoginBody): Promise<AuthResult> {
  const normalizedEmail = input.email.toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user) {
    throw new AppError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
  }

  const isValid = await verifyPassword(input.password, user.password_hash);
  if (!isValid) {
    throw new AppError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
  }

  const { password_hash: _ignored, ...safeUser } = user;
  const token = generateToken({ id: safeUser.id, username: safeUser.username });

  return { user: safeUser, token };
}
