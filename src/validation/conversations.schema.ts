// conversations.schema.ts
import { z } from "zod";

export const getConversationsQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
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
