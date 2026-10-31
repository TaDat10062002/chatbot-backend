import { CHAT_DEVELOPER_PROMPT } from "./chat-prompt.js";
import { conversationRepository } from "@/modules/conversations/conversations.repository.js";
import { messageRepository } from "@/modules/messages/message.repository.js";
import { openAIService } from "@/services/openai.service.js";
import { AppError } from "@/shared/errors/app-error.js";
import { ERROR_CODES } from "@/shared/errors/error-codes.js";
import type {
  ChatMessageInput,
  ChatRequest,
} from "@/validation/chat.schema.js";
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

async function startChatStream(
  context: ChatMessageInput[],
  userMessageId: string,
  assistantMessageId: string,
) {
  try {
    return await openAIService.createChatStream(context, CHAT_DEVELOPER_PROMPT);
  } catch (error) {
    await failAssistantMessage(userMessageId, assistantMessageId);
    mapOpenAIError(error);
  }
}

async function createStream(input: ChatRequest) {
  const { context, savedUserMessage } = await prepareChat(input);
  const assistantMessage = await messageRepository.createMessage(
    input.conversationId,
    "assistant",
    "",
    "processing",
  );
  const stream = await startChatStream(
    context,
    savedUserMessage.id,
    assistantMessage.id,
  );

  return { stream, userMessage: savedUserMessage, assistantMessage };
}

async function saveAssistantMessage(
  userMessageId: string,
  assistantMessageId: string,
  content: string,
) {
  return messageRepository.updateMessage(assistantMessageId, {
    content,
    replyToMessageId: userMessageId,
    retryTime: null,
    status: "completed",
  });
}

async function failAssistantMessage(
  userMessageId: string,
  assistantMessageId: string,
) {
  try {
    const message = await messageRepository.findById(assistantMessageId);

    await messageRepository.updateMessage(message.id, {
      content: "",
      replyToMessageId: userMessageId,
      retryTime: message.retry_time !== null ? message.retry_time + 1 : 0,
      status: "failed",
    });
  } catch (error) {
    // A database outage must not hide the original chat failure.
    logger.error("Failed to persist assistant message failure", {
      assistantMessageId: assistantMessageId,
      ...errorMetadata(error),
    });
  }
}

async function retry(assistantMessageId: string) {
  const message = await messageRepository.findById(assistantMessageId);

  if (message.status !== "failed") {
    throw new AppError("This message cannot be retried in its current state.", {
      statusCode: 409,
      code: ERROR_CODES.RETRY_LIMIT_EXCEEDED,
    });
  }

  if (message.retry_time && message.retry_time >= 3) {
    throw new AppError(
      "You have exceeded the maximum number of retry attempts allowed.",
      {
        statusCode: 404,
        code: ERROR_CODES.RETRY_LIMIT_EXCEEDED,
      },
    );
  }

  if (!message.reply_to_message_id) {
    throw new AppError("The original user message was not found.", {
      statusCode: 409,
      code: ERROR_CODES.CONFLICT,
    });
  }

  const userMessage = await messageRepository.findById(
    message.reply_to_message_id,
  );

  const recentMessages = await messageRepository.getRecentMessagesForRetry(
    message.conversation_id,
    MAX_HISTORY_MESSAGES,
    userMessage.created_at,
  );

  const context = [...recentMessages]
    .reverse()
    .map(({ role, content }) => ({ role, content }));

  context.push({ role: userMessage.role, content: userMessage.content });

  console.log(context);
  const assistantMessage = await messageRepository.updateMessage(
    assistantMessageId,
    {
      status: "processing",
    },
  );

  const stream = await startChatStream(
    context,
    String(message.reply_to_message_id),
    assistantMessage.id,
  );

  return { stream, userMessage, assistantMessage };
}

export const chatService = {
  createStream,
  saveAssistantMessage,
  failAssistantMessage,
  retry,
};
