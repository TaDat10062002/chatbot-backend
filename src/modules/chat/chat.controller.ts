import type { Request, Response } from "express";
import { chatService } from "./chat.service.js";
import type { ChatRequest } from "@/validation/chat.schema.js";
import { errorMetadata, logger } from "@/infrastructure/logger/logger.js";

type ChatStreamEvent =
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: { responseId: string } }
  | { event: "error"; data: { code: string; message: string } };

function writeSse(res: Response, payload: ChatStreamEvent) {
  res.write(`event: ${payload.event}\n`);
  res.write(`data: ${JSON.stringify(payload.data)}\n\n`);
}

async function chat(req: Request, res: Response) {
  const input = req.validated?.body as ChatRequest;
  const { stream, assistantMessage } = await chatService.createStream(input);

  res.status(200);
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();

  let assistantContent = "";
  let responseId = "";

  try {
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") {
        assistantContent += event.delta;
        writeSse(res, { event: "delta", data: { text: event.delta } });
      }

      if (event.type === "error") {
        await chatService.failAssistantMessage(assistantMessage.id);
        writeSse(res, {
          event: "error",
          data: {
            code: event.code ?? "STREAM_ERROR",
            message: "Đã xảy ra lỗi khi AI trả lời",
          },
        });
        return res.end();
      }

      if (event.type === "response.completed") {
        responseId = event.response.id;
      }
    }

    if (!responseId || !assistantContent.trim()) {
      await chatService.failAssistantMessage(assistantMessage.id);
      writeSse(res, {
        event: "error",
        data: {
          code: "EMPTY_MODEL_RESPONSE",
          message: "AI không trả về nội dung. Vui lòng thử lại.",
        },
      });
      return res.end();
    }

    await chatService.saveAssistantMessage(
      assistantMessage.id,
      assistantContent,
    );
  } catch (error) {
    await chatService.failAssistantMessage(assistantMessage.id);
    logger.error("Chat stream failed", {
      requestId: req.requestId,
      ...errorMetadata(error),
    });
    writeSse(res, {
      event: "error",
      data: {
        code: "STREAM_ERROR",
        message: "Đã xảy ra lỗi khi AI trả lời",
      },
    });
    return res.end();
  }

  writeSse(res, { event: "done", data: { responseId } });
  return res.end();
}

export const chatController = { chat };
