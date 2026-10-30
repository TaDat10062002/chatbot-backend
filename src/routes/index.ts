import { Router } from "express";
import { healthRoutes } from "@/modules/health/health.routes.js";
import { conversationRoutes } from "@/modules/conversations/conversations.route.js";
import { messageRoutes } from "@/modules/messages/messages.route.js";
import { chatRoutes } from "@/modules/chat/chat.route.js";

export const routes = Router();

routes.use(chatRoutes);

const v1Routes = Router();

v1Routes.use(healthRoutes);
v1Routes.use(conversationRoutes);
v1Routes.use(messageRoutes);
v1Routes.use(chatRoutes);

routes.use("/v1", v1Routes);
