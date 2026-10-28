import { Request, Response } from "express";
import { conversationService } from "./conversations.service.js";
import type { FindConversationsQuery } from "../../validation/conversations.schema.js";

export const conversationController = {
  async findAll(req: Request, res: Response) {
    const { limit, cursor } = req.validated?.query as FindConversationsQuery;

    const { hasMore, data, nextCursor } = await conversationService.findAll(
      limit,
      cursor,
    );

    res.status(200).json({
      success: true,
      data: data,
      pagination: {
        limit: limit,
        nextCursor: nextCursor,
        hasMore: hasMore,
      },
      message: "Get conversations successfully",
      requestId: req.requestId,
    });
  },
};
