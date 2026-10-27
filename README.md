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
```

Lấy project URL và key từ Supabase Dashboard. Dự án không còn dùng `DATABASE_URL`, mật khẩu PostgreSQL hoặc package `pg`.

`secret` chỉ được dùng ở backend, không đưa vào frontend, Swagger hoặc log. Key này bỏ qua RLS; khi bổ sung nghiệp vụ có user, backend phải tự kiểm tra quyền truy cập dữ liệu. [Tài liệu API keys](https://supabase.com/docs/guides/getting-started/api-keys)

```sh
npm run dev
```

Khi server đã lắng nghe, console hiển thị thêm dòng **SERVER STARTED ON PORT 3000** màu xanh lá, in đậm (port theo cấu hình).

PowerShell trên máy đang chặn `npm.ps1`: dùng **`npm.cmd`** thay cho `npm`, ví dụ `npm.cmd run dev`. Không cần thay execution policy.

Server validate env, khởi tạo Supabase client rồi mở HTTP port. Khởi tạo SDK không gửi request kiểm tra key hoặc query bảng. `/api/v1/health` chỉ xác nhận ứng dụng đang chạy; việc xác thực key/kết nối thật diễn ra khi có lời gọi Supabase.

## Cấu hình môi trường

| Biến | Giá trị mặc định | Ý nghĩa |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, `production` |
| `PORT` | `3000` | Số nguyên `1–65535` |
| `SUPABASE_URL` | Bắt buộc | Project URL HTTP(S), ví dụ `https://your-project.supabase.co` |
| `SUPABASE_SECRET_KEY` | Bắt buộc | Key backend dạng `sb_secret_...`, không dùng giá trị bị che |
| `SUPABASE_PUBLISHABLE_KEY` | Tùy chọn | Key dạng `sb_publishable_...`, chuẩn bị cho auth |
| `SUPABASE_JWKS_URL` | Tùy chọn | URL HTTPS của JWKS, chuẩn bị cho auth |
| `CORS_ORIGIN` | Bắt buộc | Một origin HTTP(S) đầy đủ, không có path/trailing slash, hoặc `*` |

`.env.example` đặt `CORS_ORIGIN=http://localhost:5173`; đổi thành origin của frontend thực tế. Biến môi trường của process được ưu tiên hơn `.env`. Không commit `.env`.

## Các lệnh

| Lệnh | Công dụng |
| --- | --- |
| `npm run dev` | Chạy `src/app.ts` bằng `tsx watch` |
| `npm run typecheck` | Kiểm tra strict types của source và tests |
| `npm run build` | Biên dịch `src/` sang `dist/` |
| `npm start` | Chạy `dist/app.js`; phải build trước |
| `npm test` | Build và chạy Vitest/Supertest |

Production cần đặt `NODE_ENV=production` trong môi trường chạy, sau đó:

```sh
npm run build
npm start
```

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

Swagger hiện mô tả `GET /api/v1/health` và request ID; có thể dùng **Try it out** để gọi health trên cùng server.

`app.ts` chỉ import và mount router `/docs` khi `env.NODE_ENV === 'development'`. Trong `test` và `production`, UI, JSON spec và toàn bộ assets dưới `/docs` không được mount; GET/HEAD trả 404 mặc định của Express. Không có flag khác để mở Swagger ngoài development.

`swagger-ui-express` và types nằm trong `devDependencies`. Source của spec là [src/infrastructure/swagger/openapi.ts](src/infrastructure/swagger/openapi.ts); cập nhật file này khi thêm hoặc sửa API. UI lấy JS/CSS từ server hiện tại và không dùng dịch vụ validator bên ngoài.

## Cấu trúc

```text
src/
├── app.ts                      # Cấu hình Express và listen
├── config/env.ts               # Zod validate environment
├── infrastructure/
│   ├── database/supabase.ts    # Supabase client dùng chung với secret
│   └── swagger/                # OpenAPI spec và Swagger router chỉ dùng ở dev
├── shared/
│   ├── errors/                 # AppError và error codes
│   ├── middleware/             # Request ID và validation
│   └── types/express.d.ts      # Kiểu requestId và validated
├── routes/index.ts            # Mount module routes
├── services/                  # Tích hợp hệ thống bên thứ ba
└── modules/health/             # Controller và route /api/v1/health
tests/                         # HTTP, env, Supabase SDK và Swagger
```

Theo yêu cầu bổ sung, [src/services/](src/services/README.md) dành cho tích hợp hệ thống bên thứ ba. Service nghiệp vụ vẫn nằm trong từng module tại `src/modules/<feature>/`; service của module sẽ gọi service tích hợp khi cần.

`src/app.ts` là entry point duy nhất. `createApp(env)` lắp Express; đoạn cuối file validate env, khởi tạo Supabase client rồi gọi `app.listen()`. Tests import `createApp(env)` để tạo app mà không gọi Supabase hoặc mở port ứng dụng.

Client dùng chung được export dưới tên `supabase` từ `src/infrastructure/database/supabase.ts`. Khi có feature, repository của feature gọi SDK này để truy cập dữ liệu. Client tắt lưu session, tự refresh token và đọc session từ URL; không dùng client đặc quyền này để đăng nhập user.

## Request ID và xử lý lỗi

Mỗi response có `X-Request-Id`. ID upstream hợp lệ được dùng lại; nếu không thì middleware tạo UUID.

Hiện dự án không có implementation logger, custom 404 middleware hoặc error-handling middleware. Các lỗi chưa được route xử lý sẽ dùng hành vi mặc định của Express cho đến khi chủ dự án bổ sung implementation mới. Dependency `winston` và `winston-daily-rotate-file` vẫn được giữ trong `package.json` theo yêu cầu.

Ứng dụng cũng chưa có quản lý lifecycle riêng: không có graceful shutdown, signal/fatal-error handlers hoặc timeout chờ request.

## Kiểm thử và trạng thái

Bộ test kiểm tra health, 404 mặc định, request ID, CORS, Zod, headers xác thực của Supabase SDK và Swagger chỉ truy cập được trong development. SDK test dùng fetch giả lập, không kết nối Supabase thật và không tạo bảng. Logger và custom error middleware chưa có test vì implementation tương ứng đã được gỡ theo yêu cầu.

Kết quả kiểm chứng và phạm vi còn cần xác minh được ghi trong [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md#9-trạng-thái-kiểm-chứng).
