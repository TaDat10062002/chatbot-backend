import type { Request, Response } from "express";
import { messageService } from "./message.service.js";
import type { IdParams } from "@/validation/conversations.schema.js";
import type { MessagesQuery } from "@/validation/message.schema.js";

async function getConversationMessages(req: Request, res: Response) {
  const { limit, cursor } = req.validated?.query as MessagesQuery;
  const { id } = req.validated?.params as IdParams;

  const { hasMore, data, nextCursor } =
    await messageService.getConversationMessages(id, limit, cursor);

  return res.status(200).json({
    success: true,
    data: data,
    message: "Get list of messages successfully",
    pagination: {
      limit: limit,
      hasMore: hasMore,
      nextCursor: nextCursor,
    },
    requestId: req.requestId,
  });
}

async function createMessage(req: Request, res: Response) {}

export const controllerMessage = {
  getConversationMessages,
  createMessage,
};
