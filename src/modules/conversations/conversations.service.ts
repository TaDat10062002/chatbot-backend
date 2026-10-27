import { conversationRepository } from "./conversations.repository.js";

export const conversationService = {
  async findAll() {
    const conversations = await conversationRepository.findAll();
  },
};
