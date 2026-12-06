import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { Prisma } from "../generated/prisma/client";
import { AppError } from "../utils/appError";

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

function handlePrismaKnownError(
  err: Prisma.PrismaClientKnownRequestError,
): { statusCode: number; body: ErrorResponseBody } {
  switch (err.code) {
    case "P2002": {
      const target = err.meta?.["target"];
      return {
        statusCode: 409,
        body: {
          error: {
            code: "UNIQUE_CONSTRAINT_VIOLATION",
            message: "A record with the given unique value already exists.",
            details: target ? { fields: target } : undefined,
          },
        },
      };
    }
    case "P2003": {
      const fieldName = err.meta?.["field_name"];
      return {
        statusCode: 400,
        body: {
          error: {
            code: "FOREIGN_KEY_VIOLATION",
            message: "Referenced related record does not exist.",
            details: fieldName ? { field: fieldName } : undefined,
          },
        },
      };
    }
    case "P2025": {
      return {
        statusCode: 404,
        body: {
          error: {
            code: "RECORD_NOT_FOUND",
            message: "The requested record was not found.",
          },
        },
      };
    }
    case "P2023": {
      return {
        statusCode: 400,
        body: {
          error: {
            code: "INVALID_IDENTIFIER",
            message: "Malformed database identifier or column value.",
          },
        },
      };
    }
    default: {
      return {
        statusCode: 400,
        body: {
          error: {
            code: `PRISMA_${err.code}`,
            message: "Database request could not be completed.",
          },
        },
      };
    }
  }
}

/**
 * Global Express error-handling middleware for Zod, Prisma, and operational HTTP errors.
 */
export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed.",
        details: err.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
          code: issue.code,
        })),
      },
    } satisfies ErrorResponseBody);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const { statusCode, body } = handlePrismaKnownError(err);
    res.status(statusCode).json(body);
    return;
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    res.status(400).json({
      error: {
        code: "DATABASE_VALIDATION_ERROR",
        message: "Invalid query or payload provided to the database.",
      },
    } satisfies ErrorResponseBody);
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file exceeds the 5MB size limit."
        : err.message;
    res.status(400).json({
      error: {
        code: `UPLOAD_${err.code}`,
        message,
      },
    } satisfies ErrorResponseBody);
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    } satisfies ErrorResponseBody);
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request body.",
      },
    } satisfies ErrorResponseBody);
    return;
  }

  if (process.env["NODE_ENV"] !== "test") {
    console.error("[UnhandledError]", err);
  }

  const isProd = process.env["NODE_ENV"] === "production";
  const message =
    !isProd && err instanceof Error
      ? err.message
      : "An unexpected internal server error occurred.";

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message,
    },
  } satisfies ErrorResponseBody);
}
