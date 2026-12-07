import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import multer from "multer";
import { AppError } from "../utils/appError";

export const UPLOADS_ROOT_DIR = path.resolve(__dirname, "..", "..", "uploads");
export const BACKGROUNDS_UPLOAD_DIR = path.join(
  UPLOADS_ROOT_DIR,
  "backgrounds",
);
export const AVATARS_UPLOAD_DIR = path.join(UPLOADS_ROOT_DIR, "avatars");

const MAX_BACKGROUND_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_AVATAR_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

fs.mkdirSync(BACKGROUNDS_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AVATARS_UPLOAD_DIR, { recursive: true });

function createImageUploadMiddleware(
  destinationDir: string,
  maxFileSizeBytes: number,
) {
  const storage = multer.diskStorage({
    destination(_req, _file, cb) {
      fs.mkdirSync(destinationDir, { recursive: true });
      cb(null, destinationDir);
    },
    filename(_req, file, cb) {
      const mappedExt = ALLOWED_IMAGE_MIME_TYPES[file.mimetype];
      const fallbackExt = path.extname(file.originalname).toLowerCase();
      const ext = mappedExt ?? (fallbackExt || ".jpg");
      const uniqueName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      cb(null, uniqueName);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: maxFileSizeBytes,
      files: 1,
    },
    fileFilter(_req, file, cb) {
      if (!ALLOWED_IMAGE_MIME_TYPES[file.mimetype]) {
        cb(
          new AppError(
            400,
            "Only JPEG, PNG, and WebP images are allowed.",
            "INVALID_FILE_TYPE",
          ),
        );
        return;
      }
      cb(null, true);
    },
  }).single("image");
}

function sendUploadedImageResponse(
  req: Request,
  res: Response,
  subdir: "backgrounds" | "avatars",
  label: string,
): void {
  if (!req.file) {
    throw new AppError(
      400,
      `${label} image file is required (field name: 'image').`,
      "FILE_REQUIRED",
    );
  }

  const publicUrl = `/uploads/${subdir}/${req.file.filename}`;

  res.status(201).json({
    data: {
      url: publicUrl,
      filename: req.file.filename,
      mimetype: req.file.mimetype,
      size: req.file.size,
    },
  });
}

export const uploadBackgroundMiddleware = createImageUploadMiddleware(
  BACKGROUNDS_UPLOAD_DIR,
  MAX_BACKGROUND_FILE_SIZE_BYTES,
);

export const uploadAvatarMiddleware = createImageUploadMiddleware(
  AVATARS_UPLOAD_DIR,
  MAX_AVATAR_FILE_SIZE_BYTES,
);

/**
 * Handles POST /api/upload/background, returning the public static URL for the saved image.
 */
export function uploadBackgroundHandler(req: Request, res: Response): void {
  sendUploadedImageResponse(req, res, "backgrounds", "Background");
}

/**
 * Handles POST /api/upload/avatar, returning the public static URL for the saved avatar image.
 */
export function uploadAvatarHandler(req: Request, res: Response): void {
  sendUploadedImageResponse(req, res, "avatars", "Avatar");
}
