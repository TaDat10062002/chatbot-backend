import { Router } from "express";
import { chatController } from "./chat.controller.js";
import { validate } from "@/shared/middleware/validate.middleware.js";
import { chatRequestSchema, idParamsSchema } from "@/validation/chat.schema.js";
import { editMessageSchema } from "@/validation/message.schema.js";

export const chatRoutes = Router();

chatRoutes.post(
  "/chat",
  validate({ body: chatRequestSchema }),
  chatController.chat,
);

chatRoutes.post(
  "/retry/:id",
  validate({ params: idParamsSchema }),
  chatController.retry,
);

chatRoutes.patch(
  "/chat/messages/:id/edit",
  validate({ params: idParamsSchema, body: editMessageSchema }),
  chatController.editMessage,
);
