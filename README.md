# Chatbot Backend — nền tảng API

Backend dựa trên [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md) và các yêu cầu điều chỉnh: **Node.js + Express 5 + TypeScript strict + Supabase SDK + Zod**. `@supabase/server` tạo client SDK bằng `createAdminClient` với secret key mới.

Giai đoạn hiện tại có nền tảng, `GET /api/v1/health` và Swagger dành riêng cho development. Chưa có nghiệp vụ chatbot, authentication, bảng dữ liệu hay ORM.

**Tài liệu tổng thể để chatbot/developer đọc ở lần tiếp theo:** [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md). File này mô tả cấu trúc thực tế, trách nhiệm từng file, luồng xử lý, cấu hình, quy ước và giới hạn kiểm chứng.

**Lộ trình đọc code và sơ đồ luồng:** [CODE_READING_GUIDE.md](CODE_READING_GUIDE.md), gồm thứ tự đọc file, khởi động cơ bản và HTTP request.

## Yêu cầu

- Node.js từ `22.12.0`; môi trường triển khai này dùng Node.js `24.18.0`.
- npm.
- Supabase project URL và `secret` key của project.

## Cài đặt và chạy

```sh
npm ci
```

Nếu chưa có `.env`, sao chép `.env.example` thành `.env`. Điền URL và secret key đầy đủ; hai biến auth bên dưới là tùy chọn:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=sb_secret_your_key
# Tùy chọn: chuẩn bị cho auth, chưa dùng để xác thực request
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
SUPABASE_JWKS_URL=https://your-project.supabase.co/auth/v1/.well-known/jwks.json
# Chỉ dùng bởi Supabase CLI để sinh src/database.types.ts
SUPABASE_PROJECT_ID=your-project-ref
# Chỉ dùng bởi Prisma CLI để introspect schema; lấy Session pooler URI ở Dashboard > Connect
DATABASE_URL=postgresql://postgres.your-project-ref:your-db-password@your-pooler-host:5432/postgres
LOG_LEVEL=info
LOG_DIR=logs
```

Lấy project URL và key từ Supabase Dashboard. Runtime không dùng `DATABASE_URL`, mật khẩu PostgreSQL hoặc package `pg`; `DATABASE_URL` chỉ phục vụ Prisma CLI khi kéo schema/type và không được đọc bởi ứng dụng Express.

`secret` chỉ được dùng ở backend, không đưa vào frontend, Swagger hoặc log. Key này bỏ qua RLS; khi bổ sung nghiệp vụ có user, backend phải tự kiểm tra quyền truy cập dữ liệu. [Tài liệu API keys](https://supabase.com/docs/guides/getting-started/api-keys)

```sh
npm run dev
```

Khi server đã lắng nghe, logger ghi event `Server started` kèm port bằng format dễ đọc.

PowerShell trên máy đang chặn `npm.ps1`: dùng **`npm.cmd`** thay cho `npm`, ví dụ `npm.cmd run dev`. Không cần thay execution policy.

Server validate env, cấu hình logger, khởi tạo Supabase client rồi mở HTTP port. Khởi tạo SDK không gửi request kiểm tra key hoặc query bảng. `/api/v1/health` chỉ xác nhận ứng dụng đang chạy; việc xác thực key/kết nối thật diễn ra khi có lời gọi Supabase.

## Cấu hình môi trường

| Biến | Giá trị mặc định | Ý nghĩa |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, `production` |
| `PORT` | `3000` | Số nguyên `1–65535` |
| `SUPABASE_URL` | Bắt buộc | Project URL HTTP(S), ví dụ `https://your-project.supabase.co` |
| `SUPABASE_SECRET_KEY` | Bắt buộc | Key backend dạng `sb_secret_...`, không dùng giá trị bị che |
| `SUPABASE_PUBLISHABLE_KEY` | Tùy chọn | Key dạng `sb_publishable_...`, chuẩn bị cho auth |
| `SUPABASE_JWKS_URL` | Tùy chọn | URL HTTPS của JWKS, chuẩn bị cho auth |
| `SUPABASE_PROJECT_ID` | Bắt buộc khi chạy `sync-database` | Project reference dùng bởi Supabase CLI; không được đọc bởi ứng dụng Express |
| `DATABASE_URL` | Bắt buộc khi chạy Prisma CLI | PostgreSQL Session pooler URI lấy từ Supabase Dashboard; không dùng Supabase API key |
| `LOG_LEVEL` | `info` | `error`, `warn`, `info` hoặc `debug` |
| `LOG_DIR` | `logs` | Thư mục log xoay vòng dùng trong development |
| `CORS_ORIGIN` | Bắt buộc | Một origin HTTP(S) đầy đủ, không có path/trailing slash, hoặc `*` |

`.env.example` đặt `CORS_ORIGIN=http://localhost:5173`; đổi thành origin của frontend thực tế. Biến môi trường của process được ưu tiên hơn `.env`. Không commit `.env`.

## Các lệnh

| Lệnh | Công dụng |
| --- | --- |
| `npm run dev` | Chạy `src/app.ts` bằng `tsx watch` |
| `npm run typecheck` | Kiểm tra strict types của source và tests |
| `npm run build` | Biên dịch `src/` sang `dist/` và chuyển path alias thành import tương đối chạy được bằng Node |
| `npm start` | Chạy `dist/app.js`; phải build trước |
| `npm run db:pull` | Introspect schema `public` từ Supabase rồi sinh Prisma model types |
| `npm run db:generate` | Sinh lại Prisma model types từ `prisma/schema.prisma` hiện có, không kết nối database |
| `npm run sync-database` | Sinh Supabase SDK types từ schema `public` vào `src/database.types.ts` |
| `npm test` | Build và chạy Vitest/Supertest |

## Kéo database types từ Supabase bằng Prisma

Prisma ở dự án này là công cụ development để introspect schema và sinh type; repository/runtime vẫn truy cập dữ liệu bằng Supabase SDK. Không chạy `prisma migrate`, `prisma db push` hoặc dùng Prisma Client để thay đổi Supabase trong luồng này.

Trong Supabase Dashboard, chọn **Connect → Session pooler**, sao chép URI cổng `5432`, thay password database và percent-encode các ký tự đặc biệt trong password. Đặt URI hoàn chỉnh vào `DATABASE_URL` trong `.env`, sau đó chạy:

```sh
npm.cmd run db:pull
```

Lệnh này chạy `prisma db pull` để cập nhật [prisma/schema.prisma](prisma/schema.prisma), rồi `prisma generate` để sinh type vào `src/generated/prisma/`. Thư mục generated được Git ignore; khi database schema thay đổi, chạy lại cùng lệnh. Nếu chỉ sửa generator/schema cục bộ mà không cần kết nối Supabase, chạy `npm.cmd run db:generate`.

Production cần đặt `NODE_ENV=production` trong môi trường chạy, sau đó:

```sh
npm run build
npm start
```

## Path alias

Code trong `src/` và tests dùng alias `@/*` trỏ tới `src/*`, ví dụ `@/config/env.js`. Alias được khai báo trong `tsconfig.json`; Vitest ánh xạ cùng alias trong `vitest.config.ts`. `npm run build` chạy `tsc-alias` sau TypeScript để đổi alias trong `dist/` thành import tương đối, nên `npm start` vẫn chạy trực tiếp bằng Node ESM và không cần runtime loader.

Kiểm tra khi server đã chạy:

```sh
curl http://localhost:3000/api/v1/health
```

```json
{ "status": "ok" }
```

Trên PowerShell có thể dùng `Invoke-RestMethod http://localhost:3000/api/v1/health` hoặc `curl.exe`. `/api/v1/health` là liveness; không query database mỗi request. Router API được mount tại `/api/v1` trong `app.ts`; module khai báo đường dẫn tương đối. `/health` cũ và `/api/v1` không có handler nên trả 404. Chưa triển khai `/ready` hay business routes.

## Swagger — chỉ trong development

Đặt `NODE_ENV=development` trong `.env`, điền cấu hình Supabase rồi chạy `npm.cmd run dev`. Với port mặc định:

- Swagger UI: [http://localhost:3000/docs/](http://localhost:3000/docs/).
- OpenAPI JSON: [http://localhost:3000/docs/openapi.json](http://localhost:3000/docs/openapi.json).

Swagger hiện mô tả `GET /api/v1/health`, request ID và schema lỗi chuẩn; có thể dùng **Try it out** để gọi health trên cùng server.

`app.ts` chỉ import và mount router `/docs` khi `env.NODE_ENV === 'development'`. Trong `test` và `production`, UI, JSON spec và toàn bộ assets dưới `/docs` không được mount; GET/HEAD trả JSON 404 chuẩn. Không có flag khác để mở Swagger ngoài development.

`swagger-ui-express` và types nằm trong `devDependencies`. Source của spec là [src/infrastructure/swagger/openapi.ts](src/infrastructure/swagger/openapi.ts); cập nhật file này khi thêm hoặc sửa API. UI lấy JS/CSS từ server hiện tại và không dùng dịch vụ validator bên ngoài.

## Cấu trúc

```text
src/
├── app.ts                      # Cấu hình Express và listen
├── config/env.ts               # Zod validate environment
├── infrastructure/
│   ├── database/supabase.ts    # Supabase client dùng chung với secret
│   ├── logger/logger.ts        # Winston, format và transport theo môi trường
│   └── swagger/                # OpenAPI spec và Swagger router chỉ dùng ở dev
├── shared/
│   ├── errors/                 # AppError, error codes và nhận diện lỗi PostgREST
│   ├── middleware/             # Request ID, validation, JSON 404 và error handler
│   └── types/express.d.ts      # Kiểu requestId và validated
├── routes/index.ts            # Mount module routes
├── services/                  # Tích hợp hệ thống bên thứ ba
└── modules/health/             # Controller và route /api/v1/health
tests/                         # HTTP, error, env, logger, Supabase SDK và Swagger
```

Theo yêu cầu bổ sung, [src/services/](src/services/README.md) dành cho tích hợp hệ thống bên thứ ba. Service nghiệp vụ vẫn nằm trong từng module tại `src/modules/<feature>/`; service của module sẽ gọi service tích hợp khi cần.

`src/app.ts` là entry point duy nhất. `createApp(env)` lắp Express; đoạn cuối file validate env, khởi tạo Supabase client rồi gọi `app.listen()`. Tests import `createApp(env)` để tạo app mà không gọi Supabase hoặc mở port ứng dụng.

Client dùng chung được export dưới tên `supabase` từ `src/infrastructure/database/supabase.ts`. Khi có feature, repository của feature gọi SDK này để truy cập dữ liệu. Client tắt lưu session, tự refresh token và đọc session từ URL; không dùng client đặc quyền này để đăng nhập user.

## Logging

Logger dùng Winston và chỉ được cấu hình trong nhánh chạy trực tiếp của `app.ts`; import `createApp(env)` trong test không tạo thư mục/file log. Hành vi theo môi trường:

- Development: console có màu và pretty files `logs/application-YYYY-MM-DD.log`, `logs/error-YYYY-MM-DD.log`.
- Test: logger im lặng và không tạo file.
- Production: pretty text không màu qua stdout/stderr, không phụ thuộc local persistent disk.

Mỗi entry có timestamp, level và message trên dòng đầu; metadata được JSON pretty-print ở các dòng tiếp theo. Stack, nếu có, nằm sau metadata và chỉ chứa call frames.

File được xoay theo ngày, tối đa 20 MB/file và giữ 14 ngày. `application` nhận `info`, `warn`, `error` theo `LOG_LEVEL`; file `error` chỉ nhận `error`. Runtime logs và audit files nằm trong `logs/` và không được commit.

HTTP 5xx được ghi với `requestId`, method, path, status và application error code; HTTP 4xx thông thường không ghi vào error log. Lỗi PostgREST bổ sung `dbCode` và `dbMessage` đã giới hạn/redact để điều tra nguyên nhân. Không truyền toàn bộ request/error vào logger và không ghi headers, cookie, request/response body, query, `details`, `hint`, token hay Supabase secret. Stack chỉ giữ call frames, bỏ dòng chứa raw error message.

## Request ID và xử lý lỗi

Mỗi response có `X-Request-Id`. ID upstream hợp lệ được dùng lại; nếu không thì middleware tạo UUID.

Mọi lỗi HTTP dùng chung response JSON:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Safe message",
    "details": {}
  },
  "requestId": "trace-id"
}
```

`details` chỉ xuất hiện khi có dữ liệu an toàn để trả cho client. Pipeline phân loại Zod validation, `AppError` nghiệp vụ, lỗi HTTP 4xx từ body parser, lỗi Supabase/PostgREST và lỗi hệ thống không xác định. JSON sai cú pháp trả 400, payload quá giới hạn trả 413, route không tồn tại trả JSON 404. Lỗi database thô và lỗi hệ thống trả thông báo chung, không lộ message, hint, stack hoặc chi tiết nội bộ.

Repository/service phải chuyển lỗi database có ý nghĩa nghiệp vụ thành `AppError`; error middleware không suy đoán business meaning từ mã database. Raw PostgREST error được ghi nội bộ như mô tả ở phần Logging nhưng client chỉ nhận `DATABASE_ERROR` và thông báo chung.

Ứng dụng cũng chưa có quản lý lifecycle riêng: không có graceful shutdown, signal/fatal-error handlers hoặc timeout chờ request.

## Kiểm thử và trạng thái

Bộ test kiểm tra health, JSON 404, request ID, CORS, Zod, toàn bộ nhánh error middleware, logger/rotation/redaction, headers xác thực của Supabase SDK và Swagger chỉ truy cập được trong development. SDK test dùng fetch giả lập, không kết nối Supabase thật và không tạo bảng.

Kết quả kiểm chứng và phạm vi còn cần xác minh được ghi trong [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md#9-trạng-thái-kiểm-chứng).
