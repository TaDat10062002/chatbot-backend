import z from "zod";

export const createMessageSchema = z.object({
  message: z.string().min(1, { message: "message content is required" }),
});

export type createConversation = z.infer<typeof createMessageSchema>;
