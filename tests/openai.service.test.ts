import type OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { OpenAIService } from "@/services/openai.service.js";

function createService(create: ReturnType<typeof vi.fn>) {
  const client = { responses: { create } } as unknown as OpenAI;
  return new OpenAIService(
    {
      OPENAI_API_KEY: "test-openai-api-key",
      OPENAI_MODEL: "configured-model",
    },
    client,
  );
}

describe("OpenAIService", () => {
  it("generates a conversation title with the configured model", async () => {
    const create = vi.fn().mockResolvedValue({ output_text: "Generated title" });
    const service = createService(create);

    await expect(service.generateConversationTitle("Hello")).resolves.toBe(
      "Generated title",
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ model: "configured-model", input: "Hello" }),
    );
  });

  it("requests a streaming chat response", async () => {
    const stream = { async *[Symbol.asyncIterator]() {} };
    const create = vi.fn().mockResolvedValue(stream);
    const service = createService(create);
    const messages = [{ role: "user" as const, content: "Hello" }];

    await expect(service.createChatStream(messages, "Developer prompt"))
      .resolves.toBe(stream);
    expect(create).toHaveBeenCalledWith({
      model: "configured-model",
      instructions: "Developer prompt",
      input: messages,
      stream: true,
    });
  });
});
