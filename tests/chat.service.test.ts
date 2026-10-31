import { beforeEach, describe, expect, it, vi } from "vitest";

const findConversationById = vi.fn();
const getRecentMessages = vi.fn();
const createMessage = vi.fn();
const updateMessage = vi.fn();
const findMessageById = vi.fn();
const createChatStream = vi.fn();

vi.mock("@/modules/conversations/conversations.repository.js", () => ({
  conversationRepository: { findById: findConversationById },
}));

vi.mock("@/modules/messages/message.repository.js", () => ({
  messageRepository: {
    createMessage,
    updateMessage,
    getRecentMessages,
    findById: findMessageById,
  },
}));

vi.mock("@/services/openai.service.js", () => ({
  openAIService: { createChatStream },
}));

const { chatService } = await import("@/modules/chat/chat.service.js");

const input = {
  conversationId: "550e8400-e29b-41d4-a716-446655440000",
  message: { role: "user" as const, content: "Tin nhắn mới" },
};

describe("chatService repository ownership", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    findConversationById.mockResolvedValue({ id: input.conversationId });
    getRecentMessages.mockResolvedValue([]);
    createMessage.mockImplementation(async (_conversationId, role) => ({
      id: `${role}-message`,
    }));
    updateMessage.mockResolvedValue({ id: "assistant-message" });
    findMessageById.mockImplementation(async (id: string) => ({
      id,
      conversation_id: input.conversationId,
      reply_to_message_id: id === "assistant-message" ? "user-message" : null,
      retry_time: null,
      status: id === "assistant-message" ? "failed" : "completed",
    }));
  });

  it("builds context from five recent messages plus the new user message", async () => {
    const stream = { async *[Symbol.asyncIterator]() {} };
    getRecentMessages.mockResolvedValue([
      { id: "5", role: "assistant", content: "Lịch sử 5" },
      { id: "4", role: "user", content: "Lịch sử 4" },
      { id: "3", role: "assistant", content: "Lịch sử 3" },
      { id: "2", role: "user", content: "Lịch sử 2" },
      { id: "1", role: "assistant", content: "Lịch sử 1" },
    ]);
    createChatStream.mockResolvedValue(stream);

    await expect(chatService.createStream(input)).resolves.toMatchObject({
      stream,
    });
    expect(findConversationById).toHaveBeenCalledWith(input.conversationId);
    expect(getRecentMessages).toHaveBeenCalledWith(input.conversationId, 5);
    expect(createChatStream).toHaveBeenCalledWith(
      [
        { role: "assistant", content: "Lịch sử 1" },
        { role: "user", content: "Lịch sử 2" },
        { role: "assistant", content: "Lịch sử 3" },
        { role: "user", content: "Lịch sử 4" },
        { role: "assistant", content: "Lịch sử 5" },
        input.message,
      ],
      expect.any(String),
    );
    await chatService.saveAssistantMessage(
      "user-message",
      "assistant-message",
      "Hoàn tất",
    );

    expect(createMessage).toHaveBeenNthCalledWith(
      1,
      input.conversationId,
      "user",
      "Tin nhắn mới",
    );
    expect(createMessage).toHaveBeenNthCalledWith(
      2,
      input.conversationId,
      "assistant",
      "",
      "processing",
    );
    expect(updateMessage).toHaveBeenCalledWith(
      "assistant-message",
      {
        content: "Hoàn tất",
        replyToMessageId: "user-message",
        retryTime: null,
        status: "completed",
      },
    );
    expect(createMessage).toHaveBeenCalledTimes(2);
  });

  it("sends only the new message when the conversation has no history", async () => {
    const stream = { async *[Symbol.asyncIterator]() {} };
    createChatStream.mockResolvedValue(stream);

    await chatService.createStream(input);

    expect(createChatStream).toHaveBeenCalledWith(
      [input.message],
      expect.any(String),
    );
    expect(createMessage).toHaveBeenCalledTimes(2);
    expect(updateMessage).not.toHaveBeenCalled();
  });

  it("persists processing before opening the OpenAI stream", async () => {
    createChatStream.mockImplementation(async () => {
      expect(createMessage).toHaveBeenLastCalledWith(
        input.conversationId, "assistant", "", "processing",
      );
      return { async *[Symbol.asyncIterator]() {} };
    });

    await expect(chatService.createStream(input)).resolves.toMatchObject({
      userMessage: { id: "user-message" },
      assistantMessage: { id: "assistant-message" },
    });
    expect(updateMessage).not.toHaveBeenCalled();
  });

  it("marks the assistant failed when opening the OpenAI stream fails", async () => {
    createChatStream.mockRejectedValue(new Error("Provider unavailable"));

    await expect(chatService.createStream(input)).rejects.toMatchObject({
      statusCode: 502,
      message: "AI service is unavailable",
    });
    expect(updateMessage).toHaveBeenCalledExactlyOnceWith(
      "assistant-message",
      {
        content: "",
        replyToMessageId: "user-message",
        retryTime: 0,
        status: "failed",
      },
    );
  });

  it("preserves the original error when persisting failed also fails", async () => {
    createChatStream.mockRejectedValue(new Error("Provider unavailable"));
    updateMessage.mockRejectedValue(new Error("Database unavailable"));

    await expect(chatService.createStream(input)).rejects.toMatchObject({
      statusCode: 502,
      message: "AI service is unavailable",
      cause: expect.objectContaining({ message: "Provider unavailable" }),
    });
  });

  it("does not open the provider stream if the processing message cannot be saved", async () => {
    const error = new Error("Database unavailable");
    createMessage.mockResolvedValueOnce({ id: "user-message" }).mockRejectedValueOnce(error);

    await expect(chatService.createStream(input)).rejects.toBe(error);
    expect(createChatStream).not.toHaveBeenCalled();
    expect(updateMessage).not.toHaveBeenCalled();
  });

  it("retries the same failed assistant message without creating new messages", async () => {
    const stream = { async *[Symbol.asyncIterator]() {} };
    getRecentMessages.mockResolvedValue([
      { id: "user-message", role: "user", content: "Thử lại" },
    ]);
    createChatStream.mockResolvedValue(stream);

    await expect(chatService.retry("assistant-message")).resolves.toMatchObject({
      stream,
      userMessage: { id: "user-message" },
      assistantMessage: { id: "assistant-message" },
    });

    expect(getRecentMessages).toHaveBeenCalledWith(input.conversationId, 5);
    expect(updateMessage).toHaveBeenCalledExactlyOnceWith(
      "assistant-message",
      { status: "processing" },
    );
    expect(createChatStream).toHaveBeenCalledWith(
      [{ role: "user", content: "Thử lại" }],
      expect.any(String),
    );
    expect(createMessage).not.toHaveBeenCalled();
  });
});
