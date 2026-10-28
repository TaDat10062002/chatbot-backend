# Tổng quan dự án Chatbot Backend

> Cập nhật: **28/10/2026**.
> Mục đích: cung cấp context tổng thể cho developer/chatbot ở các phiên làm việc sau.
> Trạng thái: backend foundation theo plan và các yêu cầu điều chỉnh; chưa có nghiệp vụ chatbot.

## 1. Nguồn yêu cầu và phạm vi

Plan gốc được lưu nguyên bản tại [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md). Yêu cầu tiếp theo của chủ dự án là **triển khai theo plan, không tự thêm tính năng/technology**, đồng thời lưu tài liệu tổng thể này.

Mục 55 của plan gốc ghi `PLAN ONLY` vì đó là trạng thái lúc viết plan. Yêu cầu triển khai sau đó đã cho phép thực hiện các phase. Không dùng trạng thái cũ này để hiểu nhầm dự án vẫn chưa được phép viết code.

Yêu cầu bổ sung sau triển khai: thêm thư mục service để chuẩn bị tích hợp các hệ thống bên thứ ba. Đã tạo `src/services/` với tài liệu về trách nhiệm của thư mục; chưa triển khai tích hợp cụ thể. Đây là thay đổi phạm vi được chủ dự án yêu cầu sau plan gốc.

Yêu cầu bổ sung tiếp theo: thêm Swagger, chỉ mount và truy cập ở development. Đã thêm Swagger UI `/docs/` và OpenAPI JSON `/docs/openapi.json`, được import/mount duy nhất khi `NODE_ENV=development`. Yêu cầu này cho phép bổ sung Swagger dù plan gốc chưa bao gồm nó.

Theo yêu cầu đơn giản hóa hiện tại, `src/app.ts` là entry point duy nhất và chỉ giữ khởi động cơ bản. Đã bỏ phần quản lý lifecycle: graceful shutdown, signal/fatal-error handlers và timeout chờ request. Quyết định này thay thế yêu cầu lifecycle và tách app/server ở plan gốc; chưa tự thêm lại khi không có yêu cầu mới.

Theo yêu cầu mới nhất, logger đã được triển khai bằng Winston và nối vào error pipeline. Pipeline chuẩn hóa JSON error response, phân loại lỗi client/Zod/AppError/PostgREST/system và trả JSON 404; chỉ lỗi 5xx được ghi error. PostgREST log giữ `dbCode` và `dbMessage` đã giới hạn/redact để điều tra nhưng không ghi `details`, `hint`, request body hoặc secret.

Theo yêu cầu mới nhất, truy cập dữ liệu đã chuyển từ `pg` sang `@supabase/supabase-js` dùng `secret` key. Đã bỏ PostgreSQL pool, `connectDatabase()`, `DATABASE_URL` khỏi runtime config, `pg` và `@types/pg`. Các nội dung direct SQL/pg trong plan gốc là lịch sử; implementation hiện tại dùng Supabase Data API qua SDK.

Yêu cầu bổ sung ngày 28/10/2026: thiết lập Prisma để introspect schema thật từ Supabase và sinh model types. Prisma chỉ là development tooling: `DATABASE_URL` chỉ được `prisma.config.ts` đọc khi chạy CLI; runtime/repository vẫn dùng Supabase SDK và không khởi tạo Prisma Client. Không dùng Prisma Migrate hay `db push` trong workflow này.

Phạm vi đã triển khai:

- Express 5 + TypeScript strict; một entry point `src/app.ts`.
- Một Supabase SDK client dùng chung, xác thực bằng `secret` key ở backend.
- Zod validate env và input `body/params/query`.
- Request ID và các kiểu `AppError`/error code dùng cho nghiệp vụ.
- Error middleware dùng chung, JSON 404 và response contract không lộ chi tiết nội bộ.
- Logger theo môi trường, request ID trong log 5xx và daily rotation cho local development.
- Security middleware Helmet, CORS, JSON limit.
- Khởi động cơ bản: validate env → cấu hình logger → khởi tạo Supabase client → tạo Express → listen.
- Endpoint duy nhất được định nghĩa cho production: `GET /api/v1/health`.
- Tests hạ tầng và tài liệu vận hành.
- Thư mục `src/services/` dành cho tích hợp bên thứ ba theo yêu cầu bổ sung.
- Swagger UI và OpenAPI spec cho API hiện tại, chỉ phục vụ ở development.
- Prisma CLI introspection cho schema `public`, với type được sinh cục bộ vào `src/generated/prisma/`.

Không có auth, JWT, RLS implementation, chatbot, AI SDK, streaming, queue, Redis, WebSocket, Prisma runtime ORM, Docker, GraphQL hoặc database migrations do ứng dụng quản lý. `src/services/` hiện chỉ có README; chưa tạo service/repository/provider cho các tính năng tương lai.

## 2. Stack và cách tổ chức

Kiến trúc: **Modular Monolith + Feature-based Modules + Layered Architecture nhẹ**.

Runtime dependencies: `express`, `@supabase/server`, `@supabase/supabase-js`, `@prisma/client`, `zod`, `winston`, `winston-daily-rotate-file`, `dotenv`, `helmet`, `cors`. `@prisma/client` hỗ trợ code/type generator nhưng chưa được import hoặc khởi tạo trong runtime.

Development dependencies: `typescript`, `tsx`, `tsc-alias`, `prisma`, `@types/node`, `@types/express`, `@types/cors`, `vitest`, `supertest`, `@types/supertest`, `swagger-ui-express`, `@types/swagger-ui-express`. Supabase SDK có sẵn TypeScript types. Swagger nằm trong devDependencies vì chỉ được import khi chạy development. Prisma được pin cùng major/version với `@prisma/client`; phiên bản chính xác nằm trong `package-lock.json`. Dùng `npm ci` để tái lập.

Node.js tối thiểu khai báo trong package: `22.12.0`; máy thực hiện kiểm chứng dùng `24.18.0`. Module system là ESM (`"type": "module"`), TypeScript dùng `NodeNext`, target `ES2022`. Import nội bộ trong source và tests dùng alias `@/*` trỏ tới `src/*` và vẫn giữ đuôi `.js` theo quy ước Node ESM. `tsx` xử lý alias khi development, Vitest có ánh xạ tương ứng, còn `npm run build` chạy `tsc-alias` sau `tsc` để chuyển alias trong `dist/` thành import tương đối mà Node chạy trực tiếp được.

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
│   │   │   ├── error-codes.ts
│   │   │   └── is-pg-error.ts
│   │   ├── middleware/
│   │   │   ├── error.middleware.ts
│   │   │   ├── not-found.middleware.ts
│   │   │   ├── request-id.middleware.ts
│   │   │   └── validate.middleware.ts
│   │   └── types/
│   │       └── express.d.ts
│   ├── routes/
│   │   └── index.ts
│   ├── services/
│   │   └── README.md
│   ├── generated/prisma/       # Sinh bởi Prisma CLI, không commit
│   └── modules/
│       └── health/
│           ├── health.controller.ts
│           └── health.routes.ts
├── tests/
│   ├── env.test.ts
│   ├── error-middleware.test.ts
│   ├── http.test.ts
│   ├── logger.test.ts
│   ├── supabase.test.ts
│   └── swagger.test.ts
├── .env                      # Local, không commit; chứa cấu hình và key Supabase
├── .env.example
├── .gitignore
├── prisma/
│   └── schema.prisma
├── prisma.config.ts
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

`node_modules/`, `dist/`, `.npm-cache/`, `src/generated/prisma/` và runtime logs là dữ liệu sinh ra, được ignore. Thư mục lúc bắt đầu hoàn toàn trống và chưa là Git repository; phiên triển khai này không khởi tạo Git/commit.

## 4. Bản đồ trách nhiệm các file

| File | Trách nhiệm và API chính |
| --- | --- |
| `src/config/env.ts` | Load `.env` bằng dotenv; export `envSchema`, type `Env`, `env` đã validate. Env sai làm import thất bại, chỉ báo tên biến sai. |
| `src/app.ts` | Export `createApp(env)` để lắp middleware/routes và Swagger trong development. Khi chạy trực tiếp: validate env, cấu hình logger, import Supabase client và gọi `app.listen()`. |
| `prisma.config.ts` | Load `.env` cho Prisma CLI, trỏ tới schema và lấy PostgreSQL URI từ `DATABASE_URL`; không được app runtime import. |
| `prisma/schema.prisma` | Datasource PostgreSQL và generator sinh model types vào `src/generated/prisma/`; model được cập nhật bằng introspection, không viết giả. |
| `infrastructure/database/supabase.ts` | Export singleton `supabase`, khởi tạo từ project URL và secret key; không gửi request khi tạo client. |
| `infrastructure/logger/logger.ts` | Export singleton `logger`, cấu hình transport theo môi trường, daily rotation và helper tạo metadata lỗi an toàn. |
| `infrastructure/swagger/openapi.ts` | OpenAPI 3.0.3 document: GET /api/v1/health, request ID và response thành công. |
| `infrastructure/swagger/swagger.ts` | Router của UI, JSON spec và assets; chỉ được app import trong development. |
| `shared/errors/app-error.ts` | Một class `AppError`; giữ status/code/operational/details/cause. Không tạo nhiều error subclasses. |
| `shared/errors/error-codes.ts` | Hằng `ERROR_CODES` và union type `ErrorCode`. |
| `shared/errors/is-pg-error.ts` | Type guard nhận diện error object của Supabase/PostgREST. |
| `shared/middleware/error.middleware.ts` | Chuẩn hóa lỗi client, Zod, AppError, PostgREST và system thành một JSON contract an toàn. |
| `shared/middleware/not-found.middleware.ts` | Chuyển route không khớp thành `AppError` 404 để dùng chung error pipeline. |
| `shared/middleware/request-id.middleware.ts` | Gán `req.requestId` và response `X-Request-Id`. |
| `shared/middleware/validate.middleware.ts` | `validate({ body?, params?, query? })`, parse async, lưu kết quả tại `req.validated`. |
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
          → /api/v1 routes → JSON 404 → error middleware
```

Theo yêu cầu thiết lập `/api/v1`, `app.ts` mount router API tại prefix này. Module chỉ khai báo đường dẫn tương đối; không lặp lại prefix. Endpoint health hiện là `/api/v1/health`; `/health` cũ và `/api/v1` không có handler nên trả 404.

Swagger phục vụ UI ở `/docs/`, spec ở `/docs/openapi.json`, assets trong cùng prefix. Ở `test`/`production`, nhánh Swagger không được import hoặc mount; GET/HEAD tới các URL này trả 404. UI tải spec và assets trên cùng server; `validatorUrl: null` tắt external validator. CSP vẫn được bật, chỉ bỏ `upgrade-insecure-requests` trong router docs để hỗ trợ HTTP local. CSP ở các API khác giữ nguyên.

Spec được viết trực tiếp tại `infrastructure/swagger/openapi.ts`, hiện chỉ có path `/api/v1/health`; không sinh tự động từ Zod/routes. Khi thêm/sửa API, cập nhật spec và test tương ứng. Swagger UI cho phép **Try it out** trên server hiện tại, không hardcode host/port của môi trường khác.

Điểm điều chỉnh có chủ đích so với thứ tự gợi ý tại mục 12 của plan: **request ID chạy trước CORS/body parser** để preflight, JSON sai cú pháp và payload quá lớn cũng có ID. Điều này đáp ứng yêu cầu mỗi HTTP request/response đều có trace ID.

Request ID từ `x-request-id` được chấp nhận nếu khớp `[A-Za-z0-9._-]{1,128}`. Nếu thiếu/không hợp lệ thì tạo `crypto.randomUUID()`. CORS expose `X-Request-Id` để frontend đọc được.

Validation dùng `z.object({ body, params, query }).parseAsync(...)`. Dữ liệu sau parse (bao gồm trim/coerce/default/strip) nằm ở `req.validated`. Không sửa `req.query`: [Express 5 chuyển thuộc tính này thành getter](https://expressjs.com/en/guide/migrating-5/#req.query).

`req.validated.body/params/query` có kiểu `unknown` ở lớp middleware chung. Khi thêm feature, module định nghĩa type bằng `z.infer<typeof schema>` và controller đọc kết quả với type của chính schema đã gắn vào route; không đọc lại raw input để bỏ qua validation. Chưa cần generic controller/helper framework.

Express 5 tự chuyển rejected Promise của async middleware/controller vào luồng xử lý lỗi. Custom error middleware nằm cuối pipeline, sau JSON 404.

## 6. Trạng thái logger và xử lý lỗi

Logger dùng singleton Winston im lặng trước khi được cấu hình, vì vậy import `createApp` không tạo side effect. Nhánh chạy trực tiếp cấu hình logger sau khi env hợp lệ: development dùng console có màu cùng hai file pretty text xoay theo ngày; test im lặng; production dùng pretty text không màu qua stdout/stderr. Mỗi entry có timestamp/level/message, metadata JSON thụt lề ở các dòng sau và stack riêng phía cuối. File local có giới hạn 20 MB, giữ 14 ngày; `application` chứa các mức từ `LOG_LEVEL` trở lên nhưng không ghi debug vào file, `error` chỉ chứa error.

Error middleware chỉ log 5xx, không log validation/404/client 4xx bình thường. Metadata HTTP được allowlist gồm `requestId`, method, path không có query, status và error code. PostgREST thêm `dbCode` và `dbMessage` đã cắt tối đa 1.024 ký tự, bỏ control characters và redact Supabase secret/Bearer token. Không ghi PostgREST `details`/`hint`, toàn bộ request/error, headers, body hoặc response. Error stack bỏ dòng đầu chứa raw message và chỉ giữ call frames. Transport failure fallback bằng một thông báo stderr cố định để tránh recursive logging và lộ lỗi filesystem.

Error response thống nhất dạng `{ success: false, error: { code, message, details? }, requestId }`. Middleware xử lý Zod validation, `AppError`, HTTP 4xx từ body parser, Supabase/PostgREST và unexpected system error. JSON sai trả 400, payload quá lớn trả 413, route không khớp trả JSON 404. Lỗi database/system không trả message, details, hint hoặc stack nội bộ.

`AppError` nhận `ErrorCode` typed, status 400–599, optional safe details và cause. Repository/service chịu trách nhiệm chuyển lỗi database có ý nghĩa nghiệp vụ thành `AppError`; raw PostgREST error được trả thành `DATABASE_ERROR` 500 an toàn.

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
| `LOG_DIR` | Chuỗi không rỗng; default logs; chỉ dùng cho file transport development |
| `CORS_ORIGIN` | Bắt buộc: một HTTP(S) origin chính xác hoặc `*` |

Schema kiểm tra cấu trúc URL và định dạng key, không xác minh tính hợp lệ của key với Supabase. Env sai sẽ throw lỗi chỉ chứa tên biến không hợp lệ, do Node báo ra stderr. Không có pipeline xử lý lỗi startup riêng.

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
app.ts: chạy đoạn khởi động trực tiếp
→ dynamic import env + Zod validate
→ configure logger theo NODE_ENV
→ import supabase.ts: khởi tạo client, chưa gửi request ra ngoài
→ createApp(env): lắp middleware/routes
→ app.listen(PORT)
→ logger.info: Server started + port
```

Nếu env hoặc khởi tạo client không hợp lệ, đoạn khởi động không đến bước listen. Startup không kiểm tra network hoặc quyền của key trên Supabase thật. Lỗi startup, lỗi listen và fatal process errors do Node xử lý mặc định; không có custom process handlers hay pipeline shutdown.

Ứng dụng hiện chưa quản lý graceful shutdown, signal handlers hoặc timeout chờ request. Đây là phạm vi đã được người dùng yêu cầu đơn giản hóa, không phải phần cần tự triển khai tiếp.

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

Để đồng bộ model/type từ schema Supabase thật, đặt Session pooler URI cổng `5432` vào `DATABASE_URL` trong `.env`, rồi chạy `npm.cmd run db:pull`. Lệnh chạy introspection trước và `prisma generate` sau; nó không migrate, push schema hay thay đổi dữ liệu. `npm.cmd run db:generate` chỉ sinh lại type từ schema Prisma hiện có.

Để sinh type dùng trực tiếp cho Supabase SDK, đặt project reference vào `SUPABASE_PROJECT_ID` trong `.env` rồi chạy `npm.cmd run sync-database`. Script đọc biến này bằng `dotenv`, gọi Supabase CLI và chỉ ghi `src/database.types.ts` sau khi CLI chạy thành công; project ID không hardcode trong `package.json` và không được runtime Express đọc.

`npm test` build trước rồi chạy Vitest. `vitest.config.ts` đặt env riêng cho test, không sử dụng Supabase thật. `tsconfig.test.json` kiểm tra type cả source/test và không phát sinh JS.

`npm run dev` chạy `tsx watch src/app.ts`; `npm start` chạy `node dist/app.js`. Alias `@/*` được khai báo tại `tsconfig.json`, ánh xạ cho tests tại `vitest.config.ts`, và được `tsc-alias` chuyển đổi sau build. Các tests HTTP/Swagger tạo app riêng bằng `createApp(env)`; không có test harness lifecycle hoặc fixture preload server.

Khi có yêu cầu feature mới, tạo module feature-local; controller, service nghiệp vụ và repository vẫn nằm trong từng module. `src/services/` dành riêng cho các tích hợp bên thứ ba. Business endpoints tương lai dùng `/api/v1`. Repository dùng singleton Supabase client; controller không truy cập dữ liệu trực tiếp. Chỉ bổ sung database types từ schema thật khi đã có schema, không tạo bảng/types giả. Không thêm abstraction, package hoặc technology chỉ vì có thể cần trong tương lai.

Khi thay đổi dự án, cập nhật file này theo implementation thực tế và giữ README đồng bộ. Các mục nói về tương lai không phải chỉ thị tự triển khai các feature đó.

## 9. Trạng thái kiểm chứng

Đã chạy đạt:

- `npm run typecheck`: source và test qua strict type checking.
- `npm run build`: biên dịch thành công và không còn alias `@/*` trong JavaScript tại `dist/`.
- `npm test`: **55 tests / 6 files** thành công sau khi triển khai logger.
- `npm start`: smoke test production trên port tạm thành công; `GET /api/v1/health` trả `{ "status": "ok" }`.
- HTTP health/JSON 404, trace ID và CORS.
- Zod validation body/params/query, transformations, async refinement và env fail fast.
- Error middleware: malformed JSON, payload quá lớn, AppError, PostgREST, generic HTTP 4xx và unexpected system error.
- Logger: pretty format, env config, console-only production, development file rotation, phân tách application/error, không log 4xx, metadata DB và redaction.
- Swagger UI/spec/JS/CSS trả thành công trong development; GET/HEAD của UI/spec/assets đều trả 404 trong test và production.
- Supabase SDK khởi tạo không gọi network; query kiểm thử gửi `apikey` và `Authorization: Bearer ...` từ secret key qua fetch giả lập.
- Prisma CLI/config dùng phiên bản `7.10.1`; schema/config được validate cục bộ bằng URL giả, không kết nối database.

Giới hạn kiểm chứng:

- **Chưa kiểm chứng với Supabase thật.** `.env` đã điền project URL, publishable key và JWKS URL được người dùng cung cấp. Secret key trong tin nhắn bị che nên cần điền giá trị đầy đủ trực tiếp tại máy. Chưa xác minh key hoặc truy vấn dữ liệu thật.
- Chưa chạy `npm run db:pull` vì `.env` chưa có PostgreSQL Session pooler URI/database password; vì vậy chưa có model/type thật trong `src/generated/prisma/`.
- Tests không kết nối database; việc dừng process hiện dùng hành vi mặc định Node, không có cam kết graceful shutdown.
- Không tạo bảng, chạy migration hoặc thay đổi dữ liệu Supabase.

Việc cần làm để chạy với Supabase: điền `SUPABASE_URL` và `SUPABASE_SECRET_KEY` vào `.env`, kiểm tra `CORS_ORIGIN`, chạy `npm.cmd run dev`. `/api/v1/health` chỉ xác nhận HTTP app hoạt động; truy vấn thực tế cần feature và bảng tương ứng. Không gửi secret vào Markdown hoặc commit `.env`.

## 10. Các tài liệu liên quan

- [README.md](README.md): cài đặt và vận hành nhanh.
- [CODE_READING_GUIDE.md](CODE_READING_GUIDE.md): thứ tự đọc code, khởi động cơ bản và HTTP request.
- [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md): plan gốc đầy đủ, giữ nguyên nội dung.
- [AGENTS.md](AGENTS.md): điểm vào ngắn cho coding agent ở phiên sau.
- [Express 5 migration](https://expressjs.com/en/guide/migrating-5/): behavior async errors và query getter.
- [Supabase SDK initialization](https://supabase.com/docs/reference/javascript/initializing): cách khởi tạo SDK client.
