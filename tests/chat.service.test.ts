import { beforeEach, describe, expect, it, vi } from "vitest";

const findConversationById = vi.fn();
const getRecentMessages = vi.fn();
const createMessage = vi.fn();
const createChatStream = vi.fn();

vi.mock("@/modules/conversations/conversations.repository.js", () => ({
  conversationRepository: { findById: findConversationById },
}));

vi.mock("@/modules/messages/message.repository.js", () => ({
  messageRepository: { createMessage, getRecentMessages },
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
    vi.clearAllMocks();
    findConversationById.mockResolvedValue({ id: input.conversationId });
    getRecentMessages.mockResolvedValue([]);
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
    createMessage.mockResolvedValue({ id: "message" });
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
    await chatService.saveAssistantMessage(input.conversationId, "Hoàn tất");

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
      "Hoàn tất",
    );
  });

  it("sends only the new message when the conversation has no history", async () => {
    const stream = { async *[Symbol.asyncIterator]() {} };
    createMessage.mockResolvedValue({ id: "user-message" });
    createChatStream.mockResolvedValue(stream);

    await chatService.createStream(input);

    expect(createChatStream).toHaveBeenCalledWith(
      [input.message],
      expect.any(String),
    );
    expect(createMessage).toHaveBeenCalledOnce();
  });
});
