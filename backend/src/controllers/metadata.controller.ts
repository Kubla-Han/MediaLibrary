import type { Request, Response } from "express";
import { getValidated } from "../middlewares/validate";
import type { SearchMetadataQuery } from "../schemas/metadata.schema";
import { searchMetadata } from "../services/metadata.service";

export async function searchMetadataHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<unknown, SearchMetadataQuery>(res);
  const results = await searchMetadata(query.type, query.query);
  res.status(200).json({ data: results });
}
