import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";

export interface ValidationSchemas<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
> {
  body?: z.ZodType<TBody>;
  query?: z.ZodType<TQuery>;
  params?: z.ZodType<TParams>;
}

export interface ValidatedData<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
> {
  body: TBody;
  query: TQuery;
  params: TParams;
}

/**
 * Helper to retrieve typed validated request sections stored by `validate`.
 */
export function getValidated<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
>(res: Response): ValidatedData<TBody, TQuery, TParams> {
  return res.locals["validated"] as ValidatedData<TBody, TQuery, TParams>;
}

/**
 * Validates `req.body`, `req.query`, and/or `req.params` against Zod schemas.
 * Parsed results are stored on `res.locals.validated` (avoiding mutation of Express 5's
 * read-only `req.query` getter) and forwarded to the global error handler on failure.
 */
export function validate<TBody = unknown, TQuery = unknown, TParams = unknown>(
  schemas: ValidationSchemas<TBody, TQuery, TParams>,
) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const validated: ValidatedData<TBody, TQuery, TParams> = {
        body: req.body as TBody,
        query: req.query as TQuery,
        params: req.params as TParams,
      };

      if (schemas.params) {
        validated.params = await schemas.params.parseAsync(req.params);
      }

      if (schemas.query) {
        validated.query = await schemas.query.parseAsync(req.query);
      }

      if (schemas.body) {
        validated.body = await schemas.body.parseAsync(req.body);
        req.body = validated.body;
      }

      res.locals["validated"] = validated;
      next();
    } catch (error) {
      next(error);
    }
  };
}
