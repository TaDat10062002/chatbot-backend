import { Router } from "express";
import { conversationController } from "@/modules/conversations/conversations.controller.js";
import { validate } from "@/shared/middleware/validate.middleware.js";
import {
  idParamsSchema,
  listQuerySchema,
  messagesQuerySchema,
} from "@/validation/conversations.schema.js";

export const conversationsRoute = Router();

conversationsRoute.get(
  "/conversations",
  validate({
    query: listQuerySchema,
  }),
  conversationController.findAll,
);

conversationsRoute.get(
  "/conversation/:id",
  validate({
    params: idParamsSchema,
  }),
  conversationController.findById,
);

conversationsRoute.get(
  "/conversation/:id/messages",
  validate({
    params: idParamsSchema,
    query: messagesQuerySchema,
  }),
  conversationController.getConversationMessage,
);

conversationsRoute.delete(
  "/conversation/:id",
  validate({
    params: idParamsSchema,
  }),
  conversationController.deleteConversation,
);
