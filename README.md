# Chatbot Backend — nền tảng API

Backend theo [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md): **Node.js + Express 5 + TypeScript strict + PostgreSQL (`pg`) + Zod + Winston**.

Giai đoạn hiện tại chỉ có nền tảng và `GET /health`. Chưa có nghiệp vụ chatbot, authentication, bảng dữ liệu hay ORM.

**Tài liệu tổng thể để chatbot/developer đọc ở lần tiếp theo:** [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md). File này mô tả cấu trúc thực tế, trách nhiệm từng file, luồng xử lý, cấu hình, quy ước và giới hạn kiểm chứng.

**Lộ trình đọc code và sơ đồ luồng:** [CODE_READING_GUIDE.md](CODE_READING_GUIDE.md), gồm thứ tự đọc file, startup, HTTP request, xử lý lỗi và shutdown.

## Yêu cầu

- Node.js từ `22.12.0`; môi trường triển khai này dùng Node.js `24.18.0`.
- npm.
- PostgreSQL trên Supabase và connection string hợp lệ.

## Cài đặt và chạy

```sh
npm ci
```

Nếu chưa có `.env`, sao chép `.env.example` thành `.env`. Bản khởi tạo đã có `.env` nhưng để trống `DATABASE_URL` vì chưa được cung cấp credentials.

Điền `DATABASE_URL` trong `.env` bằng PostgreSQL connection string từ Supabase → **Connect**. Đây là database URL, không phải Supabase Project URL hay API key. Mã hóa URL các ký tự đặc biệt trong password. Theo [hướng dẫn kết nối Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres), dùng direct connection nếu mạng hỗ trợ hoặc session pooler nếu môi trường chỉ có IPv4.

Thiết lập TLS trong connection string theo cấu hình database, ví dụ `sslmode=verify-full` và CA phù hợp khi cần. `pg` đọc các tham số SSL trong connection string; xem [tài liệu SSL của node-postgres](https://node-postgres.com/features/ssl). Code không hardcode chế độ bỏ xác minh chứng chỉ.

```sh
npm run dev
```

PowerShell trên máy đang chặn `npm.ps1`: dùng **`npm.cmd`** thay cho `npm`, ví dụ `npm.cmd run dev`. Không cần thay execution policy.

Server validate env, kiểm tra kết nối database rồi mới mở HTTP port. Thiếu/sai env hoặc database không kết nối được sẽ làm startup thất bại; không có chế độ tự bỏ qua database.

## Cấu hình môi trường

| Biến | Giá trị mặc định | Ý nghĩa |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, `production` |
| `PORT` | `3000` | Số nguyên `1–65535` |
| `DATABASE_URL` | Bắt buộc | URL `postgres://` hoặc `postgresql://` |
| `LOG_LEVEL` | `info` | `error`, `warn`, `info`, `debug` |
| `LOG_DIR` | `logs` | Thư mục log, tính từ thư mục chạy process nếu là đường dẫn tương đối |
| `CORS_ORIGIN` | Bắt buộc | Một origin HTTP(S) đầy đủ, không có path/trailing slash, hoặc `*` |

`.env.example` đặt `CORS_ORIGIN=http://localhost:5173`; đổi thành origin của frontend thực tế. Biến môi trường của process được ưu tiên hơn `.env`. Không commit `.env`.

## Các lệnh

| Lệnh | Công dụng |
| --- | --- |
| `npm run dev` | Chạy TypeScript bằng `tsx watch` |
| `npm run typecheck` | Kiểm tra strict types của source và tests |
| `npm run build` | Biên dịch `src/` sang `dist/` |
| `npm start` | Chạy `dist/server.js`; phải build trước |
| `npm test` | Build và chạy Vitest/Supertest |

Production cần đặt `NODE_ENV=production` trong môi trường chạy, sau đó:

```sh
npm run build
npm start
```

Kiểm tra khi server đã chạy:

```sh
curl http://localhost:3000/health
```

```json
{ "status": "ok" }
```

Trên PowerShell có thể dùng `Invoke-RestMethod http://localhost:3000/health` hoặc `curl.exe`. `/health` là liveness; không query database mỗi request. Chưa triển khai `/ready` hay `/api/v1` business routes.

## Cấu trúc

```text
src/
├── app.ts                      # Express và middleware; không listen
├── server.ts                   # Startup, process errors, graceful shutdown
├── config/env.ts               # Zod validate environment
├── infrastructure/
│   ├── database/postgres.ts    # Một PostgreSQL Pool dùng chung
│   └── logger/logger.ts        # Winston, rotation, flush
├── shared/
│   ├── errors/                 # AppError và error codes
│   ├── middleware/             # Request ID, validation, 404, error handler
│   └── types/express.d.ts      # Kiểu requestId và validated
├── routes/index.ts            # Mount module routes
├── services/                  # Tích hợp hệ thống bên thứ ba
└── modules/health/             # Controller và route /health
tests/                         # HTTP, env, logging, lifecycle
logs/                          # Runtime logs; chỉ .gitkeep được đưa vào Git
```

Theo yêu cầu bổ sung, [src/services/](src/services/README.md) dành cho tích hợp hệ thống bên thứ ba. Service nghiệp vụ vẫn nằm trong từng module tại `src/modules/<feature>/`; service của module sẽ gọi service tích hợp khi cần.

## Logging và xử lý lỗi

- Console luôn có log; production dùng JSON để nền tảng thu thập stdout/stderr.
- `application-YYYY-MM-DD.log` chứa `info/warn/error` theo `LOG_LEVEL`; `error-YYYY-MM-DD.log` chỉ chứa `error`. `debug` chỉ ra console khi bật.
- Rotation theo ngày và khi file vượt khoảng `20 MB`; retention `14 ngày`. Không xóa file audit của rotation nếu cần tiếp tục quản lý retention.
- File logs cần persistent disk để lưu lâu dài; cloud runtime cần thu thập stdout/stderr.
- Không log request/response body, headers, cookie, password, token hoặc nguyên văn exception/cause. Stack chỉ giữ các dòng call site để debug.
- Lỗi 5xx được log cùng request ID, method, path không có query string, status và code. Lỗi validation/404/4xx thông thường không ghi `error`.
- Mỗi response có `X-Request-Id`. ID upstream hợp lệ được dùng lại; nếu không thì tạo UUID.

Tất cả lỗi dùng cùng contract:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  },
  "requestId": "..."
}
```

Validation dùng HTTP `400`, có thêm `error.details`. Stack và nội dung nội bộ không trả về client kể cả development. JSON lỗi cú pháp trả `400`, body quá `1 MB` trả `413`, encoding không hỗ trợ trả `415` theo cùng contract.

`SIGINT`/`SIGTERM`: ngừng nhận request → chờ request hiện tại → đóng pool → flush log → thoát. Thời hạn shutdown là `10 giây`; hết hạn sẽ thoát mã `1`. Fatal process errors cũng đóng tài nguyên rồi thoát mã `1`.

## Kiểm thử và trạng thái

Bộ test kiểm tra health, 404, request ID, CORS, JSON limit, Zod, AppError, async error, log rotation, lưu log cuối và vòng đời server. Test vòng đời chạy server đã build với HTTP socket thật nhưng **mock I/O của PostgreSQL**, không truy cập Supabase và không tạo bảng.

Kết quả kiểm chứng và phạm vi còn cần xác minh được ghi trong [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md#9-trạng-thái-kiểm-chứng).
