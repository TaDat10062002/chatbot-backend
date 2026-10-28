import { Router } from "express";
import { conversationController } from "@/modules/conversations/conversations.controller.js";
import { validate } from "@/shared/middleware/validate.middleware.js";
import { getConversationsQuerySchema } from "@/validation/conversations.schema.js";

export const conversationsRoute = Router();

conversationsRoute.get(
  "/conversations",
  validate({
    query: getConversationsQuerySchema,
  }),
  conversationController.findAll,
);
