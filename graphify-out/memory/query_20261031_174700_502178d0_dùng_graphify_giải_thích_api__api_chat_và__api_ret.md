---
type: "query"
date: "2026-10-31T17:47:00.923827+00:00"
question: "Dùng graphify giải thích API /api/chat và /api/retry/:id hoạt động như thế nào"
contributor: "graphify"
outcome: "useful"
source_nodes: ["chat()", "retry()", "handleChatStream()", "createStream()", "prepareChat()", "startChatStream()", "failAssistantMessage()", "mapOpenAIError()", "Chat Context Construction", "Assistant Message Lifecycle"]
---

# Q: Dùng graphify giải thích API /api/chat và /api/retry/:id hoạt động như thế nào

## Answer

Expanded from original query via graph vocab: [api, chat, retry, route, controller, request, validation, conversation, message, service, repository, stream, prepare, create, start, save, assistant, fail, recent, error]. Both endpoints enter chatRoutes, use Zod validation, and delegate to chatController. chat() and retry() both call handleChatStream(), which emits SSE through writeSse(). The chat branch reaches chatService.createStream(): createStream() calls prepareChat() and then startChatStream(). The retry branch reaches chatService.retry(): it performs an AppError guard and calls startChatStream() directly. startChatStream() calls failAssistantMessage() and mapOpenAIError() on failure; mapOpenAIError() creates AppError. The chat module imports conversationRepository, messageRepository, and openAIService; the architecture graph states that chat owns no repository and coordinates table-owning repositories backed by Supabase. The OpenAI adapter exposes createChatStream(). The graph contains getRecentMessagesForRetry(), but its AST extraction has no direct retry-to-repository call edge, so that particular link is likely from naming/architecture rather than graph-proven. Sources: chat.route.ts L1-L6; chat.controller.ts L18, L102-L113; chat.service.ts L16-L178; chat.schema.ts L3-L30; message.repository.ts L7-L187; openai.service.ts L35-L48; BACKEND_ARCHITECTURE_PLAN.md L327-L359.

## Outcome

- Signal: useful

## Source Nodes

- chat()
- retry()
- handleChatStream()
- createStream()
- prepareChat()
- startChatStream()
- failAssistantMessage()
- mapOpenAIError()
- Chat Context Construction
- Assistant Message Lifecycle
- Chat Repository Ownership
- getRecentMessagesForRetry()
- .createChatStream()