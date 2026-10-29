import { z } from "zod";

export const listQuerySchema = z.object({
  cursor: z
    .base64({ message: "Cursor must be a valid base64" })
    .min(1, { message: "Cursor is required" })
    .optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

export const cursorSchema = z.object({
  updated_at: z.iso.datetime({ offset: true }),
  id: z.uuid(),
});

export type CursorData = z.infer<typeof cursorSchema>;

export const idParamsSchema = z.object({
  id: z.uuid({ message: "Conversation ID must be a valid UUID" }),
});

export type IdParams = z.infer<typeof idParamsSchema>;

export const messagesQuerySchema = z.object({
  cursor: z
    .base64({ message: "Cursor must be a valid base64" })
    .min(1, { message: "Cursor is required" })
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

export const beforeSchema = z.object({
  created_at: z.iso.datetime({ offset: true }),
  id: z.uuid(),
});

export type BeforeData = z.infer<typeof cursorSchema>;

export const createConversationSchema = z.object({
  message: z.string().min(1, { message: "Title is required" }),
});

export type createConversation = z.infer<typeof createConversationSchema>;
