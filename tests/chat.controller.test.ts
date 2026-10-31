import express from "express";
import request from "supertest";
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

const { chatRoutes } = await import("@/modules/chat/chat.route.js");
const { errorMiddleware } = await import("@/shared/middleware/error-middleware.js");
const app = express();
app.use(express.json());
app.use("/api", chatRoutes);
app.use(errorMiddleware);

const input = {
  conversationId: "550e8400-e29b-41d4-a716-446655440000",
  message: { role: "user", content: "Xin chào" },
};

type StreamEvent = {
  type: string;
  delta?: string;
  response?: { id: string };
  code?: string;
};

function streamEvents(...events: StreamEvent[]) {
  return (async function* () {
    yield* events;
  })();
}

describe("chat stream message lifecycle", () => {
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
      reply_to_message_id: id === "user-message" ? null : "user-message",
      retry_time: null,
      status: id === "user-message" ? "completed" : "failed",
    }));
  });

  it("keeps processing while reading deltas and completes the same message before done", async () => {
    let observedProcessing = false;
    createChatStream.mockResolvedValue((async function* () {
      observedProcessing = createMessage.mock.calls.some(
        ([, role, content, status]) => role === "assistant" && content === "" && status === "processing",
      ) && updateMessage.mock.calls.length === 0;
      yield { type: "response.output_text.delta", delta: "Xin " };
      yield { type: "response.output_text.delta", delta: "chào" };
      yield { type: "response.completed", response: { id: "response-1" } };
    })());

    const response = await request(app).post("/api/chat").send(input).expect(200);

    expect(observedProcessing).toBe(true);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    expect(response.text).toContain('event: delta\ndata: {"text":"Xin "}');
    expect(response.text).toContain('event: done\ndata: {"responseId":"response-1"}');
    expect(response.text).not.toContain("event: error");
    expect(createMessage).toHaveBeenCalledTimes(2);
    expect(updateMessage).toHaveBeenCalledExactlyOnceWith(
      "assistant-message",
      {
        content: "Xin chào",
        replyToMessageId: "user-message",
        retryTime: null,
        status: "completed",
      },
    );
  });

  it("uses the same SSE lifecycle when retrying a failed message", async () => {
    const assistantMessageId = "650e8400-e29b-41d4-a716-446655440000";
    createChatStream.mockResolvedValue(streamEvents(
      { type: "response.output_text.delta", delta: "Thử lại" },
      { type: "response.completed", response: { id: "response-retry" } },
    ));
    updateMessage.mockImplementation(async (id: string) => ({ id }));

    const response = await request(app)
      .post(`/api/retry/${assistantMessageId}`)
      .expect(200);

    expect(response.text).toContain('event: delta\ndata: {"text":"Thử lại"}');
    expect(response.text).toContain(
      'event: done\ndata: {"responseId":"response-retry"}',
    );
    expect(updateMessage).toHaveBeenNthCalledWith(
      1,
      assistantMessageId,
      { status: "processing" },
    );
    expect(updateMessage).toHaveBeenNthCalledWith(
      2,
      assistantMessageId,
      {
        content: "Thử lại",
        replyToMessageId: "user-message",
        retryTime: null,
        status: "completed",
      },
    );
    expect(createMessage).not.toHaveBeenCalled();
  });

  it.each([
    { name: "provider error event", events: [{ type: "error", code: "PROVIDER_ERROR" }], code: "PROVIDER_ERROR" },
    { name: "stream ending without completion", events: [{ type: "response.output_text.delta", delta: "Dở dang" }], code: "EMPTY_MODEL_RESPONSE" },
    { name: "empty model content", events: [{ type: "response.completed", response: { id: "response-1" } }], code: "EMPTY_MODEL_RESPONSE" },
  ])("marks failed for $name without creating another message", async ({ events, code }) => {
    createChatStream.mockResolvedValue(streamEvents(...events));

    const response = await request(app).post("/api/chat").send(input).expect(200);

    expect(response.text).toContain("event: error");
    expect(response.text).toContain(`"code":"${code}"`);
    expect(response.text).not.toContain("event: done");
    expect(updateMessage).toHaveBeenCalledExactlyOnceWith(
      "assistant-message",
      {
        content: "",
        replyToMessageId: "user-message",
        retryTime: 0,
        status: "failed",
      },
    );
    expect(createMessage).toHaveBeenCalledTimes(2);
  });

  it("marks failed when reading the stream throws", async () => {
    createChatStream.mockResolvedValue((async function* () {
      yield { type: "response.output_text.delta", delta: "Dở dang" };
      throw new Error("Stream disconnected");
    })());

    const response = await request(app).post("/api/chat").send(input).expect(200);

    expect(response.text).toContain('"code":"STREAM_ERROR"');
    expect(response.text).not.toContain("event: done");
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

  it("does not emit done if saving the completed content fails", async () => {
    createChatStream.mockResolvedValue(streamEvents(
      { type: "response.output_text.delta", delta: "Hoàn tất" },
      { type: "response.completed", response: { id: "response-1" } },
    ));
    updateMessage.mockRejectedValueOnce(new Error("Save failed"));

    const response = await request(app).post("/api/chat").send(input).expect(200);

    expect(response.text).toContain("event: error");
    expect(response.text).not.toContain("event: done");
    expect(updateMessage).toHaveBeenNthCalledWith(1, "assistant-message", {
      content: "Hoàn tất",
      replyToMessageId: "user-message",
      retryTime: null,
      status: "completed",
    });
    expect(updateMessage).toHaveBeenNthCalledWith(2, "assistant-message", {
      content: "",
      replyToMessageId: "user-message",
      retryTime: 0,
      status: "failed",
    });
  });

  it("still returns the stream error if the failed status cannot be persisted", async () => {
    createChatStream.mockResolvedValue(streamEvents({ type: "error", code: "PROVIDER_ERROR" }));
    updateMessage.mockRejectedValue(new Error("Database unavailable"));

    const response = await request(app).post("/api/chat").send(input).expect(200);

    expect(response.text).toContain('"code":"PROVIDER_ERROR"');
    expect(response.text).not.toContain("event: done");
  });
});
