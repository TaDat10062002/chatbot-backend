import { Request, Response } from "express";
import { conversationService } from "./conversations.service.js";

export const conversationController =  {

    async findAll(req: Request, res: Response){

        const conversations = await conversationService.findAll();

        
    }
}