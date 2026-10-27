# Tổng quan dự án Chatbot Backend

> Cập nhật: **27/10/2026**.
> Mục đích: cung cấp context tổng thể cho developer/chatbot ở các phiên làm việc sau.
> Trạng thái: backend foundation theo plan và các yêu cầu điều chỉnh; chưa có nghiệp vụ chatbot.

## 1. Nguồn yêu cầu và phạm vi

Plan gốc được lưu nguyên bản tại [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md). Yêu cầu tiếp theo của chủ dự án là **triển khai theo plan, không tự thêm tính năng/technology**, đồng thời lưu tài liệu tổng thể này.

Mục 55 của plan gốc ghi `PLAN ONLY` vì đó là trạng thái lúc viết plan. Yêu cầu triển khai sau đó đã cho phép thực hiện các phase. Không dùng trạng thái cũ này để hiểu nhầm dự án vẫn chưa được phép viết code.

Yêu cầu bổ sung sau triển khai: thêm thư mục service để chuẩn bị tích hợp các hệ thống bên thứ ba. Đã tạo `src/services/` với tài liệu về trách nhiệm của thư mục; chưa triển khai tích hợp cụ thể. Đây là thay đổi phạm vi được chủ dự án yêu cầu sau plan gốc.

Yêu cầu bổ sung tiếp theo: thêm Swagger, chỉ mount và truy cập ở development. Đã thêm Swagger UI `/docs/` và OpenAPI JSON `/docs/openapi.json`, được import/mount duy nhất khi `NODE_ENV=development`. Yêu cầu này cho phép bổ sung Swagger dù plan gốc chưa bao gồm nó.

Theo yêu cầu đơn giản hóa hiện tại, `src/app.ts` là entry point duy nhất và chỉ giữ khởi động cơ bản. Đã bỏ phần quản lý lifecycle: graceful shutdown, signal/fatal-error handlers, timeout chờ request, tự đóng pool/flush logger lúc thoát và tests liên quan. Quyết định này thay thế yêu cầu lifecycle và tách app/server ở plan gốc; chưa tự thêm lại khi không có yêu cầu mới.

Theo yêu cầu mới nhất, truy cập dữ liệu đã chuyển từ `pg` sang `@supabase/supabase-js` dùng `secret` key. Đã bỏ PostgreSQL pool, `connectDatabase()`, `DATABASE_URL`, `pg` và `@types/pg`. Các nội dung direct SQL/pg trong plan gốc là lịch sử; implementation hiện tại dùng Supabase Data API qua SDK.

Phạm vi đã triển khai:

- Express 5 + TypeScript strict; một entry point `src/app.ts`.
- Một Supabase SDK client dùng chung, xác thực bằng `secret` key ở backend.
- Zod validate env và input `body/params/query`.
- Winston console + application/error files + rotation.
- Request ID, AppError, error pipeline chung, chuẩn 404 và 500.
- Security middleware Helmet, CORS, JSON limit.
- Khởi động cơ bản: validate env → cấu hình logger → khởi tạo Supabase client → tạo Express → listen.
- Endpoint duy nhất được định nghĩa cho production: `GET /api/v1/health`.
- Tests hạ tầng và tài liệu vận hành.
- Thư mục `src/services/` dành cho tích hợp bên thứ ba theo yêu cầu bổ sung.
- Swagger UI và OpenAPI spec cho API hiện tại, chỉ phục vụ ở development.

Không có auth, JWT, RLS implementation, conversations, messages, chatbot, AI SDK, streaming, queue, Redis, WebSocket, ORM, Docker, GraphQL hoặc database schema/migrations. `src/services/` hiện chỉ có README; chưa tạo service/repository/provider cho các tính năng tương lai.

## 2. Stack và cách tổ chức

Kiến trúc: **Modular Monolith + Feature-based Modules + Layered Architecture nhẹ**.

Runtime dependencies: `express`, `@supabase/server`, `@supabase/supabase-js`, `zod`, `winston`, `winston-daily-rotate-file`, `dotenv`, `helmet`, `cors`.

Development dependencies: `typescript`, `tsx`, `@types/node`, `@types/express`, `@types/cors`, `vitest`, `supertest`, `@types/supertest`, `swagger-ui-express`, `@types/swagger-ui-express`. Supabase SDK có sẵn TypeScript types. Swagger nằm trong devDependencies vì chỉ được import khi chạy development. Phiên bản chính xác nằm trong `package-lock.json`; dùng `npm ci` để tái lập.

Node.js tối thiểu khai báo trong package: `22.12.0`; máy thực hiện kiểm chứng dùng `24.18.0`. Module system là ESM (`"type": "module"`), TypeScript dùng `NodeNext`, target `ES2022`. Import tương đối trong source TypeScript dùng đuôi `.js` để file build chạy trực tiếp bằng Node.

Các lớp nghiệp vụ sau này đi theo một chiều:

```text
Route → Validation → Controller → Service → Repository → Supabase SDK → Supabase Data API
```

- Route chỉ khai báo endpoint/middleware.
- Controller xử lý HTTP, đọc input đã validate và gọi service.
- Service chứa nghiệp vụ, không phụ thuộc Express Request/Response.
- Repository gọi Supabase SDK để truy cập dữ liệu, không xử lý Express response. Khi có query, kiểm tra `error` trong kết quả `{ data, error }` và chuyển thành lỗi an toàn phù hợp; chưa có repository nghiệp vụ trong phase hiện tại.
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
│   ├── config/
│   │   └── env.ts
│   ├── infrastructure/
│   │   ├── database/
│   │   │   └── supabase.ts
│   │   ├── logger/
│   │   │   └── logger.ts
│   │   └── swagger/
│   │       ├── openapi.ts
│   │       └── swagger.ts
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
│   ├── supabase.test.ts
│   └── swagger.test.ts
├── logs/.gitkeep
├── .env                      # Local, không commit; chứa cấu hình và key Supabase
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
| `src/app.ts` | Export `createApp(env)` để lắp middleware/routes và Swagger trong development. Khi chạy trực tiếp: validate env, cấu hình logger, import Supabase client và gọi `app.listen()`. |
| `infrastructure/database/supabase.ts` | Export singleton `supabase`, khởi tạo từ project URL và secret key; không gửi request khi tạo client. |
| `infrastructure/logger/logger.ts` | Export `logger`, `configureLogger(config)`, `errorMetadata()`. Cấu hình console, file logs và rotation. |
| `infrastructure/swagger/openapi.ts` | OpenAPI 3.0.3 document: GET /api/v1/health, request ID, response thành công và cấu trúc lỗi chung. |
| `infrastructure/swagger/swagger.ts` | Router của UI, JSON spec và assets; chỉ được app import trong development. |
| `shared/errors/app-error.ts` | Một class `AppError`; giữ status/code/operational/details/cause. Không tạo nhiều error subclasses. |
| `shared/errors/error-codes.ts` | Hằng `ERROR_CODES` và union type `ErrorCode`. |
| `shared/middleware/request-id.middleware.ts` | Gán `req.requestId` và response `X-Request-Id`. |
| `shared/middleware/validate.middleware.ts` | `validate({ body?, params?, query? })`, parse async, lưu kết quả tại `req.validated`. |
| `shared/middleware/not-found.middleware.ts` | Chuyển route không tồn tại thành `AppError` 404. |
| `shared/middleware/error-handler.middleware.ts` | Normalize lỗi, log 5xx, tạo response chung, không leak internals. |
| `shared/types/express.d.ts` | Bổ sung kiểu `requestId` và `validated` cho Express Request. |
| `routes/index.ts` | Export `routes`, được `app.ts` mount tại `/api/v1`; hiện chỉ mount health module. |
| `services/README.md` | Quy ước cho thư mục tích hợp bên thứ ba; hiện chưa có code tích hợp. |
| `modules/health/health.routes.ts` | Khai báo đường dẫn tương đối `GET /health`; URL đầy đủ là `/api/v1/health`. |
| `modules/health/health.controller.ts` | Trả HTTP 200 với `{ "status": "ok" }`. |

Đường dẫn trong các dòng rút gọn của bảng đều tính từ `src/`.

HTTP tests gọi `await createApp(env)` sau khi lấy cấu hình đã validate. Việc import hàm này không mở port hoặc kết nối database. Guard ở cuối `app.ts` chỉ thực hiện đoạn khởi động khi chạy trực tiếp `src/app.ts`/`dist/app.js`.

## 5. Luồng HTTP và validation

Thứ tự thực tế:

```text
requestId → helmet → cors → express.json(1mb)
          → Swagger /docs (chỉ development)
          → /api/v1 routes → notFound → errorHandler
```

Theo yêu cầu thiết lập `/api/v1`, `app.ts` mount router API tại prefix này. Module chỉ khai báo đường dẫn tương đối; không lặp lại prefix. Endpoint health hiện là `/api/v1/health`; `/health` cũ và `/api/v1` không có handler nên trả 404.

Swagger phục vụ UI ở `/docs/`, spec ở `/docs/openapi.json`, assets trong cùng prefix. Ở `test`/`production`, nhánh Swagger không được import hoặc mount; GET/HEAD tới các URL này trả 404. UI tải spec và assets trên cùng server; `validatorUrl: null` tắt external validator. CSP vẫn được bật, chỉ bỏ `upgrade-insecure-requests` trong router docs để hỗ trợ HTTP local. CSP ở các API khác giữ nguyên.

Spec được viết trực tiếp tại `infrastructure/swagger/openapi.ts`, hiện chỉ có path `/api/v1/health`; không sinh tự động từ Zod/routes. Khi thêm/sửa API, cập nhật spec và test tương ứng. Swagger UI cho phép **Try it out** trên server hiện tại, không hardcode host/port của môi trường khác.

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
- Chưa có cơ chế flush logger lúc process thoát. Test logger tự đóng các stream của nó để đọc file và dọn tài nguyên kiểm thử.

## 7. Environment, database và khởi động

Chín biến được schema quản lý:

| Biến | Validation/default |
| --- | --- |
| `NODE_ENV` | development/test/production; default development |
| `PORT` | integer 1–65535; default 3000 |
| `SUPABASE_URL` | Bắt buộc, URL HTTP(S) có hostname; không chứa credentials, query hoặc fragment |
| `SUPABASE_SECRET_KEY` | Bắt buộc, dạng `sb_secret_...`; từ chối key bị che và key legacy |
| `SUPABASE_PUBLISHABLE_KEY` | Tùy chọn, dạng `sb_publishable_...` hoặc rỗng; chuẩn bị cho auth |
| `SUPABASE_JWKS_URL` | Tùy chọn, URL HTTPS hoặc rỗng; chuẩn bị cho auth |
| `LOG_LEVEL` | error/warn/info/debug; default info |
| `LOG_DIR` | Chuỗi không rỗng; default logs |
| `CORS_ORIGIN` | Bắt buộc: một HTTP(S) origin chính xác hoặc `*` |

Schema kiểm tra cấu trúc URL và định dạng key, không xác minh tính hợp lệ của key với Supabase. Env sai sẽ throw lỗi chỉ chứa tên biến không hợp lệ, do Node báo ra stderr. Không có logger fallback hoặc pipeline xử lý lỗi startup riêng.

Supabase client:

Theo yêu cầu cài `@supabase/server`, client admin hiện dùng `SUPABASE_SECRET_KEY` thay cho `SUPABASE_SERVICE_ROLE_KEY`. Publishable key và JWKS URL là tùy chọn; chưa gắn middleware xác thực hoặc tạo auth endpoint. `createAdminClient` chỉ tạo client đặc quyền, không xác thực người gọi HTTP. Các route và quy tắc Swagger giữ nguyên.

- `createAdminClient({ env: { url, secretKeys: { default: key } } })` từ `@supabase/server/core` tạo một singleton trong `infrastructure/database/supabase.ts`. Package tự đặt ba auth options bên dưới thành `false`.
- `auth.persistSession`, `auth.autoRefreshToken`, `auth.detectSessionInUrl` đều là `false`, theo [hướng dẫn client đặc quyền ở server](https://supabase.com/kb/troubleshooting/performing-administration-tasks-on-the-server-side-with-the-servicerole-secret-BYM4Fa).
- Khi repository gọi `.from(...)`, SDK truy cập Supabase Data API qua HTTP(S). Không còn kết nối PostgreSQL trực tiếp hoặc pool cần quản lý trong backend.
- Khởi tạo client không gửi request kiểm tra key và không query bảng. Chưa có bảng, migration, query nghiệp vụ hay repository nào.
- Key chỉ nằm trong env backend, không xuất qua API, Swagger, frontend, log hoặc tài liệu.
- Client secret bỏ qua RLS. Backend phải kiểm tra quyền truy cập dữ liệu khi triển khai nghiệp vụ có user; hiện chưa implement auth/authorization. [Tài liệu API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- Không đăng nhập user hoặc gọi `setSession` trên singleton này để tránh thay đổi ngữ cảnh xác thực của client dùng chung. Auth cho user sẽ được thiết kế riêng khi có yêu cầu.

Startup:

```text
Logger console ban đầu
→ app.ts: chạy đoạn khởi động trực tiếp
→ dynamic import env + Zod validate
→ cấu hình Winston đầy đủ
→ import supabase.ts: khởi tạo client, chưa gửi request ra ngoài
→ createApp(env): lắp middleware/routes
→ app.listen(PORT)
→ log Server started
→ console: SERVER STARTED ON PORT <PORT> (chữ in hoa, xanh lá, đậm)
```

Nếu env hoặc khởi tạo client không hợp lệ, đoạn khởi động không đến bước listen. Startup không kiểm tra network hoặc quyền của key trên Supabase thật. Lỗi startup, lỗi listen và fatal process errors do Node xử lý mặc định; không có custom process handlers hay pipeline shutdown.

Ứng dụng hiện chưa quản lý graceful shutdown, signal handlers, timeout chờ request hoặc flush logger khi thoát. Đây là phạm vi đã được người dùng yêu cầu đơn giản hóa, không phải phần cần tự triển khai tiếp.

`GET /api/v1/health` phản ánh process đang chạy, không gọi Supabase và không xác nhận key/database sẵn sàng. `/ready` là tùy chọn trong plan và chưa được thêm.

## 8. Cách chạy và phát triển tiếp

Đứng tại root `backend/`:

```sh
npm ci
# Tạo .env từ .env.example nếu chưa có; điền SUPABASE_URL, SUPABASE_SECRET_KEY và CORS_ORIGIN.
npm run dev
```

Khi `NODE_ENV=development` và server đã start, mở `http://localhost:3000/docs/` (đổi port nếu cấu hình khác). Swagger cũng có trong bản build nếu chạy với NODE_ENV development và đã cài devDependencies; điều kiện là môi trường, không phải tên lệnh chạy. Production không import package Swagger.

PowerShell hiện chặn npm.ps1; thay `npm` bằng `npm.cmd` để chạy mà không đổi policy hệ thống.

```sh
npm run typecheck
npm test
npm run build
# Đặt NODE_ENV=production trong môi trường trước khi chạy production.
npm start
```

`npm test` build trước rồi chạy Vitest. `vitest.config.ts` đặt env riêng cho test, không sử dụng Supabase thật. `tsconfig.test.json` kiểm tra type cả source/test và không phát sinh JS.

`npm run dev` chạy `tsx watch src/app.ts`; `npm start` chạy `node dist/app.js`. Các tests HTTP/Swagger tạo app riêng bằng `createApp(env)`; không có test harness lifecycle hoặc fixture preload server.

Khi có yêu cầu feature mới, tạo module feature-local; controller, service nghiệp vụ và repository vẫn nằm trong từng module. `src/services/` dành riêng cho các tích hợp bên thứ ba. Business endpoints tương lai dùng `/api/v1`. Repository dùng singleton Supabase client; controller không truy cập dữ liệu trực tiếp. Chỉ bổ sung database types từ schema thật khi đã có schema, không tạo bảng/types giả. Không thêm abstraction, package hoặc technology chỉ vì có thể cần trong tương lai.

Khi thay đổi dự án, cập nhật file này theo implementation thực tế và giữ README đồng bộ. Các mục nói về tương lai không phải chỉ thị tự triển khai các feature đó.

## 9. Trạng thái kiểm chứng

Đã chạy đạt:

- `npm run typecheck`: source và test qua strict type checking.
- `npm run build`: biên dịch thành công.
- `npm test`: **51 tests / 5 files** thành công ở thời điểm cập nhật.
- HTTP health/404, trace ID, CORS, malformed JSON, 1 MB limit, encoding error.
- Zod validation body/params/query, transformations, async refinement, env fail fast.
- Operational AppError, non-operational error, async 500, tránh leak dữ liệu vào response/log.
- Log levels, rotation thực tế khi đổi ngày và retention/size configuration.
- Swagger UI/spec/JS/CSS trả thành công trong development; GET/HEAD của UI/spec/assets đều trả 404 trong test và production.
- Supabase SDK khởi tạo không gọi network; query kiểm thử gửi `apikey` và `Authorization: Bearer ...` từ secret key qua fetch giả lập.

Giới hạn kiểm chứng:

- **Chưa kiểm chứng với Supabase thật.** `.env` đã điền project URL, publishable key và JWKS URL được người dùng cung cấp. Secret key trong tin nhắn bị che nên cần điền giá trị đầy đủ trực tiếp tại máy. Chưa xác minh key hoặc truy vấn dữ liệu thật.
- Tests không kết nối database; việc dừng process hiện dùng hành vi mặc định Node, không có cam kết graceful shutdown.
- Không tạo bảng, chạy migration hoặc thay đổi dữ liệu Supabase.

Việc cần làm để chạy với Supabase: điền `SUPABASE_URL` và `SUPABASE_SECRET_KEY` vào `.env`, kiểm tra `CORS_ORIGIN`, chạy `npm.cmd run dev`. `/api/v1/health` chỉ xác nhận HTTP app hoạt động; truy vấn thực tế cần feature và bảng tương ứng. Không gửi secret vào Markdown hoặc commit `.env`.

## 10. Các tài liệu liên quan

- [README.md](README.md): cài đặt và vận hành nhanh.
- [CODE_READING_GUIDE.md](CODE_READING_GUIDE.md): thứ tự đọc code, khởi động cơ bản, HTTP request và lỗi.
- [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md): plan gốc đầy đủ, giữ nguyên nội dung.
- [AGENTS.md](AGENTS.md): điểm vào ngắn cho coding agent ở phiên sau.
- [Express 5 migration](https://expressjs.com/en/guide/migrating-5/): behavior async errors và query getter.
- [Supabase SDK initialization](https://supabase.com/docs/reference/javascript/initializing): cách khởi tạo SDK client.
- [Winston DailyRotateFile](https://github.com/winstonjs/winston-daily-rotate-file): rotation và retention.
