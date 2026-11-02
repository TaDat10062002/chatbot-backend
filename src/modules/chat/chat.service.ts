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
  await conversationRepository.touchConversation(input.conversationId);
  const stream = await startChatStream(
    context,
    savedUserMessage.id,
    assistantMessage.id,
  );

  return { stream, userMessage: savedUserMessage, assistantMessage };
}

async function editMessage(messageId: string, content: string) {
  const userMessage = await messageRepository.findMessageForEdit(messageId);
  if (!userMessage) {
    throw new AppError("Message not found", {
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }
  if (userMessage.role !== "user") {
    throw new AppError("Only user messages can be edited.", {
      statusCode: 409,
      code: ERROR_CODES.CONFLICT,
    });
  }

  const completedReply = await messageRepository.findCompletedAssistantReply(
    userMessage.id,
  );

  if (completedReply && completedReply.status !== "completed") {
    throw new AppError("Only completed turns can be edited.", {
      statusCode: 409,
      code: ERROR_CODES.CONFLICT,
    });
  }

  const tail = await messageRepository.getMessagesAfter(
    userMessage,
    userMessage.conversation_id,
  );
  if (tail.some(({ status }) => status === "processing")) {
    throw new AppError(
      "A response is currently processing in this conversation.",
      {
        statusCode: 409,
        code: ERROR_CODES.CONFLICT,
      },
    );
  }

  const previousContent = userMessage.content;
  const before = await messageRepository.getRecentMessagesBefore(
    userMessage,
    userMessage.conversation_id,
    MAX_HISTORY_MESSAGES,
  );
  const context: ChatMessageInput[] = [...before]
    .reverse()
    .map(({ role, content }) => ({ role, content }));
  context.push({ role: "user", content });

  await messageRepository.updateMessage(userMessage.id, { content });
  let deletedTail: Awaited<
    ReturnType<typeof messageRepository.getMessagesAfter>
  > = [];
  let assistantMessage: Awaited<
    ReturnType<typeof messageRepository.createMessage>
  > | null = null;
  try {
    deletedTail = await messageRepository.deleteMessagesAfter(
      userMessage,
      userMessage.conversation_id,
    );
    assistantMessage = await messageRepository.createMessage(
      userMessage.conversation_id,
      "assistant",
      "",
      "processing",
    );
  } catch (error) {
    try {
      await messageRepository.updateMessage(userMessage.id, {
        content: previousContent,
      });
      if (deletedTail.length) {
        await messageRepository.restoreMessages(deletedTail);
      }
    } catch (compensationError) {
      logger.error("Failed to compensate message edit", {
        userMessageId: userMessage.id,
        deletedMessageCount: deletedTail.length,
        ...errorMetadata(compensationError),
      });
    }
    throw error;
  }

  if (!assistantMessage) {
    throw new AppError("Failed to create replacement assistant message.", {
      statusCode: 500,
      code: ERROR_CODES.DATABASE_ERROR,
    });
  }

  await conversationRepository.touchConversation(userMessage.conversation_id);
  // Once the replacement row exists, stream failures follow the same failed-status
  // path as regular chat and must not restore the deleted tail.
  const stream = await startChatStream(
    context,
    userMessage.id,
    assistantMessage.id,
  );
  return { stream, userMessage: { ...userMessage, content }, assistantMessage };
}

async function saveAssistantMessage(
  userMessageId: string,
  assistantMessageId: string,
  content: string,
) {
  const message = await messageRepository.updateMessage(assistantMessageId, {
    content,
    replyToMessageId: userMessageId,
    retryTime: null,
    status: "completed",
  });
  await conversationRepository.touchConversation(message.conversation_id);
  return message;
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
    await conversationRepository.touchConversation(message.conversation_id);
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
      { statusCode: 404, code: ERROR_CODES.RETRY_LIMIT_EXCEEDED },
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
  const context: ChatMessageInput[] = [...recentMessages]
    .reverse()
    .map(({ role, content }) => ({ role, content }));
  context.push({ role: userMessage.role, content: userMessage.content });
  const assistantMessage = await messageRepository.updateMessage(
    assistantMessageId,
    { status: "processing" },
  );
  await conversationRepository.touchConversation(message.conversation_id);
  const stream = await startChatStream(
    context,
    userMessage.id,
    assistantMessage.id,
  );
  return { stream, userMessage, assistantMessage };
}

export const chatService = {
  createStream,
  editMessage,
  saveAssistantMessage,
  failAssistantMessage,
  retry,
};
