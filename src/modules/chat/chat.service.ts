import { CHAT_DEVELOPER_PROMPT } from "./chat-prompt.js";
import { conversationRepository } from "@/modules/conversations/conversations.repository.js";
import { messageRepository } from "@/modules/messages/message.repository.js";
import { openAIService } from "@/services/openai.service.js";
import { AppError } from "@/shared/errors/app-error.js";
import { ERROR_CODES } from "@/shared/errors/error-codes.js";
import type { ChatRequest } from "@/validation/chat.schema.js";
import OpenAI from "openai";
import { errorMetadata, logger } from "@/infrastructure/logger/logger.js";

const MAX_HISTORY_MESSAGES = 5;

function mapOpenAIError(error: unknown): never {
  if (error instanceof OpenAI.APIError && error.status === 429) {
    throw new AppError("Too many requests", {
      statusCode: 429,
      code: ERROR_CODES.TOO_MANY_REQUESTS,
      cause: error,
    });
  }

  throw new AppError("AI service is unavailable", {
    statusCode: 502,
    code: ERROR_CODES.SERVICE_UNAVAILABLE,
    cause: error,
  });
}

async function prepareChat(input: ChatRequest) {
  const conversation = await conversationRepository.findById(
    input.conversationId,
  );

  if (!conversation) {
    throw new AppError("Conversation not found", {
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  const recentMessages = await messageRepository.getRecentMessages(
    input.conversationId,
    MAX_HISTORY_MESSAGES,
  );
  const context = [...recentMessages]
    .reverse()
    .map(({ role, content }) => ({ role, content }));
  context.push(input.message);

  const savedUserMessage = await messageRepository.createMessage(
    input.conversationId,
    "user",
    input.message.content,
  );

  return { context, savedUserMessage };
}

async function createStream(input: ChatRequest) {
  const { context, savedUserMessage } = await prepareChat(input);
  const assistantMessage = await messageRepository.createMessage(
    input.conversationId,
    "assistant",
    "",
    "processing",
  );
  let stream: Awaited<ReturnType<typeof openAIService.createChatStream>>;

  try {
    stream = await openAIService.createChatStream(
      context,
      CHAT_DEVELOPER_PROMPT,
    );
  } catch (error) {
    await failAssistantMessage(assistantMessage.id);
    mapOpenAIError(error);
  }

  return { stream, userMessage: savedUserMessage, assistantMessage };
}

async function saveAssistantMessage(messageId: string, content: string) {
  return messageRepository.updateMessage(messageId, content, "completed");
}

async function failAssistantMessage(messageId: string) {
  try {
    await messageRepository.updateMessage(messageId, "", "failed");
  } catch (error) {
    // A database outage must not hide the original chat failure.
    logger.error("Failed to persist assistant message failure", {
      assistantMessageId: messageId,
      ...errorMetadata(error),
    });
  }
}

export const chatService = {
  createStream,
  saveAssistantMessage,
  failAssistantMessage,
};
