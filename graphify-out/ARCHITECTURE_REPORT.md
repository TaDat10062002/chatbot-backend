# Báo cáo kiến trúc Backend từ Graphify

## 1. Phạm vi và phương pháp

Báo cáo này được dựng từ repository hiện tại bằng Graphify, không sửa source code, không chạy migration và không truy cập database. Corpus gồm 57 file (~13.830 từ): 54 file code và 3 tài liệu. `.env` không nằm trong corpus.

Knowledge Graph được build ở chế độ có hướng để giữ chiều phụ thuộc/call flow:

- 344 node
- 635 edge sau build
- 20 community
- 3 semantic hyperedge
- 302 AST node và 38 semantic node trước bước build

Integrity gate không phát hiện dangling endpoint, missing endpoint hoặc self-loop. Có 35 cạnh cùng cặp endpoint bị collapse khi build `DiGraph`; topology vẫn dùng được, nhưng một số metadata của các quan hệ song song có thể không còn trong `graph.json`.

## 2. Tổng quan kiến trúc Backend

Kiến trúc thực tế là một **modular monolith** chạy trên Express 5, tổ chức theo feature module và dùng layered architecture nhẹ:

```text
HTTP request
  -> app middleware
  -> root router
  -> feature route + Zod validation
  -> controller
  -> feature service
  -> repository hoặc integration adapter
  -> Supabase PostgreSQL / OpenAI Responses API
```

`src/app.ts` là entry point duy nhất. `createApp(env)` dựng Express mà không mở port, phục vụ HTTP tests; khi file được chạy trực tiếp, nó load env, cấu hình logger, khởi tạo Supabase module, gọi `createApp`, rồi `listen` (`src/app.ts:L13-L43`). Swagger chỉ được dynamic-import và mount tại `/docs` trong development (`src/app.ts:L23-L27`).

Middleware thực tế:

```text
requestId -> helmet -> cors -> express.json(1mb)
          -> /docs (development only)
          -> /api routes
          -> notFoundMiddleware
          -> errorMiddleware
```

Root router mount `chatRoutes` trực tiếp, sau đó tạo `v1Routes` chứa health, conversations, messages và chat (`src/routes/index.ts:L7-L18`). Vì vậy chat/retry hiện có hai đường dẫn tương đương: `/api/chat` và `/api/v1/chat`; `/api/retry/:id` và `/api/v1/retry/:id`.

## 3. Module và quan hệ phụ thuộc

| Module/layer | Trách nhiệm quan sát được | Phụ thuộc chính |
|---|---|---|
| `app` | Compose middleware, Swagger, root router, startup/listen | config, logger, routes, shared middleware, Supabase startup import |
| `health` | Health check tĩnh | Express only |
| `conversations` | List/get/create/update/delete conversation; cursor pagination; tạo title bằng OpenAI | validation, `conversationRepository`, `openAIService`, cursor utils |
| `messages` | Lấy lịch sử message theo conversation với cursor pagination | validation, `messageRepository`, cursor utils |
| `chat` | Orchestrate context, message lifecycle, retry, OpenAI stream và SSE | conversation repository, message repository, OpenAI adapter, logger/errors |
| `services` | Adapter tích hợp bên thứ ba | OpenAI SDK, validated env |
| `infrastructure/database` | Shared server-only Supabase admin client | `@supabase/server/core`, generated database types, env |
| `shared` | Request ID, validation, 404/error pipeline, common errors/types | Express, Zod, logger |
| `infrastructure/swagger` | OpenAPI document và Swagger UI development-only | route contract/module API |

Chiều phụ thuộc chính đúng với plan:

```text
Route -> Controller -> Service -> Repository -> Supabase client
                              \-> OpenAIService -> OpenAI Responses API
```

Ngoại lệ có chủ đích: module `chat` không có repository riêng. Nó phối hợp `conversationRepository` và `messageRepository`, đúng ownership của hai bảng tương ứng (`BACKEND_ARCHITECTURE_PLAN.md:L344-L359`).

## 4. Luồng Route -> Controller -> Service -> Repository

### Health

```text
GET /api/v1/health
  -> healthRoutes.get('/health')
  -> getHealth
  -> 200 { status: 'ok' }
```

Health không có service/repository vì không chứa business/data access (`src/modules/health/health.routes.ts:L6`, `health.controller.ts:L3-L5`).

### Conversations

Các route đều qua `validate` trước controller (`src/modules/conversations/conversations.route.ts:L13-L52`):

- `GET /api/v1/conversations` -> `conversationController.findAll` -> `conversationService.findAll` -> `conversationRepository.findAll` -> bảng `conversations`.
- `GET /api/v1/conversation/:id` -> `findById` -> service existence check -> repository `findById`.
- `DELETE /api/v1/conversation/:id` -> service kiểm tra tồn tại -> repository `deleteConversation`.
- `PATCH /api/v1/conversation/:id` -> service kiểm tra tồn tại -> repository `updateConversation`.
- `POST /api/v1/conversation` -> service gọi OpenAI tạo title -> repository `createConversation`.

Pagination là keyset pagination theo `updated_at` + `id`; repository lấy `limit + 1`, service cắt về `limit` và encode next cursor (`src/modules/conversations/conversations.service.ts:L9-L42`, `conversations.repository.ts:L4-L28`).

### Messages

```text
GET /api/v1/conversation/:id/messages
  -> validate(params, query)
  -> controllerMessage.getConversationMessages
  -> messageService.getConversationMessages
  -> messageRepository.findConversationById
  -> messageRepository.getConversationMessages
  -> bảng conversations/messages
```

Service kiểm tra conversation trước khi đọc history, decode cursor và dựng pagination (`src/modules/messages/message.service.ts:L7-L52`). Repository order theo `created_at DESC, id DESC` và lấy `limit + 1` (`message.repository.ts:L23-L49`).

### Chat

```text
POST /api/chat (và /api/v1/chat)
  -> validate(chatRequestSchema)
  -> chatController.chat
  -> chatService.createStream
  -> conversationRepository + messageRepository
  -> openAIService.createChatStream
  -> handleChatStream -> SSE
```

```text
POST /api/retry/:id (và /api/v1/retry/:id)
  -> validate(idParamsSchema)
  -> chatController.retry
  -> chatService.retry
  -> messageRepository + openAIService
  -> handleChatStream -> SSE
```

## 5. Luồng xử lý Chat và Streaming

### Chat mới

1. Zod yêu cầu `conversationId` UUID và message có role cố định `user`, content trim, dài 1-2000 ký tự (`src/validation/chat.schema.ts:L3-L24`).
2. `prepareChat` kiểm tra conversation qua `conversationRepository.findById`.
3. Lấy tối đa 5 message gần nhất có content khác rỗng, thứ tự DB giảm dần; service reverse thành tăng dần rồi append user input mới (`chat.service.ts:L32-L51`, `message.repository.ts:L52-L66`).
4. Lưu user message với status mặc định `completed`.
5. Tạo assistant message content rỗng, status `processing`.
6. Gọi `OpenAIService.createChatStream(context, CHAT_DEVELOPER_PROMPT)`.
7. Controller set SSE headers và `flushHeaders` (`chat.controller.ts:L24-L34`).
8. Với `response.output_text.delta`, append delta vào buffer và phát SSE `delta` ngay; không ghi database theo từng delta (`chat.controller.ts:L36-L40`).
9. Với OpenAI `error`, đánh dấu assistant message `failed`, phát SSE `error`, rồi đóng response.
10. Với `response.completed`, giữ `response.id`. Sau khi stream kết thúc, nếu thiếu response id hoặc content rỗng thì chuyển message sang `failed` và phát `EMPTY_MODEL_RESPONSE`.
11. Thành công: update đúng assistant message một lần với full content, `reply_to_message_id`, `retry_time: null`, `status: completed`; chỉ sau khi ghi thành công mới phát SSE `done` (`chat.controller.ts:L62-L94`, `chat.service.ts:L92-L102`).

### Failure persistence

`failAssistantMessage` đọc lại assistant message rồi update content rỗng, giữ liên kết user message, đặt `failed`, và tăng retry counter theo rule `null -> 0`, lần sau `+1` (`chat.service.ts:L105-L124`). Nếu database ghi failure status lỗi, hàm log lỗi nhưng không che mất lỗi chat gốc.

### Retry

1. Tìm assistant message theo id.
2. Chỉ chấp nhận status `failed`; status khác trả `409`.
3. Từ chối khi `retry_time >= 3`.
4. Yêu cầu có `reply_to_message_id`, rồi lấy original user message.
5. Lấy tối đa 5 message trước thời điểm user message gốc, reverse và append original user message.
6. Update chính assistant message cũ sang `processing`; không tạo message mới.
7. Mở OpenAI stream và dùng chung `handleChatStream`, lifecycle hoàn tất/lỗi với chat mới (`chat.service.ts:L127-L184`).

## 6. Luồng gọi OpenAI API

`OpenAIService` là integration adapter duy nhất; controller không gọi SDK trực tiếp (`src/services/openai.service.ts:L8-L48`). Client được tạo bằng `OPENAI_API_KEY`; model lấy từ `OPENAI_MODEL`, cả hai đã qua env validation.

Có hai call path:

```text
conversationService.createConversation
  -> openAIService.generateConversationTitle
  -> client.responses.create({ instructions, model, input })
  -> response.output_text
  -> conversationRepository.createConversation(title)
```

```text
chatService.startChatStream
  -> openAIService.createChatStream(messages, developerPrompt)
  -> client.responses.create({ model, instructions, input, stream: true })
  -> async stream events
  -> chatController.handleChatStream
```

OpenAI API error lúc mở stream được map: HTTP 429 -> application 429 `TOO_MANY_REQUESTS`; lỗi còn lại -> 502 `SERVICE_UNAVAILABLE` (`chat.service.ts:L16-L30`, `L62-L72`). Lỗi xảy ra trong lúc đọc stream được xử lý ở controller và trả qua SSE, vì HTTP headers đã được gửi.

## 7. Luồng Supabase PostgreSQL

`src/infrastructure/database/supabase.ts` tạo một shared server-only admin client bằng `createAdminClient<Database>` với `SUPABASE_URL` và `SUPABASE_SECRET_KEY` (`L1-L11`). Đây là truy cập PostgreSQL thông qua Supabase SDK/Data API, không phải kết nối `pg` hoặc SQL trực tiếp.

Data flow:

```text
feature service
  -> table-owned repository
  -> shared supabase client
  -> .from('conversations' | 'messages')
  -> select/insert/update/delete
  -> Supabase PostgreSQL
```

`conversationRepository` là nơi duy nhất của module conversation query bảng `conversations`. `messageRepository` query bảng `messages`; riêng `findConversationById` đọc `conversations` để bảo vệ history endpoint. Query trả `{ data, error }`; repository throw Supabase error và trả data đã type bằng `database.types.ts`.

Chat persistence sequence:

```text
read conversation
-> read recent non-empty messages
-> insert user(completed)
-> insert assistant('', processing)
-> stream OpenAI (no per-delta DB writes)
-> update assistant(completed + full content) OR update assistant(failed)
```

Không có auth middleware/RLS user context trong graph. Shared client dùng secret key quyền cao, nên authorization hiện không được database tự áp theo user; đúng như source of truth cảnh báo, quyền truy cập phải do backend kiểm tra khi auth được triển khai.

## 8. Architecture drift và rủi ro quan sát được

Các mục dưới đây là phát hiện, không phải thay đổi đề xuất hay business rule mới:

1. `chatRoutes` được mount hai lần, tạo thêm alias `/api/v1/chat` và `/api/v1/retry/:id` ngoài hai endpoint được phê duyệt `/api/chat` và `/api/retry/:id` (`src/routes/index.ts:L9-L18`).
2. `getRecentMessagesForRetry` chưa có `.neq('content', '')`; retry context có thể nhận message content rỗng, khác mô tả source of truth yêu cầu context chỉ gồm message có nội dung (`message.repository.ts:L69-L86`).
3. `console.log(context)` trong retry có thể ghi toàn bộ nội dung chat ra stdout, xung đột quy tắc không log chat content (`chat.service.ts:L170`).
4. `package.json` còn `prisma`, `@prisma/client`, `db:generate` và `db:pull`, trong khi data access thực tế dùng Supabase SDK và source of truth không chọn ORM.
5. `message.controller.ts` và `message.service.ts` còn hàm `createMessage` rỗng, chưa được route sử dụng; đây là dead/placeholder code chứ không phải flow API hiện hành.
6. Tài liệu cũ trong `BACKEND_ARCHITECTURE_PLAN.md` vẫn mô tả `server.ts`, `pg` và một số lifecycle đã bị override bởi hướng dẫn mới. Code thực tế theo `app.ts` + Supabase admin SDK.
7. Hướng dẫn repository nói logger/custom 404/error implementation đã được gỡ, nhưng source hiện vẫn chứa và mount các implementation này. Báo cáo xem source hiện tại là trạng thái quan sát được và không tự hòa giải conflict.
8. Health route thực tế là `/api/v1/health`, không phải `/health` độc lập như phần plan cũ mô tả.

## 9. Kết luận

Backend hiện có ranh giới module tương đối rõ, dependency flow chủ yếu một chiều và chat orchestration giữ database access trong table-owned repositories. Chat streaming dùng SSE đúng mô hình “persist state trước/sau stream, không ghi từng delta”, OpenAI được cô lập trong adapter, và Supabase admin client được dùng chung phía server.

Các điểm cần được xem xét ở tác vụ riêng nếu người dùng muốn thay đổi là duplicate chat mounts, retry context filtering, log chat content, dependency Prisma không dùng, placeholder message functions và drift giữa tài liệu/hướng dẫn với source. Tác vụ Graphify này không sửa bất kỳ điểm nào.
