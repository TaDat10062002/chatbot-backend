import { conversationRepository } from "@/modules/conversations/conversations.repository.js";
import { openAIService, OpenAIService } from "@/services/openai.service.js";
import { AppError } from "@/shared/errors/app-error.js";
import { ERROR_CODES } from "@/shared/errors/error-codes.js";
import { Cursor } from "@/types/conversations.js";
import { decodeCursor, encodeCursor } from "@/utils/cursor.js";

export const conversationService = {
  async findAll(limit: number, cursor?: string, search?: string) {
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
      search,
    );

    const hasMore = conversations.length > limit;
    const data = conversations.slice(0, limit);
    const lastConversation = data.at(-1);

    const nextCursor =
      hasMore && lastConversation
        ? encodeCursor({
            updated_at: lastConversation.updated_at,
            id: lastConversation.id,
          })
        : null;

    return { hasMore, data, nextCursor };
  },

  async findById(id: string) {
    const conversation = await conversationRepository.findById(id);

    if (!conversation) {
      throw new AppError("Conversation not found", {
        statusCode: 404,
        code: ERROR_CODES.NOT_FOUND,
      });
    }

    return conversation;
  },

  async deleteConversation(id: string) {
    const conversation = await conversationRepository.findById(id);
    if (!conversation) {
      throw new AppError("Conversation not found", {
        statusCode: 404,
        code: ERROR_CODES.NOT_FOUND,
      });
    }

    const data = await conversationRepository.deleteConversation(id);

    return data;
  },

  async updateConversation(id: string, title: string) {
    const conversation = await conversationRepository.findById(id);
    if (!conversation) {
      throw new AppError("Conversation not found", {
        statusCode: 404,
        code: ERROR_CODES.NOT_FOUND,
      });
    }

    return conversationRepository.updateConversation(id, title);
  },

  async createConversation(message: string) {
    const title = await openAIService.generateConversationTitle(message);

    const data = await conversationRepository.createConversation(title);

    return data;
  },
};
