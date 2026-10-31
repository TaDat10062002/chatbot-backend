import { Router } from "express";
import { chatController } from "./chat.controller.js";
import { validate } from "@/shared/middleware/validate.middleware.js";
import { chatRequestSchema, idParamsSchema } from "@/validation/chat.schema.js";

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
