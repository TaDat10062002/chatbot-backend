import { describe, expect, it } from "vitest";
import { chatRequestSchema } from "@/validation/chat.schema.js";

const conversationId = "550e8400-e29b-41d4-a716-446655440000";

describe("chatRequestSchema", () => {
  it("accepts the agreed FE chat payload", () => {
    expect(
      chatRequestSchema.parse({
        conversationId,
        message: { role: "user", content: "  Xin chào  " },
      }),
    ).toEqual({
      conversationId,
      message: { role: "user", content: "Xin chào" },
    });
  });

  it("requires the current message to be a user message", () => {
    expect(() =>
      chatRequestSchema.parse({
        conversationId,
        message: { role: "assistant", content: "Xin chào" },
      }),
    ).toThrow();
  });

  it("rejects unknown fields and invalid content", () => {
    expect(() =>
      chatRequestSchema.parse({
        conversationId,
        message: { role: "user", content: "", id: "unexpected" },
      }),
    ).toThrow();
  });
});
