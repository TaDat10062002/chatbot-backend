import { Router } from "express";
import { conversationController } from "./conversations.controller.js";

export const conversationsRoute = Router();

conversationsRoute.get("/conversations", conversationController.findAll);
