import { AppError } from "../../shared/errors/app-error.js";
import { ERROR_CODES } from "../../shared/errors/error-codes.js";
import { Cursor } from "../../types/conversations.js";
import { decodeCursor, encodeCursor } from "../../utils/cursor.js";
import { conversationRepository } from "./conversations.repository.js";

export const conversationService = {
  async findAll(limit: number, cursor?: string) {
    let decodedCursor: Cursor | null = null;

    if (cursor) {
      try {
        decodedCursor = decodeCursor(cursor);
      } catch (error) {
        throw new AppError("Invalid cursor", {
          statusCode: 400,
          code: ERROR_CODES.VALIDATION_ERROR,
          cause: error,
        });
      }
    }

    const conversations = await conversationRepository.findAll(
      limit,
      decodedCursor,
    );

    const hasMore = conversations.length > limit;
    const data = conversations.slice(0, limit);

    const nextCursor = hasMore
      ? encodeCursor({
          updated_at: data[data.length - 1].updated_at,
          id: data[data.length - 1].id,
        })
      : null;

    return { hasMore, data, nextCursor };
  },
};
