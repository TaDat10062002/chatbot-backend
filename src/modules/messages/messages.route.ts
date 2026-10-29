import { validate } from "@/shared/middleware/validate.middleware.js";
import { createMessageSchema } from "@/validation/message.schema.js";
import { Router } from "express";
import { controllerMessage } from "./message.controller.js";

export const messageRoutes = Router();

messageRoutes.post(
  "/message",

  validate({
    body: createMessageSchema,
  }),
  controllerMessage.createMessage,
);
