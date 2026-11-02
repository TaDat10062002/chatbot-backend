import z from "zod";

export const createMessageSchema = z.object({
  message: z.string().min(1, { message: "message content is required" }),
});

export const editMessageSchema = z.strictObject({
  content: z
    .string({ error: "Content must be a string" })
    .trim()
    .min(1, "Content cannot be empty")
    .max(2000, "Content cannot exceed 2000 characters"),
});

export type EditMessageBody = z.infer<typeof editMessageSchema>;

export type createConversation = z.infer<typeof createMessageSchema>;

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

export type BeforeData = z.infer<typeof beforeSchema>;
