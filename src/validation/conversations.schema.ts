// conversations.schema.ts
import { z } from "zod";

export const getConversationsQuerySchema = z.object({
  cursor: z
    .base64({ message: "Cursor must be a valid base64" })
    .min(1, { message: "Cursor is required" })
    .optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type FindConversationsQuery = z.infer<
  typeof getConversationsQuerySchema
>;

export const cursorSchema = z.object({
  updated_at: z.iso.datetime({ offset: true }),
  id: z.uuid(),
});

export type Cursor = z.infer<typeof cursorSchema>;

export const getConversationParamsSchema = z.object({
  id: z.uuid({ message: "Conversation ID must be a valid UUID" }),
});

export type GetConversationParams = z.infer<
  typeof getConversationParamsSchema
>;
