import { validate } from "@/shared/middleware/validate.middleware.js";
import { idParamsSchema } from "@/validation/conversations.schema.js";
import {
  createMessageSchema,
  messagesQuerySchema,
} from "@/validation/message.schema.js";
import { Router } from "express";
import { controllerMessage } from "./message.controller.js";

export const messageRoutes = Router();

messageRoutes.get(
  "/conversation/:id/messages",
  validate({
    params: idParamsSchema,
    query: messagesQuerySchema,
  }),
  controllerMessage.getConversationMessages,
);

messageRoutes.post(
  "/message",

  validate({
    body: createMessageSchema,
  }),
  controllerMessage.createMessage,
);
