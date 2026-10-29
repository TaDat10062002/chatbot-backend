import { Request, Response } from "express";
import { conversationService } from "@/modules/conversations/conversations.service.js";
import type {
  IdParams,
  ListQuery,
  UpdateConversation,
  createConversation,
} from "@/validation/conversations.schema.js";

export const conversationController = {
  async findAll(req: Request, res: Response) {
    const { limit, cursor, search } = req.validated?.query as ListQuery;

    const { hasMore, data, nextCursor } = await conversationService.findAll(
      limit,
      cursor,
      search,
    );

    res.status(200).json({
      success: true,
      data: data,
      pagination: {
        limit: limit,
        nextCursor: nextCursor,
        hasMore: hasMore,
      },
      message: "Get conversations list successfully",
      requestId: req.requestId,
    });
  },

  async findById(req: Request, res: Response) {
    const { id } = req.validated?.params as IdParams;

    const data = await conversationService.findById(id);

    return res.status(200).json({
      success: true,
      data: data,
      message: "Get conversation successfully",
      requestId: req.requestId,
    });
  },

  async deleteConversation(req: Request, res: Response) {
    const { id } = req.validated?.params as IdParams;

    await conversationService.deleteConversation(id);

    return res.status(200).json({
      success: true,
      id: id,
      message: "Deleted conversation successfully",
      requestId: req.requestId,
    });
  },

  async updateConversation(req: Request, res: Response) {
    const { id } = req.validated?.params as IdParams;
    const { title } = req.validated?.body as UpdateConversation;

    const data = await conversationService.updateConversation(id, title);

    return res.status(200).json({
      success: true,
      data: {
        id: data.id,
        title: data.title,
      },
      message: "Update conversation successfully",
      requestId: req.requestId,
    });
  },

  async createConversation(req: Request, res: Response) {
    const { message } = req.validated?.body as createConversation;

    const data = await conversationService.createConversation(message);

    return res.status(201).json({
      success: true,
      data: {
        id: data.id,
        title: data.title,
      },
      message: "Create conversation successfully",
      requestId: req.requestId,
    });
  },
};
