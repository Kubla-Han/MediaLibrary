import { z } from "zod";

export const TRACKING_STATUS_VALUES = [
  "PLAN_TO_WATCH",
  "IN_PROGRESS",
  "COMPLETED",
  "DROPPED",
] as const;

export const trackingStatusEnumSchema = z.enum(TRACKING_STATUS_VALUES, {
  error:
    "Status must be one of: PLAN_TO_WATCH, IN_PROGRESS, COMPLETED, DROPPED",
});

export const upsertItemStatusBodySchema = z.object({
  status: trackingStatusEnumSchema,
});

export type TrackingStatusValue = z.infer<typeof trackingStatusEnumSchema>;
export type UpsertItemStatusBody = z.infer<typeof upsertItemStatusBodySchema>;
