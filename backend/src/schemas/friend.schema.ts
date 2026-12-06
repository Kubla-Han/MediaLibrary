import { z } from "zod";

export const sendFriendRequestBodySchema = z.object({
  addressee_id: z.uuid("Invalid addressee_id UUID"),
});

export const acceptFriendRequestParamSchema = z.object({
  id: z.uuid("Invalid friendship ID UUID"),
});

export type SendFriendRequestBody = z.infer<typeof sendFriendRequestBodySchema>;
export type AcceptFriendRequestParam = z.infer<
  typeof acceptFriendRequestParamSchema
>;
