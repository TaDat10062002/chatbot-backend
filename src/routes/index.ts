import { Router } from "express";
import { healthRoutes } from "@/modules/health/health.routes.js";
import { conversationRoutes } from "@/modules/conversations/conversations.route.js";
import { messageRoutes } from "@/modules/messages/messages.route.js";

export const routes = Router();

routes.use(healthRoutes);

// conversation endpoint
routes.use(conversationRoutes);

// message endpoint
routes.use(messageRoutes);
