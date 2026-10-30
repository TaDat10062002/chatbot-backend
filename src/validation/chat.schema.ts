import { z } from "zod";

export const chatContextMessageSchema = z.strictObject({
  role: z.enum(["user", "assistant"]),
  content: z
    .string({ error: "Content phải là chuỗi" })
    .trim()
    .min(1, "Content không được để trống")
    .max(2000, "Content không được vượt quá 2000 ký tự"),
});

export const userChatMessageSchema = chatContextMessageSchema.extend({
  role: z.literal("user"),
});

export const chatRequestSchema = z.strictObject({
  conversationId: z.uuid({
    message: "Conversation ID must be a valid UUID",
  }),
  message: userChatMessageSchema,
});

export type ChatMessageInput = z.infer<typeof chatContextMessageSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const idParamsSchema = z.object({
  id: z.uuid({ message: "Message ID must be a valid UUID" }),
});

export type IdParams = z.infer<typeof idParamsSchema>;