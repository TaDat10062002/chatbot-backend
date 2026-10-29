import { Router } from "express";
import { conversationController } from "@/modules/conversations/conversations.controller.js";
import { validate } from "@/shared/middleware/validate.middleware.js";
import {
  createConversationSchema,
  idParamsSchema,
  listQuerySchema,
  updateConversationSchema,
} from "@/validation/conversations.schema.js";

export const conversationRoutes = Router();

conversationRoutes.get(
  "/conversations",
  validate({
    query: listQuerySchema,
  }),
  conversationController.findAll,
);

conversationRoutes.get(
  "/conversation/:id",
  validate({
    params: idParamsSchema,
  }),
  conversationController.findById,
);

conversationRoutes.delete(
  "/conversation/:id",
  validate({
    params: idParamsSchema,
  }),
  conversationController.deleteConversation,
);

conversationRoutes.patch(
  "/conversation/:id",
  validate({
    params: idParamsSchema,
    body: updateConversationSchema,
  }),
  conversationController.updateConversation,
);

conversationRoutes.post(
  "/conversation",
  validate({
    body: createConversationSchema,
  }),
  conversationController.createConversation,
);
