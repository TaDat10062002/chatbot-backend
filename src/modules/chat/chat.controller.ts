import type { Request, Response } from "express";
import { chatService } from "./chat.service.js";
import type { ChatRequest, IdParams } from "@/validation/chat.schema.js";
import type { EditMessageBody } from "@/validation/message.schema.js";
import { errorMetadata, logger } from "@/infrastructure/logger/logger.js";

type ChatStreamEvent =
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: { responseId: string } }
  | { event: "error"; data: { code: string; message: string } };

type ChatStreamResult = Awaited<ReturnType<typeof chatService.createStream>>;

function writeSse(res: Response, payload: ChatStreamEvent) {
  res.write(`event: ${payload.event}\n`);
  res.write(`data: ${JSON.stringify(payload.data)}\n\n`);
}

async function handleChatStream(
  req: Request,
  res: Response,
  { stream, assistantMessage, userMessage }: ChatStreamResult,
) {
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
        await chatService.failAssistantMessage(
          userMessage.id,
          assistantMessage.id,
        );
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
      await chatService.failAssistantMessage(
        userMessage.id,
        assistantMessage.id,
      );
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
      userMessage.id,
      assistantMessage.id,
      assistantContent,
    );
  } catch (error) {
    await chatService.failAssistantMessage(userMessage.id, assistantMessage.id);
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

async function chat(req: Request, res: Response) {
  const input = req.validated?.body as ChatRequest;
  const streamResult = await chatService.createStream(input);

  return handleChatStream(req, res, streamResult);
}

async function retry(req: Request, res: Response) {
  const { id: assistantMessageId } = req.params as IdParams;
  const streamResult = await chatService.retry(assistantMessageId);

  return handleChatStream(req, res, streamResult);
}

async function editMessage(req: Request, res: Response) {
  const { id: userMessageId } = req.validated?.params as IdParams;
  const { content } = req.validated?.body as EditMessageBody;
  const streamResult = await chatService.editMessage(userMessageId, content);

  return handleChatStream(req, res, streamResult);
}

export const chatController = { chat, retry, editMessage };
