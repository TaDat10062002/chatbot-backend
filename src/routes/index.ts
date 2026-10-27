import { Router } from "express";
import { healthRoutes } from "../modules/health/health.routes.js";
import { conversationsRoute } from "../modules/conversations/conversations.route.js";

export const routes = Router();

routes.use(healthRoutes);
routes.use(conversationsRoute);
