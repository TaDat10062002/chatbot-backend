# Backend Chatbot API — Architecture Source of Truth

> Stack nền tảng: **Node.js + Express 5 + TypeScript + PostgreSQL (Supabase) + Zod + Winston**
>
> Phạm vi hiện tại: **xây dựng backend foundation/architecture; không tự triển khai nghiệp vụ chatbot.**

Tài liệu này là source of truth cho kiến trúc, cấu trúc, công nghệ, phạm vi và thứ tự triển khai backend. Không tự thay đổi các quyết định dưới đây khi chưa có yêu cầu rõ ràng.

## 1. Mục tiêu và nguyên tắc

Xây dựng backend rõ ràng, dễ đọc, dễ debug, dễ mở rộng và phù hợp cho cả developer lẫn AI coding agent.

Thứ tự ưu tiên:

1. Đơn giản.
2. Dễ đọc và debug.
3. Dễ mở rộng.
4. Type-safe.
5. Không over-engineering.

Nguyên tắc chung:

- Chỉ tạo abstraction khi giải quyết nhu cầu thực tế.
- Không tự mở rộng scope hoặc thêm công nghệ để “dùng sau”.
- Không tự thêm, xóa, diễn giải lại hoặc thay đổi backend business rule.
- OpenAI/chat integration chỉ triển khai theo các ngoại lệ đã được duyệt tại mục 13; chưa triển khai auth/RLS, upload hoặc tính năng ngoài phạm vi đã ghi.
- Không dùng microservice, event bus, queue, Redis, WebSocket, DI framework, Generic Repository, Base Controller, CQRS, DDD đầy đủ hoặc ORM ở giai đoạn này.

## 2. Kiến trúc

Sử dụng **Modular Monolith + Feature-based Modules + Layered Architecture nhẹ**.

```text
HTTP Request
  → Middleware
  → Route
  → Validation
  → Controller
  → Service
  → Repository
  → PostgreSQL
```

| Layer | Trách nhiệm | Không được làm |
|---|---|---|
| Route | Khai báo endpoint và middleware | Chứa business logic hoặc query database |
| Schema | Zod schema cho body, params, query | Xử lý HTTP hoặc truy cập database |
| Controller | Đọc input đã validate, gọi service, trả response | Chứa business rule, SQL hoặc gọi AI SDK trực tiếp |
| Service | Use case và business logic | Phụ thuộc `Express Request/Response` |
| Repository | Query database và trả dữ liệu cho service | Xử lý HTTP hoặc gọi controller |

Dependency chỉ đi theo một chiều:

```text
Route → Controller → Service → Repository → Database
```

Không dùng Clean Architecture đầy đủ khi dự án chưa đủ lớn. OpenAI nằm trong `src/services/openai.service.ts` như integration adapter, được gọi từ service của module và không được gọi trực tiếp từ controller.

## 3. Cấu trúc dự án

```text
src/
├── app.ts
├── database.types.ts
├── config/
│   └── env.ts
├── infrastructure/
│   ├── database/
│   │   └── supabase.ts
│   ├── logger/
│   │   └── logger.ts
│   └── swagger/
│       ├── openapi.ts
│       └── swagger.ts
├── modules/
│   ├── conversations/
│   │   ├── conversations.controller.ts
│   │   ├── conversations.repository.ts
│   │   ├── conversations.route.ts
│   │   └── conversations.service.ts
│   ├── health/
│   │   ├── health.controller.ts
│   │   └── health.routes.ts
│   └── messages/
│       ├── message.controller.ts
│       ├── message.repository.ts
│       ├── message.service.ts
│       └── messages.route.ts
├── routes/
│   └── index.ts
├── services/
│   ├── README.md
│   └── openai.service.ts
├── shared/
│   ├── errors/
│   │   ├── app-error.ts
│   │   ├── error-codes.ts
│   │   └── is-pg-error.ts
│   ├── middleware/
│   │   ├── error-middleware.ts
│   │   ├── not-found.middleware.ts
│   │   ├── request-id.middleware.ts
│   │   └── validate.middleware.ts
│   └── types/
│       └── express.d.ts
├── types/
│   └── conversations.ts
├── utils/
│   └── cursor.ts
└── validation/
    ├── conversations.schema.ts
    └── message.schema.ts

tests/
logs/
└── .gitkeep
```

Mỗi business feature tự quản lý các file `route`, `controller`, `service` và `repository` trong `src/modules/<feature>/`; schema hiện được đặt theo feature trong `src/validation/`. Không gom toàn bộ controller/service/repository của nhiều feature vào các thư mục root dùng chung. Module `messages` sở hữu API lấy lịch sử `GET /api/v1/conversation/:id/messages`, bao gồm route, controller, service, repository và schema phân trang; module `conversations` chỉ cung cấp các API thao tác conversation.

Quy ước đặt tên:

- File: `kebab-case`.
- Class: `PascalCase`.
- Function/variable: `camelCase`.
- Constant: `UPPER_SNAKE_CASE`.

## 4. Express và request lifecycle

- Dùng Express 5; async controller có thể throw/reject trực tiếp về error middleware.
- Không bọc mọi controller bằng `asyncHandler` hoặc `try/catch` nếu không cần transform error.
- `app.ts` chỉ cấu hình Express; không gọi `listen()`.
- `server.ts` là entry point, quản lý env, infrastructure, HTTP server, process errors và graceful shutdown.
- `src/routes/index.ts` chỉ mount module routes, không chứa logic.
- Business API dùng prefix `/api/v1`; infrastructure route như `/health` không cần version.

Thứ tự middleware:

```text
helmet
→ cors
→ express.json (giới hạn ban đầu 1 MB)
→ requestIdMiddleware
→ routes
→ notFoundMiddleware
→ errorHandlerMiddleware
```

Zod validate environment khi startup và validate `body`, `params`, `query` trước controller. Cấu hình sai phải fail fast.

## 5. Database và authorization

- PostgreSQL được host trên Supabase.
- Backend kết nối trực tiếp bằng `pg`, `Pool` và `DATABASE_URL`.
- Toàn application dùng chung một pool; không tạo connection cho từng request.
- Database client nằm trong `src/infrastructure/database/`; chỉ repository được query database.
- Không dùng ORM. Chỉ đánh giá query builder/ORM khi có nhu cầu thực tế và yêu cầu riêng.

Khi triển khai authentication, phải chọn rõ một chiến lược:

1. **Backend authorization:** middleware/service kiểm tra user chỉ truy cập resource được phép.
2. **Supabase RLS:** dùng user JWT qua Supabase Data API/client để RLS áp dụng theo user.

Không trộn hai chiến lược mơ hồ. Kết nối trực tiếp bằng credential quyền cao không đồng nghĩa query đang được RLS bảo vệ.

## 6. Error handling và request ID

Toàn application dùng một error pipeline:

```text
Error → errorHandlerMiddleware → normalize → log nếu cần → HTTP response
```

`AppError` là base error duy nhất ở giai đoạn đầu, gồm:

```text
message
statusCode
code
isOperational
details?
cause?
```

Không tạo nhiều error subclass nếu chưa cần behavior riêng.

Error response chuẩn:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data"
  },
  "requestId": "..."
}
```

- Validation dùng `400`; không cần `422` ở giai đoạn đầu.
- Dùng đúng ngữ nghĩa `401`, `403`, `404`, `409`, `429`, `500`, `502`, `503`.
- `ZodError` → `400 VALIDATION_ERROR`.
- Known `AppError` → dùng status/code an toàn đã định nghĩa.
- Unknown error → `500 INTERNAL_SERVER_ERROR` và phải log.
- Không trả stack, SQL, credential, API key hoặc internal exception cho client.
- 404 là expected API behavior, không ghi vào `error.log`.

Mỗi request phải có `requestId`: nhận từ `x-request-id` nếu có, nếu không thì tạo bằng `crypto.randomUUID()`. Response trả lại `X-Request-Id`; mọi log liên quan phải dùng cùng ID.

## 7. Logging và bảo mật dữ liệu

Dùng Winston với các level chính:

- `error`: 5xx, database/startup/configuration failure, uncaught exception, unhandled rejection, unexpected network/provider error.
- `warn`: sự kiện bất thường nhưng application vẫn chạy.
- `info`: lifecycle quan trọng như start, stop, database connected, graceful shutdown.
- `debug`: chỉ phục vụ development; production mặc định tắt.

Development/local:

```text
logs/
├── application-YYYY-MM-DD.log  # info, warn, error
└── error-YYYY-MM-DD.log        # chỉ error
```

- Dùng `winston-daily-rotate-file`, retention ban đầu 14–30 ngày.
- Không commit runtime logs; giữ `logs/.gitkeep`.
- Production ưu tiên `stdout/stderr`; không phụ thuộc local file nếu runtime không có persistent disk.
- Error log nên có: timestamp, level, message, requestId, method, path, statusCode, errorCode, stack và environment.

Tuyệt đối không log Authorization header, JWT, cookies, password, database password, secret/API key, full request/response body hoặc nội dung chat của người dùng. Nếu cần debug prompt sau này phải có thiết kế và cơ chế redact riêng.

## 8. Environment và dependencies

`.env.example` phải mô tả:

```text
NODE_ENV=
PORT=
DATABASE_URL=
OPENAI_API_KEY=
OPENAI_MODEL=
LOG_LEVEL=
LOG_DIR=
CORS_ORIGIN=
```

Không commit `.env` và không hardcode secret.

Runtime dependencies:

```text
express pg zod winston winston-daily-rotate-file dotenv helmet cors openai
```

Development dependencies:

```text
typescript tsx @types/node @types/express @types/pg @types/cors
```

Testing có thể dùng `vitest` và `supertest` khi được triển khai.

## 9. TypeScript, code style và testing

- Bật TypeScript strict; tránh `any` nhưng không tạo generic/type phức tạp chỉ để đạt “type perfection”.
- Ưu tiên `simple > clever`, `explicit > magic`, `small file > giant file`, `feature-local > global abstraction`.
- Mỗi file có một trách nhiệm rõ ràng.
- Không tạo helper/generic nếu không làm code rõ hơn hoặc chưa có nhu cầu tái sử dụng thực tế.
- Comment chỉ giải thích lý do, constraint hoặc quyết định kiến trúc; không giải thích code hiển nhiên.

Test pyramid:

1. Unit test cho service/business logic.
2. Integration test cho repository + PostgreSQL.
3. HTTP test cho route/middleware bằng Supertest.

Foundation ưu tiên test `/health`, 404, Zod validation, `AppError` và unexpected 500. Không cần test wrapper quá nhỏ.

## 10. Thứ tự triển khai

1. **Bootstrap:** package, TypeScript, `tsx`, Express 5, env files, `.gitignore`.
2. **Environment:** `src/config/env.ts`, Zod validation và fail fast.
3. **Logger:** console/file transports, rotation, format theo environment.
4. **Database:** PostgreSQL Pool và connect/disconnect lifecycle; chưa query business data.
5. **Core errors:** `AppError` và error codes.
6. **Middleware:** request ID, validation, 404, error handler.
7. **Express app:** mount middleware đúng thứ tự.
8. **Routes:** root router và `/health`.
9. **Server lifecycle:** startup, shutdown, signals, fatal errors, đóng HTTP server và pool.
10. **Documentation:** cách cài đặt, env, commands, architecture, logging và error handling.

## 11. Definition of Done

Foundation hoàn thành khi:

- TypeScript strict compile thành công và server start được.
- Env được Zod validate và configuration sai fail fast.
- PostgreSQL Pool, Winston và log rotation hoạt động.
- Runtime logs không được commit.
- Request ID, validation, 404 và error pipeline hoạt động đúng.
- Unexpected error trả 500 mà không leak internal data; stack chỉ nằm trong logger phù hợp.
- Graceful shutdown đóng HTTP server và PostgreSQL pool.
- `/health` hoạt động.
- Không có chatbot business logic, ORM hoặc abstraction không cần thiết.
- Không có `any` không cần thiết và không dùng `console.log` thay logger.

## 12. Quy tắc làm việc cho AI/Codex

Trước mọi thay đổi:

1. Đọc toàn bộ tài liệu này.
2. Kiểm tra code hiện tại và so sánh với kiến trúc.
3. Trình bày kế hoạch gồm phạm vi, file tạo/sửa/giữ nguyên, dependency, thứ tự thực hiện, cách kiểm chứng, rủi ro và conflict.
4. Chỉ bắt đầu implementation sau khi đã trình bày kế hoạch và người dùng đã yêu cầu thực hiện.

Luôn tuân thủ:

- Không sửa backend business rule.
- Không implement chatbot/AI/auth hoặc feature ngoài yêu cầu.
- Không tự thêm Redis, Docker, ORM, JWT/Auth, AI provider khác, Socket.IO/WebSocket, queue, Kafka/RabbitMQ, Swagger, GraphQL hoặc microservice.
- Không tạo kiến trúc cho nhu cầu chưa tồn tại.
- Nếu code hiện tại hoặc yêu cầu conflict với tài liệu này, phải báo rõ và dừng trước khi thay đổi.

## 13. Ngoại lệ chat API đã được duyệt

Phần này ghi nhận yêu cầu chat và retry đã được duyệt, đồng thời ưu tiên hơn các mô tả phạm vi cũ phía trên có nội dung "chưa triển khai chatbot/streaming/retry AI".

- Cung cấp `POST /api/chat` và `POST /api/retry/:id`; cả hai endpoint trả SSE với các event `delta`, `done` và `error`.
- Endpoint nhận `{ conversationId, message: { role: "user", content } }`.
- Backend lấy tối đa 5 message gần nhất của conversation từ `messageRepository`, sắp xếp lại theo thời gian tăng dần và ghép message user mới để tạo context gửi OpenAI.
- Developer prompt được hardcode trong module backend theo prompt hiện tại của frontend.
- Module chat kiểm tra conversation, gọi `OpenAIService` và lưu user/assistant message qua Supabase repository.
- Theo yêu cầu bổ sung về status: user message được lưu với `completed`; assistant message được tạo trước khi gọi OpenAI với content rỗng và status `processing`. Trong lúc đọc stream, status giữ nguyên `processing`, không ghi database theo từng delta.
- Khi OpenAI hoàn tất và có nội dung hợp lệ, cập nhật cùng assistant message với nội dung và status `completed` trong một lần ghi, rồi mới phát SSE `done`. Khi mở/đọc stream lỗi, stream không hoàn tất, nội dung rỗng hoặc lưu kết quả lỗi, cố gắng cập nhật assistant message thành `failed`; không lưu nội dung trả lời dở. Nếu database không ghi được status lỗi, ghi log và vẫn trả lỗi chat ban đầu.
- Các message content rỗng không được đưa vào context gửi OpenAI; vẫn lấy tối đa 5 message gần nhất có nội dung. API lịch sử vẫn trả placeholder để client đọc status.
- Retry chỉ áp dụng cho assistant message có status `failed`. Message có status khác bị từ chối với `409`; message có `retry_time >= 3` bị từ chối theo lỗi giới hạn retry hiện tại.
- Retry không tạo thêm user/assistant message. Backend cập nhật lại chính assistant message sang `processing`, lấy tối đa 5 message gần nhất có nội dung làm context rồi mở OpenAI stream. Khi thành công hoặc thất bại, retry dùng chung lifecycle hoàn tất/lỗi và SSE handler với chat mới.
- Khi assistant message thất bại, content được giữ rỗng, liên kết `reply_to_message_id` được giữ theo user message và `retry_time` tăng theo rule hiện tại (`null` chuyển thành `0`, các lần lỗi tiếp theo tăng thêm `1`). Khi hoàn tất, content và status `completed` được ghi trong một lần update trước SSE `done`.
- Không triển khai stop, continue, auth/RLS hoặc upload trong phạm vi này.

```text
src/
├── modules/
│   └── chat/
│       ├── chat-prompt.ts
│       ├── chat.controller.ts
│       ├── chat.route.ts
│       └── chat.service.ts
└── validation/
    └── chat.schema.ts
```

Module `chat` không có repository riêng. `chat.service.ts` phối hợp
`conversationRepository` cho query bảng `conversations` và
`messageRepository` cho query bảng `messages`. Mỗi Supabase SDK query phải nằm
trong repository sở hữu bảng tương ứng.
