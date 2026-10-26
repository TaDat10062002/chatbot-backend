# Backend Chatbot API — Architecture & Implementation Plan

> Stack: **Node.js + Express 5 + TypeScript + PostgreSQL (Supabase) + Zod + Winston**
>
> Trạng thái hiện tại: **Chỉ xây dựng nền tảng/kiến trúc Backend. Không implement nghiệp vụ chatbot.**

---

# 1. Mục tiêu

Khởi tạo một Backend API có cấu trúc rõ ràng, dễ đọc, dễ mở rộng và phù hợp để AI/Codex tiếp tục phát triển.

Backend cần chuẩn bị sẵn:

- ExpressJS + TypeScript.
- PostgreSQL được host trên Supabase.
- Kết nối PostgreSQL bằng `pg`.
- Zod để validate:
  - environment variables;
  - request body;
  - params;
  - query.
- Winston để quản lý log.
- Log rotation để tránh file log tăng vô hạn.
- Error handling middleware dùng chung toàn dự án.
- Request ID để trace lỗi.
- Graceful shutdown.
- Health check API.
- Cấu trúc module để sau này thêm:
  - auth;
  - conversations;
  - messages;
  - chatbot;
  - AI providers.
- Không implement logic chatbot ở giai đoạn này.

---

# 2. Nguyên tắc thiết kế

Ưu tiên theo thứ tự:

1. Đơn giản.
2. Dễ đọc.
3. Dễ debug.
4. Dễ mở rộng.
5. Type-safe.
6. Không over-engineering.

Code phải dễ hiểu cho cả:

- developer;
- Codex/AI coding agent.

Không sử dụng abstraction nếu abstraction đó chưa giải quyết vấn đề thực tế.

---

# 3. Những thứ KHÔNG làm ở giai đoạn này

Không implement:

- OpenAI/Gemini/chatbot logic.
- Streaming response.
- Conversation logic.
- Message logic.
- Prompt management.
- Retry AI.
- Queue.
- Redis.
- WebSocket.
- Event Bus.
- Microservice.
- Dependency Injection framework.
- Generic Repository.
- Base Controller.
- ORM.
- CQRS.
- Domain Driven Design đầy đủ.

Không tạo abstraction trước khi thực sự cần.

---

# 4. Architecture được chọn

Sử dụng:

**Modular Monolith + Feature-based Modules + Layered Architecture nhẹ**

Luồng request tương lai:

```text
HTTP Request
     ↓
Middleware
     ↓
Route
     ↓
Validation
     ↓
Controller
     ↓
Service
     ↓
Repository
     ↓
PostgreSQL
```

Trong đó:

```text
Route
```

Chỉ định nghĩa endpoint và middleware.

```text
Controller
```

Xử lý HTTP:

- lấy request;
- gọi service;
- trả response.

Không chứa business logic.

```text
Service
```

Chứa business logic.

```text
Repository
```

Chỉ chịu trách nhiệm truy cập database.

```text
Schema
```

Chứa Zod schema cho input của module.

---

# 5. Vì sao không dùng Clean Architecture đầy đủ?

Dự án hiện tại chưa đủ lớn để cần:

```text
domain/
application/
use-cases/
entities/
ports/
adapters/
interfaces/
```

Cấu trúc đó có giá trị cho dự án lớn nhưng ở giai đoạn hiện tại sẽ:

- tạo nhiều file;
- tăng abstraction;
- khiến developer khó theo dõi;
- khiến AI phải đọc nhiều context;
- làm những thay đổi nhỏ trở nên phức tạp.

Kiến trúc hiện tại vẫn giữ separation of concerns nhưng đơn giản hơn.

Khi hệ thống lớn lên có thể refactor dần mà không cần viết lại toàn bộ.

---

# 6. Database strategy

Database:

```text
PostgreSQL
    ↓
Supabase
```

Supabase chịu trách nhiệm host PostgreSQL.

Backend sử dụng:

```text
pg
```

và:

```text
Pool
```

để truy cập database.

Không bắt buộc sử dụng Supabase Data API cho database CRUD.

## Lý do

Backend Express là server riêng và cần truy cập PostgreSQL trực tiếp.

Dùng `pg` giúp:

- viết SQL trực tiếp;
- dễ hiểu;
- transaction rõ ràng;
- không phụ thuộc Data API;
- phù hợp repository layer;
- tận dụng PostgreSQL đầy đủ.

Supabase vẫn có thể được dùng sau này cho:

- Supabase Auth;
- Realtime;
- Storage;
- RLS.

Nếu cần các dịch vụ đó thì thêm `@supabase/supabase-js` riêng.

Không bắt buộc cài `supabase-js` chỉ để query database.

---

# 7. PostgreSQL connection strategy

Environment variable chính:

```text
DATABASE_URL
```

Backend sử dụng một PostgreSQL connection pool dùng chung toàn application.

Không tạo connection mới cho mỗi request.

Ví dụ kiến trúc:

```text
Application
     ↓
Postgres Pool
     ↓
Supabase PostgreSQL
```

Database client nằm tại:

```text
src/infrastructure/database/
```

Không đặt database connection trong:

```text
controller
service
route
```

Repository mới là layer được phép thực hiện query.

---

# 8. Lưu ý Supabase RLS

Nếu backend kết nối PostgreSQL trực tiếp bằng database credentials có quyền cao thì không nên mặc định cho rằng Supabase RLS đang bảo vệ mọi query.

Sau này khi triển khai authentication phải quyết định rõ một trong hai chiến lược:

### Strategy A — Backend authorization

```text
Frontend
   ↓ access token
Express
   ↓
Auth middleware
   ↓
Service authorization
   ↓
Repository
   ↓
Postgres
```

Backend chịu trách nhiệm đảm bảo user chỉ truy cập resource thuộc về user đó.

### Strategy B — Supabase RLS

Dùng user JWT với Supabase Data API/client để PostgreSQL RLS áp dụng theo user.

Không trộn hai chiến lược một cách không rõ ràng.

**Chưa implement auth/RLS trong phase hiện tại.**

---

# 9. Cấu trúc thư mục đề xuất

```text
project/
│
├── src/
│   │
│   ├── app.ts
│   ├── server.ts
│   │
│   ├── config/
│   │   └── env.ts
│   │
│   ├── infrastructure/
│   │   ├── database/
│   │   │   └── postgres.ts
│   │   │
│   │   └── logger/
│   │       └── logger.ts
│   │
│   ├── shared/
│   │   ├── errors/
│   │   │   ├── app-error.ts
│   │   │   └── error-codes.ts
│   │   │
│   │   ├── middleware/
│   │   │   ├── error-handler.middleware.ts
│   │   │   ├── not-found.middleware.ts
│   │   │   ├── request-id.middleware.ts
│   │   │   └── validate.middleware.ts
│   │   │
│   │   └── types/
│   │       └── express.d.ts
│   │
│   ├── routes/
│   │   └── index.ts
│   │
│   └── modules/
│       │
│       └── health/
│           ├── health.controller.ts
│           └── health.routes.ts
│
├── tests/
│
├── logs/
│   └── .gitkeep
│
├── .env
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

---

# 10. Module structure tương lai

Khi bắt đầu viết business feature, mỗi feature tự quản lý file của nó.

Ví dụ:

```text
modules/
└── conversations/
    ├── conversation.routes.ts
    ├── conversation.controller.ts
    ├── conversation.service.ts
    ├── conversation.repository.ts
    ├── conversation.schema.ts
    └── conversation.types.ts
```

Không tạo:

```text
controllers/
services/
repositories/
```

ở root rồi bỏ tất cả feature vào chung.

Feature-based structure giúp AI/developer chỉ cần đọc một folder để hiểu feature đó.

---

# 11. app.ts và server.ts phải tách nhau

## app.ts

Chịu trách nhiệm cấu hình Express.

Ví dụ trách nhiệm:

```text
Express
↓
security middleware
↓
body parser
↓
request id
↓
routes
↓
404 middleware
↓
error middleware
```

Không gọi:

```text
app.listen()
```

trong `app.ts`.

---

## server.ts

Là entry point của application.

Chịu trách nhiệm:

- load environment;
- start HTTP server;
- database lifecycle;
- log application startup;
- graceful shutdown;
- process-level errors.

Luồng:

```text
server.ts
   ↓
validate environment
   ↓
initialize infrastructure
   ↓
start HTTP server
```

---

# 12. Middleware order

Middleware phải có thứ tự rõ ràng.

Đề xuất:

```text
helmet
↓
cors
↓
express.json
↓
requestIdMiddleware
↓
routes
↓
notFoundMiddleware
↓
errorHandlerMiddleware
```

`errorHandlerMiddleware` luôn nằm cuối cùng.

---

# 13. Express version

Sử dụng:

```text
Express 5
```

Không sử dụng Express 4 cho project mới.

Express 5 hỗ trợ async handler tốt hơn.

Ví dụ controller tương lai có thể:

```text
async controller()
    ↓
await service()
    ↓
service throws
    ↓
Express
    ↓
error middleware
```

Không cần tạo:

```text
asyncHandler(...)
```

cho tất cả controller chỉ để catch Promise rejection.

Không cần:

```text
try {
   ...
} catch (error) {
   next(error)
}
```

trong mọi controller.

Chỉ dùng `try/catch` khi thật sự cần xử lý hoặc transform error.

---

# 14. Error architecture

Toàn bộ application sử dụng một error pipeline:

```text
Error
  ↓
Express
  ↓
errorHandlerMiddleware
  ↓
normalize
  ↓
logger
  ↓
HTTP response
```

---

# 15. AppError

Tạo base error:

```text
AppError
```

AppError cần chứa conceptual fields:

```text
message
statusCode
code
isOperational
details?
cause?
```

Ý nghĩa:

### message

Thông báo có thể gửi về client nếu an toàn.

### statusCode

HTTP status.

Ví dụ:

```text
400
401
403
404
409
429
500
503
```

### code

Machine-readable error code.

Ví dụ:

```text
VALIDATION_ERROR
UNAUTHORIZED
FORBIDDEN
NOT_FOUND
CONFLICT
DATABASE_ERROR
INTERNAL_SERVER_ERROR
```

### isOperational

Phân biệt lỗi expected và programmer/system error.

Ví dụ:

```text
Validation error
Resource not found
Conflict
```

là operational error.

Trong khi:

```text
undefined access
unexpected exception
programming bug
```

không phải operational error.

---

# 16. Không tạo quá nhiều Error class

Không cần ngay lập tức tạo:

```text
ValidationError
AuthenticationError
AuthorizationError
NotFoundError
ConflictError
DatabaseError
ExternalServiceError
...
```

Chỉ cần:

```text
AppError
```

và `errorCode`.

Khi project lớn và một error type cần behavior riêng mới tạo subclass.

Mục tiêu là giữ code đơn giản.

---

# 17. HTTP error response chuẩn

Tất cả API error trả cùng format.

Ví dụ:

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

Validation error có thể thêm:

```json
{
  "details": []
}
```

Không trả trực tiếp:

```text
stack
SQL query
database credentials
API key
internal exception
```

cho client.

---

# 18. Error status chuẩn

Quy ước:

```text
400 BAD_REQUEST
```

Request sai.

```text
401 UNAUTHORIZED
```

Chưa authenticated hoặc token không hợp lệ.

```text
403 FORBIDDEN
```

Đã authenticated nhưng không có quyền.

```text
404 NOT_FOUND
```

Resource không tồn tại.

```text
409 CONFLICT
```

Resource conflict.

Ví dụ duplicate unique value.

```text
422
```

Không cần dùng ở giai đoạn đầu.

Validation thống nhất sử dụng `400`.

```text
429 TOO_MANY_REQUESTS
```

Dùng khi triển khai rate limit.

```text
500 INTERNAL_SERVER_ERROR
```

Unexpected application error.

```text
502 BAD_GATEWAY
```

Có thể dùng sau này khi AI provider trả lỗi không hợp lệ.

```text
503 SERVICE_UNAVAILABLE
```

Database/provider/service tạm thời unavailable.

---

# 19. Zod strategy

Zod có hai nhiệm vụ chính.

## Environment validation

File:

```text
src/config/env.ts
```

Validate environment ngay khi application start.

Các biến ban đầu:

```text
NODE_ENV
PORT
DATABASE_URL
LOG_LEVEL
LOG_DIR
CORS_ORIGIN
```

Nếu env không hợp lệ:

```text
Application phải fail fast.
```

Không để application start rồi mới phát hiện thiếu database URL khi có request.

---

# 20. Request validation

Tạo middleware:

```text
validate.middleware.ts
```

Sau này module có thể khai báo:

```text
body
params
query
```

schema riêng.

Ví dụ architecture:

```text
Route
 ↓
Zod validation
 ↓
Controller
```

Controller không cần tự kiểm tra:

```text
if (!body.xxx)
```

nhiều lần.

---

# 21. Winston logging strategy

Logging cần hữu ích nhưng không được log tất cả mọi thứ.

Mục tiêu:

- debug production error;
- trace request;
- biết application lifecycle;
- biết database lỗi;
- biết external provider lỗi;
- không tạo log noise;
- không lưu dữ liệu nhạy cảm.

---

# 22. Log levels sử dụng

Chỉ sử dụng chủ yếu:

```text
error
warn
info
debug
```

## error

Dùng cho lỗi server cần điều tra.

Ví dụ:

```text
HTTP 5xx
database connection failure
database unexpected error
external service unavailable
uncaught exception
unhandled rejection
application startup failure
```

## warn

Dùng cho sự kiện bất thường nhưng application vẫn hoạt động.

Ví dụ:

```text
authentication failure
authorization denied
deprecated configuration
retryable external service issue
slow request
```

Không biến mọi HTTP 4xx thành `error`.

## info

Dùng cho lifecycle quan trọng.

Ví dụ:

```text
server started
server stopped
database connected
graceful shutdown
```

Không dùng info để spam toàn bộ internal operations.

## debug

Chỉ phục vụ development/debug.

Production mặc định không bật debug.

---

# 23. Những lỗi KHÔNG cần ghi vào error.log

Không ghi `error` cho:

```text
400 validation error
404 route not found
normal user mistake
expected resource not found
```

Các lỗi này là expected behavior của API.

Nếu cần observability thì có thể ghi `debug` hoặc metric sau này.

Không làm `error.log` bị ngập bởi lỗi không quan trọng.

---

# 24. Những lỗi PHẢI ghi error.log

Ghi `error` cho:

```text
unexpected 500 error
database failure
startup failure
configuration failure
uncaughtException
unhandledRejection
AI provider failure trong tương lai
unexpected network error
```

---

# 25. Log folder

Development/local có:

```text
logs/
├── application-YYYY-MM-DD.log
└── error-YYYY-MM-DD.log
```

`application` chứa:

```text
info
warn
error
```

`error` chỉ chứa:

```text
error
```

Không cần tạo:

```text
debug.log
validation.log
database.log
auth.log
chat.log
```

ở thời điểm hiện tại.

Quá nhiều file log khiến việc debug khó hơn.

---

# 26. Log rotation

Không để:

```text
logs/application.log
```

tăng vô hạn.

Sử dụng:

```text
winston-daily-rotate-file
```

Thiết lập retention phù hợp.

Khởi đầu có thể dùng:

```text
14 days
```

hoặc:

```text
30 days
```

Không commit runtime logs vào Git.

`.gitignore`:

```text
logs/*
!logs/.gitkeep
```

---

# 27. Production logging note

File logging chỉ phù hợp nếu server có persistent disk.

Nếu deploy trên:

```text
Docker platform
serverless
Kubernetes
cloud runtime
```

không nên xem local log files là nguồn log duy nhất.

Production nên ưu tiên:

```text
stdout / stderr
```

và để platform thu thập log.

Winston vẫn được sử dụng nhưng transport có thể thay đổi tùy môi trường.

---

# 28. Không log dữ liệu nhạy cảm

Tuyệt đối không log:

```text
Authorization header
JWT
cookies
password
database password
Supabase secret key
OpenAI API key
full request body
full response body
```

Đặc biệt với chatbot:

**Không log nội dung message người dùng mặc định.**

Chat content có thể:

- dài;
- chứa thông tin cá nhân;
- chứa secret;
- làm log file tăng rất nhanh.

Nếu sau này cần debugging prompt thì phải thiết kế riêng và có cơ chế redact.

---

# 29. Metadata nên có trong error log

Khi có request error:

```text
timestamp
level
message
requestId
method
path
statusCode
errorCode
stack
environment
```

Nếu có user sau này:

```text
userId
```

có thể được thêm nếu an toàn.

Không cần log toàn bộ user object.

---

# 30. Request ID

Tạo:

```text
request-id.middleware.ts
```

Mỗi HTTP request có:

```text
requestId
```

Có thể lấy từ:

```text
x-request-id
```

nếu upstream gửi.

Nếu không có thì generate:

```text
crypto.randomUUID()
```

Response gửi lại:

```text
X-Request-Id
```

Mọi log liên quan request đó phải có cùng `requestId`.

Ví dụ:

```text
Frontend reports:

requestId = abc-123
```

Backend có thể tìm log theo:

```text
abc-123
```

Đây là cơ chế trace đơn giản nhưng rất hữu ích.

---

# 31. Error middleware responsibility

`error-handler.middleware.ts` chịu trách nhiệm:

1. nhận error;
2. phân loại known/unknown error;
3. chọn statusCode;
4. chọn errorCode;
5. log nếu cần;
6. tạo response chuẩn;
7. không leak internal details.

Pseudo flow:

```text
error
 ↓
ZodError?
 ├─ yes → 400 VALIDATION_ERROR
 ↓ no
AppError?
 ├─ yes → use AppError information
 ↓ no
Unexpected Error
 ↓
500 INTERNAL_SERVER_ERROR
 ↓
log error
```

Không để controller tự format lỗi.

---

# 32. 404 middleware

Route không tồn tại:

```text
not-found.middleware.ts
```

trả:

```text
404
```

với format error chuẩn.

404 không phải server error.

Không log vào `error.log`.

---

# 33. Process-level error handling

`server.ts` xử lý:

```text
uncaughtException
unhandledRejection
SIGTERM
SIGINT
```

Đối với lỗi không recover được:

```text
log error
↓
stop accepting request
↓
close HTTP server
↓
close PostgreSQL pool
↓
exit process
```

Không cố giữ process sống sau một unknown fatal application error.

---

# 34. Graceful shutdown

Khi nhận:

```text
SIGTERM
SIGINT
```

thực hiện:

```text
Receive signal
    ↓
Stop HTTP server
    ↓
Wait current request
    ↓
Close PostgreSQL pool
    ↓
Flush logger if necessary
    ↓
Exit
```

Mục tiêu tránh:

- request bị cắt giữa chừng;
- database connection bị bỏ;
- log cuối cùng bị mất.

---

# 35. Health API

Được phép implement một endpoint infrastructure:

```text
GET /health
```

Response đơn giản:

```json
{
  "status": "ok"
}
```

Có thể thêm:

```text
GET /ready
```

để kiểm tra database readiness.

Nhưng giữ đơn giản trong phase đầu.

Health endpoint không phải chatbot business logic.

---

# 36. API versioning

Business API tương lai sử dụng:

```text
/api/v1
```

Ví dụ:

```text
/api/v1/conversations
/api/v1/messages
/api/v1/chat
```

Infrastructure route có thể giữ:

```text
/health
```

không cần version.

---

# 37. Routes aggregator

File:

```text
src/routes/index.ts
```

chỉ chịu trách nhiệm mount modules.

Ví dụ tương lai:

```text
/api/v1
   ├── auth
   ├── conversations
   ├── messages
   └── chat
```

Không viết logic trong root router.

---

# 38. Security middleware

Skeleton nên chuẩn bị:

```text
helmet
cors
express.json
```

Giới hạn JSON body.

Không để body size unlimited.

Ví dụ ban đầu:

```text
1mb
```

Khi chatbot cần upload/file thì xử lý bằng endpoint riêng sau.

---

# 39. Dependency đề xuất

Runtime:

```text
express
pg
zod
winston
winston-daily-rotate-file
dotenv
helmet
cors
```

Development:

```text
typescript
tsx
@types/node
@types/express
@types/pg
@types/cors
```

Có thể thêm sau:

```text
vitest
supertest
```

cho testing.

---

# 40. Không dùng ORM ở phase này

Không thêm:

```text
Prisma
Drizzle
TypeORM
Sequelize
```

trừ khi có yêu cầu riêng.

Hiện tại:

```text
PostgreSQL + pg + Repository
```

đủ đơn giản.

Nếu database schema/query trở nên lớn và cần type-safe query builder thì có thể đánh giá Drizzle sau.

Không thêm dependency trước khi có nhu cầu.

---

# 41. Environment structure

`.env.example` cần document những biến cần thiết:

```text
NODE_ENV=
PORT=

DATABASE_URL=

LOG_LEVEL=
LOG_DIR=

CORS_ORIGIN=
```

Không commit:

```text
.env
```

Không hardcode secrets trong source code.

---

# 42. TypeScript rules

Ưu tiên TypeScript strict.

Không dùng:

```text
any
```

nếu có thể tránh.

Nhưng cũng không tạo generic/type phức tạp chỉ để đạt type perfection.

Ưu tiên type đơn giản và dễ đọc.

---

# 43. Naming convention

Files:

```text
kebab-case
```

Ví dụ:

```text
error-handler.middleware.ts
request-id.middleware.ts
conversation.service.ts
```

Classes:

```text
PascalCase
```

Functions/variables:

```text
camelCase
```

Constants:

```text
UPPER_SNAKE_CASE
```

---

# 44. Controller rules

Controller tương lai chỉ nên:

```text
read validated request
↓
call service
↓
return response
```

Không:

- query database;
- gọi OpenAI trực tiếp;
- chứa business rule;
- chứa SQL;
- chứa nhiều try/catch.

---

# 45. Service rules

Service tương lai:

- chứa use-case/business logic;
- gọi repository;
- gọi external provider abstraction khi cần;
- throw AppError khi gặp expected domain/application error.

Service không biết về:

```text
Express Request
Express Response
```

---

# 46. Repository rules

Repository:

- truy cập PostgreSQL;
- chứa SQL/query;
- trả dữ liệu cho service.

Repository không:

- trả Express response;
- xử lý HTTP status;
- chứa controller logic.

Không tạo một GenericRepository chung.

Repository nên cụ thể theo feature.

---

# 47. External AI provider tương lai

Không implement ở phase hiện tại.

Nhưng kiến trúc tương lai nên có dạng:

```text
modules/chat/
    ↓
chat.service
    ↓
AI Provider interface
    ↓
OpenAI / Gemini adapter
```

Không gọi SDK OpenAI trực tiếp từ controller.

Việc này giúp sau này:

- đổi model;
- retry;
- fallback;
- test;
- streaming;

dễ hơn.

---

# 48. Testing strategy tương lai

Test pyramid đơn giản:

```text
Unit
↓
Service tests

Integration
↓
Repository + PostgreSQL

HTTP
↓
Route + middleware + Supertest
```

Ở phase skeleton chỉ cần test các infrastructure quan trọng nếu triển khai test:

```text
GET /health
404 response
Zod validation
AppError handling
unexpected 500
```

Không cần test những wrapper quá nhỏ.

---

# 49. Implementation phases

Codex phải thực hiện theo thứ tự.

## Phase 1 — Bootstrap

Thiết lập:

```text
package.json
TypeScript
tsx
Express 5
.env
.env.example
.gitignore
```

Xác nhận:

```text
npm run dev
```

có thể start server.

---

## Phase 2 — Environment configuration

Tạo:

```text
src/config/env.ts
```

Sử dụng Zod validate environment.

Application fail fast nếu configuration không hợp lệ.

---

## Phase 3 — Logger

Tạo:

```text
src/infrastructure/logger/logger.ts
```

Thiết lập:

```text
console transport
application log
error log
rotation
production/dev formatting
```

Không log sensitive data.

---

## Phase 4 — Database

Tạo:

```text
src/infrastructure/database/postgres.ts
```

Tạo PostgreSQL Pool.

Không query business data.

Chỉ chuẩn bị:

```text
pool
connect lifecycle
disconnect lifecycle
```

---

## Phase 5 — Core errors

Tạo:

```text
src/shared/errors/app-error.ts
src/shared/errors/error-codes.ts
```

Giữ implementation đơn giản.

---

## Phase 6 — Middleware

Tạo:

```text
request-id.middleware.ts
validate.middleware.ts
not-found.middleware.ts
error-handler.middleware.ts
```

Đảm bảo toàn application sử dụng chung error pipeline.

---

## Phase 7 — Express app

Tạo:

```text
src/app.ts
```

Mount middleware đúng thứ tự.

---

## Phase 8 — Routes

Tạo:

```text
src/routes/index.ts
```

và:

```text
src/modules/health/
```

Chỉ implement health endpoint.

---

## Phase 9 — Server lifecycle

Tạo:

```text
src/server.ts
```

Xử lý:

```text
startup
shutdown
SIGINT
SIGTERM
uncaughtException
unhandledRejection
database pool close
```

---

## Phase 10 — Documentation

README phải có:

```text
requirements
installation
environment variables
development command
build command
production command
folder architecture
logging overview
error handling overview
```

---

# 50. Definition of Done

Skeleton được xem là hoàn thành khi:

- TypeScript strict compile thành công.
- Express server start thành công.
- Env được Zod validate.
- PostgreSQL Pool được cấu hình.
- Winston hoạt động.
- Log rotation hoạt động.
- `logs/` không commit runtime logs.
- Request ID hoạt động.
- Error middleware hoạt động.
- 404 có response chuẩn.
- Unexpected error trả 500 mà không leak stack.
- Development có stack trong logger.
- Production không gửi stack cho client.
- Graceful shutdown close server và PostgreSQL pool.
- `/health` hoạt động.
- Không có chatbot business logic.
- Không có ORM.
- Không có unnecessary abstraction.
- Không có `any` không cần thiết.
- Không dùng `console.log` thay cho logger.

---

# 51. Quy tắc dành cho Codex

## Quan trọng

Không tự ý mở rộng scope.

Nếu chưa được yêu cầu, KHÔNG thêm:

```text
Redis
Docker
Prisma
Drizzle
JWT implementation
Supabase Auth implementation
OpenAI
Gemini
Socket.IO
WebSocket
Queue
BullMQ
Kafka
RabbitMQ
Swagger
GraphQL
Microservice
```

Không tạo architecture chỉ vì "có thể cần trong tương lai".

---

# 52. Code style dành cho Codex

Ưu tiên:

```ts
simple > clever
explicit > magic
small file > giant file
feature-local > global abstraction
```

Mỗi file phải có trách nhiệm rõ ràng.

Không tạo helper nếu chỉ được dùng một lần và không làm code rõ hơn.

Không tạo generic nếu generic không mang lại giá trị thực tế.

Không thêm comment giải thích code hiển nhiên.

Comment chỉ dùng để giải thích:

- lý do;
- constraint;
- quyết định kiến trúc.

---

# 53. Architecture rule quan trọng nhất

Luồng dependency tương lai:

```text
Route
  ↓
Controller
  ↓
Service
  ↓
Repository
  ↓
Database
```

Không đi ngược lại.

Ví dụ sai:

```text
Repository → Controller
Service → Express Response
Controller → PostgreSQL
Route → PostgreSQL
```

---

# 54. Kết luận kiến trúc

Backend ban đầu sẽ có ba khu vực chính:

```text
modules/
```

Feature/business code.

```text
shared/
```

Code dùng chung cho HTTP/error/validation.

```text
infrastructure/
```

External infrastructure như:

```text
PostgreSQL
Logger
AI providers sau này
```

Tổng thể:

```text
src/

├── modules/
│      business features
│
├── shared/
│      reusable application utilities
│
├── infrastructure/
│      database / logging / external services
│
├── config/
│      environment configuration
│
├── routes/
│      root routing
│
├── app.ts
│
└── server.ts
```

Đây là kiến trúc mặc định cho project này cho đến khi có lý do thực tế để thay đổi.

---

# 55. Instruction cho Codex ở bước hiện tại

**BƯỚC HIỆN TẠI: PLAN ONLY.**

Trước khi viết code:

1. Đọc toàn bộ tài liệu này.
2. Kiểm tra project hiện tại nếu project đã tồn tại.
3. So sánh project hiện tại với architecture trong tài liệu.
4. Liệt kê file cần:
   - tạo;
   - sửa;
   - giữ nguyên.
5. Liệt kê dependencies cần cài.
6. Đưa ra implementation order theo Phase 1 → Phase 10.
7. Chỉ ra bất kỳ conflict nào với code hiện tại.
8. Không implement chatbot logic.
9. Không thêm technology ngoài scope.
10. Không bắt đầu implementation cho đến khi được yêu cầu.

Sau khi plan được duyệt mới bắt đầu implementation từng phase.