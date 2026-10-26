# Tổng quan dự án Chatbot Backend

> Cập nhật: **26/10/2026**.
> Mục đích: cung cấp context tổng thể cho developer/chatbot ở các phiên làm việc sau.
> Trạng thái: đã triển khai backend foundation theo plan; chưa có nghiệp vụ chatbot.

## 1. Nguồn yêu cầu và phạm vi

Plan gốc được lưu nguyên bản tại [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md). Yêu cầu tiếp theo của chủ dự án là **triển khai theo plan, không tự thêm tính năng/technology**, đồng thời lưu tài liệu tổng thể này.

Mục 55 của plan gốc ghi `PLAN ONLY` vì đó là trạng thái lúc viết plan. Yêu cầu triển khai sau đó đã cho phép thực hiện các phase. Không dùng trạng thái cũ này để hiểu nhầm dự án vẫn chưa được phép viết code.

Yêu cầu bổ sung sau triển khai: thêm thư mục service để chuẩn bị tích hợp các hệ thống bên thứ ba. Đã tạo `src/services/` với tài liệu về trách nhiệm của thư mục; chưa triển khai tích hợp cụ thể. Đây là thay đổi phạm vi được chủ dự án yêu cầu sau plan gốc.

Phạm vi đã triển khai:

- Express 5 + TypeScript strict; tách `app.ts`/`server.ts`.
- PostgreSQL được chuẩn bị để kết nối Supabase bằng một `pg.Pool` dùng chung.
- Zod validate env và input `body/params/query`.
- Winston console + application/error files + rotation.
- Request ID, AppError, error pipeline chung, chuẩn 404 và 500.
- Security middleware Helmet, CORS, JSON limit.
- Startup/fail fast, process errors, graceful shutdown.
- Endpoint duy nhất được định nghĩa cho production: `GET /health`.
- Tests hạ tầng và tài liệu vận hành.
- Thư mục `src/services/` dành cho tích hợp bên thứ ba theo yêu cầu bổ sung.

Không có auth, JWT, RLS implementation, conversations, messages, chatbot, AI SDK, streaming, queue, Redis, WebSocket, ORM, Docker, Swagger, GraphQL hoặc database schema/migrations. `src/services/` hiện chỉ có README; chưa tạo service/repository/provider cho các tính năng tương lai.

## 2. Stack và cách tổ chức

Kiến trúc: **Modular Monolith + Feature-based Modules + Layered Architecture nhẹ**.

Runtime dependencies: `express`, `pg`, `zod`, `winston`, `winston-daily-rotate-file`, `dotenv`, `helmet`, `cors`.

Development dependencies: `typescript`, `tsx`, `@types/node`, `@types/express`, `@types/pg`, `@types/cors`, `vitest`, `supertest`, `@types/supertest`. Phiên bản chính xác nằm trong `package-lock.json`; dùng `npm ci` để tái lập.

Node.js tối thiểu khai báo trong package: `22.12.0`; máy thực hiện kiểm chứng dùng `24.18.0`. Module system là ESM (`"type": "module"`), TypeScript dùng `NodeNext`, target `ES2022`. Import tương đối trong source TypeScript dùng đuôi `.js` để file build chạy trực tiếp bằng Node.

Các lớp nghiệp vụ sau này đi theo một chiều:

```text
Route → Validation → Controller → Service → Repository → PostgreSQL
```

- Route chỉ khai báo endpoint/middleware.
- Controller xử lý HTTP, đọc input đã validate và gọi service.
- Service chứa nghiệp vụ, không phụ thuộc Express Request/Response.
- Repository chứa SQL và truy cập pool, không xử lý response HTTP.
- Schema và types đặt trong chính module của feature.

Hiện tại health đơn giản nên chỉ có route/controller; không cần service/repository trung gian.

Tích hợp bên thứ ba được đặt tại `src/services/`. Service nghiệp vụ trong module gọi service tích hợp khi cần:

```text
Controller → modules/<feature>/*.service.ts → services/ → Hệ thống bên thứ ba
```

`src/services/` chứa phần giao tiếp API/SDK bên ngoài; business logic vẫn thuộc module. Chỉ thêm client, file hoặc dependency khi triển khai một tích hợp cụ thể. Chi tiết tại [src/services/README.md](src/services/README.md).

## 3. Cây thư mục thực tế

```text
backend/
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── config/
│   │   └── env.ts
│   ├── infrastructure/
│   │   ├── database/
│   │   │   └── postgres.ts
│   │   └── logger/
│   │       └── logger.ts
│   ├── shared/
│   │   ├── errors/
│   │   │   ├── app-error.ts
│   │   │   └── error-codes.ts
│   │   ├── middleware/
│   │   │   ├── error-handler.middleware.ts
│   │   │   ├── not-found.middleware.ts
│   │   │   ├── request-id.middleware.ts
│   │   │   └── validate.middleware.ts
│   │   └── types/
│   │       └── express.d.ts
│   ├── routes/
│   │   └── index.ts
│   ├── services/
│   │   └── README.md
│   └── modules/
│       └── health/
│           ├── health.controller.ts
│           └── health.routes.ts
├── tests/
│   ├── env.test.ts
│   ├── http.test.ts
│   ├── logger.test.ts
│   ├── server.test.ts
│   └── fixtures/server-process.mjs
├── logs/.gitkeep
├── .env                      # Local, không commit; DATABASE_URL chưa được điền
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── tsconfig.json
├── tsconfig.test.json
├── vitest.config.ts
├── AGENTS.md
├── README.md
├── CODE_READING_GUIDE.md
├── BACKEND_ARCHITECTURE_PLAN.md
└── PROJECT_CONTEXT.md
```

`node_modules/`, `dist/`, `.npm-cache/` và runtime logs là dữ liệu sinh ra, được ignore. Thư mục lúc bắt đầu hoàn toàn trống và chưa là Git repository; phiên triển khai này không khởi tạo Git/commit.

## 4. Bản đồ trách nhiệm các file

| File | Trách nhiệm và API chính |
| --- | --- |
| `src/config/env.ts` | Load `.env` bằng dotenv; export `envSchema`, type `Env`, `env` đã validate. Env sai làm import thất bại, chỉ báo tên biến sai. |
| `src/app.ts` | Export Express `app`, mount middleware/routes. Import file này không mở port và không kết nối database. |
| `src/server.ts` | Entry point, dynamic import config/infrastructure, connect DB trước khi listen, đăng ký process handlers, đóng tài nguyên. |
| `infrastructure/database/postgres.ts` | Export singleton `pool`, `connectDatabase()`, `disconnectDatabase()`. Lắng nghe lỗi idle client. |
| `infrastructure/logger/logger.ts` | Export `logger`, `configureLogger()`, `errorMetadata()`, `flushLogger()`. Có console ban đầu để ghi lỗi trước khi env hợp lệ. |
| `shared/errors/app-error.ts` | Một class `AppError`; giữ status/code/operational/details/cause. Không tạo nhiều error subclasses. |
| `shared/errors/error-codes.ts` | Hằng `ERROR_CODES` và union type `ErrorCode`. |
| `shared/middleware/request-id.middleware.ts` | Gán `req.requestId` và response `X-Request-Id`. |
| `shared/middleware/validate.middleware.ts` | `validate({ body?, params?, query? })`, parse async, lưu kết quả tại `req.validated`. |
| `shared/middleware/not-found.middleware.ts` | Chuyển route không tồn tại thành `AppError` 404. |
| `shared/middleware/error-handler.middleware.ts` | Normalize lỗi, log 5xx, tạo response chung, không leak internals. |
| `shared/types/express.d.ts` | Bổ sung kiểu `requestId` và `validated` cho Express Request. |
| `routes/index.ts` | Export root `routes`; chỉ mount health module. |
| `services/README.md` | Quy ước cho thư mục tích hợp bên thứ ba; hiện chưa có code tích hợp. |
| `modules/health/health.routes.ts` | Khai báo `GET /health`. |
| `modules/health/health.controller.ts` | Trả HTTP 200 với `{ "status": "ok" }`. |

Đường dẫn trong các dòng rút gọn của bảng đều tính từ `src/`.

## 5. Luồng HTTP và validation

Thứ tự thực tế:

```text
requestId → helmet → cors → express.json(1mb)
          → routes → notFound → errorHandler
```

Điểm điều chỉnh có chủ đích so với thứ tự gợi ý tại mục 12 của plan: **request ID chạy trước CORS/body parser** để preflight, JSON sai cú pháp và payload quá lớn cũng có ID. Error handler vẫn luôn đứng cuối. Điều này đáp ứng yêu cầu mỗi HTTP request/response đều có trace ID.

Request ID từ `x-request-id` được chấp nhận nếu khớp `[A-Za-z0-9._-]{1,128}`. Nếu thiếu/không hợp lệ thì tạo `crypto.randomUUID()`. CORS expose `X-Request-Id` để frontend đọc được.

Validation dùng `z.object({ body, params, query }).parseAsync(...)`. Dữ liệu sau parse (bao gồm trim/coerce/default/strip) nằm ở `req.validated`. Không sửa `req.query`: [Express 5 chuyển thuộc tính này thành getter](https://expressjs.com/en/guide/migrating-5/#req.query).

`req.validated.body/params/query` có kiểu `unknown` ở lớp middleware chung. Khi thêm feature, module định nghĩa type bằng `z.infer<typeof schema>` và controller đọc kết quả với type của chính schema đã gắn vào route; không đọc lại raw input để bỏ qua validation. Chưa cần generic controller/helper framework.

Express 5 tự chuyển rejected Promise của async middleware/controller đến error handler. Không có `asyncHandler` wrapper hoặc try/catch ở mọi controller.

## 6. Error contract và logging

AppError được tạo bằng:

```ts
new AppError('Resource already exists', {
  statusCode: 409,
  code: ERROR_CODES.CONFLICT,
  isOperational: true,
});
```

`isOperational` mặc định `true`. `details` chỉ được cung cấp nếu nội dung an toàn cho client; `cause` dành cho quan hệ lỗi nội bộ, không serialize ra response/log. Class kế thừa `Error`, tên `AppError`.

| Loại lỗi | Response |
| --- | --- |
| ZodError | `400 VALIDATION_ERROR`, `error.details` gồm `path/code/message` |
| Operational AppError | Dùng status/code hợp lệ; 4xx có thể dùng message/details public |
| AppError không operational hoặc unexpected error | `500 INTERNAL_SERVER_ERROR`, message chung |
| JSON không hợp lệ | `400 BAD_REQUEST` |
| JSON quá 1 MB | `413 PAYLOAD_TOO_LARGE` |
| Charset/encoding không hỗ trợ | `415 UNSUPPORTED_MEDIA_TYPE` |
| Không có route | `404 NOT_FOUND` |

Các code 413/415 phục vụ giới hạn body/parser được plan yêu cầu, không phải endpoint/tính năng mới. Không có rate limiter dù đã có constant `TOO_MANY_REQUESTS` để biểu đạt code theo plan.

Response:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data",
    "details": [{ "path": ["body", "name"], "code": "invalid_type", "message": "Invalid value" }]
  },
  "requestId": "..."
}
```

Zod issues không echo input hay custom issue message. Mọi 5xx dùng message chung, không trả details/stack/cause kể cả development. Middleware chuyển tiếp cho Express nếu headers đã gửi.

Winston:

- Console development: dễ đọc; production: JSON, error đi stderr.
- File `application-YYYY-MM-DD.log`: info/warn/error theo ngưỡng `LOG_LEVEL`.
- File `error-YYYY-MM-DD.log`: chỉ error.
- Debug chỉ ra console khi `LOG_LEVEL=debug`; mặc định là info kể cả production.
- Rotation theo ngày, mốc kích thước khoảng 20 MB, retention 14 ngày.
- `.application-audit.json` / `.error-audit.json` giúp transport quản lý retention, đều là runtime files.
- Log 5xx có timestamp/level/message/environment/requestId/method/path/statusCode/errorCode và call-site stack nếu có.
- Không log full request/response, headers, authorization, cookie, message chat, SQL, raw exception message/cause hoặc giá trị env.
- 400/404 và operational 4xx không tạo error log.
- `flushLogger()` chờ Winston kết thúc **và** chờ underlying file streams của DailyRotateFile ghi xong; chỉ chờ sự kiện finish của Winston có thể làm mất log cuối khi process exit.

## 7. Environment, database và lifecycle

Sáu biến được schema quản lý:

| Biến | Validation/default |
| --- | --- |
| `NODE_ENV` | development/test/production; default development |
| `PORT` | integer 1–65535; default 3000 |
| `DATABASE_URL` | Bắt buộc, PostgreSQL URL có hostname |
| `LOG_LEVEL` | error/warn/info/debug; default info |
| `LOG_DIR` | Chuỗi không rỗng; default logs |
| `CORS_ORIGIN` | Bắt buộc: một HTTP(S) origin chính xác hoặc `*` |

Schema chỉ kiểm tra format URL; kết nối thật được kiểm tra ở startup. Không log credentials. Env sai được ghi bằng logger fallback vào `logs/` mặc định, kể cả khi cấu hình LOG_DIR chưa dùng được; nếu không ghi được file thì console vẫn là fallback.

Database:

- `pg.Pool` dùng `DATABASE_URL`.
- Tối đa 10 connections, connection timeout 5 giây, idle timeout 30 giây.
- `connectDatabase()` acquire một client rồi release để kiểm tra kết nối, không query business data.
- `disconnectDatabase()` gọi `pool.end()`.
- Lỗi idle client được log `DATABASE_ERROR`; pool có thể tiếp tục quản lý các connection còn lại.
- Chưa có table, migration, query nghiệp vụ hay repository nào.
- SSL cấu hình qua connection string, không hardcode `rejectUnauthorized: false`.
- Supabase chỉ đóng vai trò host PostgreSQL. Không cài `supabase-js`.
- Chưa triển khai authorization/RLS. Kết nối bằng credentials quyền cao không được mặc định coi là có RLS bảo vệ theo user; chiến lược auth cần quyết định ở phase riêng sau này.

Startup:

```text
Logger console ban đầu
→ dynamic import env + Zod validate
→ cấu hình Winston đầy đủ
→ khởi tạo singleton pool + thử connect/release
→ import app + mở HTTP server
→ log Server started
```

Nếu env hoặc database thất bại, server không listen; lỗi được log rồi đóng tài nguyên và exit 1. Không có fallback chạy thiếu database. HTTP listen errors cũng dẫn đến shutdown.

Shutdown:

```text
SIGINT/SIGTERM
→ guard tránh đóng lặp
→ HTTP server.close() và chờ request đang xử lý
→ PostgreSQL pool.end()
→ log Server stopped
→ flush file/stdout/stderr
→ exit 0
```

`uncaughtException`/`unhandledRejection` được log và đi qua shutdown với exit 1. Có timeout 10 giây để process không treo vô hạn. Nếu lỗi fatal đến trong khi đang shutdown thì mã thoát được nâng lên 1. Hết hạn sẽ đóng HTTP connections và exit 1; không đảm bảo hoàn tất request trong trường hợp timeout.

`GET /health` phản ánh process đang chạy, không kiểm tra DB lại sau startup. Database lỗi sau khi server đã lên không tự đổi health thành readiness. `/ready` là tùy chọn trong plan và chưa được thêm.

## 8. Cách chạy và phát triển tiếp

Đứng tại root `backend/`:

```sh
npm ci
# Tạo .env từ .env.example nếu chưa có, điền DATABASE_URL và origin frontend.
npm run dev
```

PowerShell hiện chặn npm.ps1; thay `npm` bằng `npm.cmd` để chạy mà không đổi policy hệ thống.

```sh
npm run typecheck
npm test
npm run build
# Đặt NODE_ENV=production trong môi trường trước khi chạy production.
npm start
```

`npm test` build trước rồi chạy Vitest. `vitest.config.ts` đặt env riêng cho test, không sử dụng Supabase thật. `tsconfig.test.json` kiểm tra type cả source/test và không phát sinh JS.

Khi có yêu cầu feature mới, tạo module feature-local; controller, service nghiệp vụ và repository vẫn nằm trong từng module. `src/services/` dành riêng cho các tích hợp bên thứ ba. Business endpoints tương lai dùng `/api/v1`. SQL chỉ ở repository với parameterized query. Không thêm abstraction, package hoặc technology chỉ vì có thể cần trong tương lai.

Khi thay đổi dự án, cập nhật file này theo implementation thực tế và giữ README đồng bộ. Các mục nói về tương lai không phải chỉ thị tự triển khai các feature đó.

## 9. Trạng thái kiểm chứng

Đã chạy đạt:

- `npm run typecheck`: source và test qua strict type checking.
- `npm run build`: biên dịch thành công.
- `npm test`: **40 tests / 4 files** thành công ở thời điểm cập nhật.
- HTTP health/404, trace ID, CORS, malformed JSON, 1 MB limit, encoding error.
- Zod validation body/params/query, transformations, async refinement, env fail fast.
- Operational AppError, non-operational error, async 500, tránh leak dữ liệu vào response/log.
- Log levels, rotation thực tế khi đổi ngày, retention/size configuration, flush log cuối.
- Server đã build chạy trên HTTP socket thật, trả health, đóng socket/pool khi SIGINT/SIGTERM, chờ request đang chạy, chịu tín hiệu lặp, thoát đúng mã khi fatal/startup failure.
- Entry point TypeScript chạy được bằng `tsx`, trả health và shutdown đúng với I/O PostgreSQL được mock; chưa kiểm chứng chế độ watch cùng database thật.

Giới hạn kiểm chứng:

- **Chưa có DATABASE_URL Supabase thật.** `.env` để trống biến này. Chưa kiểm chứng network, TLS, credentials hoặc kết nối Supabase thực tế.
- Test lifecycle mock đúng hai thao tác `pg.Pool.connect/end`; không thay database production bằng database giả trong source.
- Trên Windows, test phát SIGINT/SIGTERM bên trong child process qua IPC để kiểm chứng handlers; không coi đây là kiểm chứng signal delivery của môi trường triển khai khác.
- Không tạo bảng, chạy migration hoặc thay đổi dữ liệu Supabase.

Việc cần làm để chạy với Supabase: điền DATABASE_URL hợp lệ vào `.env`, kiểm tra `CORS_ORIGIN`, chạy `npm.cmd run dev` và gọi `/health`. Không gửi secret vào Markdown hoặc commit `.env`.

## 10. Các tài liệu liên quan

- [README.md](README.md): cài đặt và vận hành nhanh.
- [CODE_READING_GUIDE.md](CODE_READING_GUIDE.md): thứ tự đọc code và sơ đồ startup, HTTP request, lỗi, shutdown.
- [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md): plan gốc đầy đủ, giữ nguyên nội dung.
- [AGENTS.md](AGENTS.md): điểm vào ngắn cho coding agent ở phiên sau.
- [Express 5 migration](https://expressjs.com/en/guide/migrating-5/): behavior async errors và query getter.
- [node-postgres Pool](https://node-postgres.com/apis/pool): pool lifecycle.
- [Winston DailyRotateFile](https://github.com/winstonjs/winston-daily-rotate-file): rotation và retention.
