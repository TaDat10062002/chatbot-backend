import { messageRepository } from "./message.repository.js";
import { AppError } from "@/shared/errors/app-error.js";
import { ERROR_CODES } from "@/shared/errors/error-codes.js";
import type { Cursor } from "@/types/conversations.js";
import { decodeBefore, encodeCursor } from "@/utils/cursor.js";

async function getConversationMessages(
  id: string,
  limit: number,
  cursor?: string,
) {
  let decodedCursor: Cursor | null = null;
  const conversation = await messageRepository.findConversationById(id);

  if (!conversation) {
    throw new AppError("Conversation not found", {
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (cursor) {
    try {
      decodedCursor = decodeBefore(cursor);
    } catch (error) {
      throw new AppError("Invalid cursor", {
        statusCode: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
        cause: error,
      });
    }
  }

  const messages = await messageRepository.getConversationMessages(
    id,
    limit,
    decodedCursor,
  );

  const hasMore = messages.length > limit;
  const data = messages.slice(0, limit);
  const lastMessage = data.at(-1);

  const nextCursor =
    hasMore && lastMessage
      ? encodeCursor({
          created_at: lastMessage.created_at,
          id: lastMessage.id,
        })
      : null;

  return { hasMore, data, nextCursor };
}

async function createMessage(message: string) {}

export const messageService = {
  getConversationMessages,
  createMessage,
};
