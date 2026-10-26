# Sơ đồ đọc code backend

Tài liệu này hướng dẫn đọc implementation hiện tại. Bắt đầu bằng một request `/health` để thấy đường đi đầy đủ từ đầu vào đến response, sau đó đọc lỗi, validation và vòng đời server.

## 1. Thứ tự đọc đề xuất

Mũi tên trong sơ đồ này là **thứ tự đọc**, không phải thứ tự thực thi:

```mermaid
flowchart TD
    A["1. package.json — lệnh chạy"] --> B["2. app.ts — bản đồ middleware"]
    B --> C["3. routes/index.ts → health.routes.ts → health.controller.ts"]
    C --> D["4. shared/ — request ID, validation, lỗi"]
    D --> E["5. env.ts → logger.ts → postgres.ts"]
    E --> F["6. server.ts — start, shutdown, process errors"]
    F --> G["7. services/README.md — vị trí tích hợp bên thứ ba"]
    G --> H["8. tests/ — các tình huống cụ thể"]
```

| Bước | File cần đọc | Đọc xong cần trả lời được |
| --- | --- | --- |
| 1 | [package.json](package.json), sau đó xem [tsconfig.json](tsconfig.json) khi cần hiểu build | `dev`, `build`, `start`, `test` chạy gì? Source nằm ở `src/`, file build nằm ở đâu? |
| 2 | [src/app.ts](src/app.ts) | Request đi qua middleware theo thứ tự nào? Router được gắn ở đâu? Error handler nằm ở đâu? |
| 3 | [routes/index.ts](src/routes/index.ts) → [health.routes.ts](src/modules/health/health.routes.ts) → [health.controller.ts](src/modules/health/health.controller.ts) | `/health` được khai báo ở đâu, gọi hàm nào, trả response gì? |
| 4 | Các file trong `shared/` theo thứ tự chi tiết ở mục 4 bên dưới | Request ID được tạo thế nào? Dữ liệu đã validate nằm ở đâu? Lỗi trở thành response ra sao? |
| 5 | [env.ts](src/config/env.ts) → [logger.ts](src/infrastructure/logger/logger.ts) → [postgres.ts](src/infrastructure/database/postgres.ts) | Cấu hình hợp lệ là gì? Log đi đâu? Database pool được tạo, kiểm tra và đóng thế nào? |
| 6 | [server.ts](src/server.ts): đọc `start()` trước, `shutdown()` sau, rồi các `process.on(...)` | Khi nào HTTP port được mở? Nếu startup thất bại hoặc nhận tín hiệu tắt thì chuyện gì xảy ra? |
| 7 | [services/README.md](src/services/README.md) | Service nghiệp vụ và service tích hợp bên thứ ba sẽ nằm ở đâu? |
| 8 | [http.test.ts](tests/http.test.ts) → [env.test.ts](tests/env.test.ts) → [server.test.ts](tests/server.test.ts) → [logger.test.ts](tests/logger.test.ts) | Mỗi hành vi ở trên được kiểm chứng bằng tình huống nào? |

`server.ts` là entry point thực tế. Đặt nó ở bước 6 của lộ trình đọc để bạn đã hiểu các thành phần mà nó gọi.

## 2. Luồng khởi động thực tế

```mermaid
flowchart TD
    A["npm run dev"] --> B["tsx watch src/server.ts"]
    B --> C["Logger console ban đầu và process handlers"]
    C --> D["start(): import env.ts — dotenv + Zod"]
    D --> E["configureLogger(env)"]
    E --> F["Import postgres.ts — tạo Pool"]
    F --> G["connectDatabase(): lấy client rồi release"]
    G --> H["Import app.ts — lắp middleware và routes"]
    H --> I["createServer(app) → listen(PORT)"]
    I --> J["Log Server started — sẵn sàng nhận request"]
    D -- "Env sai" --> K["Log startup failure → shutdown → exit 1"]
    G -- "Kết nối thất bại" --> K
```

Đọc `start()` trong `server.ts` và lần theo từng hàm được gọi. `npm start` chạy `dist/server.js` đã build với cùng luồng. Một pool được tạo cho toàn process. HTTP port chỉ được mở sau khi kiểm tra kết nối database thành công.

`app.ts` cấu hình Express; nó không gọi `listen()` và không kết nối database. Việc import nó trong HTTP tests vì vậy không cần Supabase thật.

## 3. Luồng một HTTP request

```mermaid
flowchart TD
    A["HTTP request"] --> B["requestIdMiddleware — gắn ID"]
    B --> C["helmet — security headers"]
    C --> D["cors — CORS headers"]
    D -- "Preflight" --> P["204 response"]
    D -- "Request thông thường" --> E["express.json — đọc JSON, giới hạn 1 MB"]
    E --> F["routes/index.ts"]
    E -- "JSON lỗi / quá lớn" --> X["errorHandlerMiddleware"]
    F -- "GET /health" --> G["health.routes.ts"]
    G --> H["health.controller.ts: getHealth"]
    H --> I["200: status = ok"]
    F -- "Không khớp route" --> N["notFoundMiddleware → AppError 404"]
    N --> X
    X --> Y["Response lỗi: success, error, requestId"]
```

Khi đọc `app.ts`, theo dõi từng dòng `app.use(...)`. Trong các middleware của dự án, `next()` chuyển sang bước tiếp theo; `next(error)` chuyển vào luồng xử lý lỗi. Controller health gọi `res.json(...)` và kết thúc response, không tiếp tục đến middleware 404.

`GET /health` hiện không có business service/repository, không gọi bên thứ ba và không query database mỗi request. Database đã được kiểm tra ở startup; health là kiểm tra process đang chạy.

## 4. Đọc phần dùng chung như thế nào?

Đọc các file theo thứ tự sau:

| Thứ tự | File | Điểm cần theo dõi |
| --- | --- | --- |
| 1 | [request-id.middleware.ts](src/shared/middleware/request-id.middleware.ts) | Đọc header `x-request-id`, kiểm tra format, tạo UUID nếu cần; gán `req.requestId` và response header. |
| 2 | [express.d.ts](src/shared/types/express.d.ts) | Khai báo type bổ sung cho `requestId` và `validated`. File type không tự tạo dữ liệu khi chạy; middleware mới gán giá trị. |
| 3 | [validate.middleware.ts](src/shared/middleware/validate.middleware.ts) | Nhận schema, parse `body/params/query`, lưu kết quả tại `req.validated`, gọi `next()` khi hợp lệ. |
| 4 | [error-codes.ts](src/shared/errors/error-codes.ts) → [app-error.ts](src/shared/errors/app-error.ts) | Code lỗi cho client; các field `statusCode`, `code`, `isOperational`, `details`, `cause`. |
| 5 | [not-found.middleware.ts](src/shared/middleware/not-found.middleware.ts) | Ví dụ cụ thể tạo `AppError` và truyền vào error handler. |
| 6 | [error-handler.middleware.ts](src/shared/middleware/error-handler.middleware.ts) | Phân loại lỗi → chọn HTTP status/code → log nếu là 5xx → trả response chung. |

Middleware `validate()` đã được triển khai nhưng **chưa gắn vào route production nào**. `/health` không cần schema đầu vào. Để xem validation hoạt động, đọc route `/input/:id` được dựng riêng trong `tests/http.test.ts`:

```text
Request có body/params/query
→ validate({ body, params, query })
→ Zod parse/transform
├── Hợp lệ → req.validated → handler
└── Sai → ZodError → error handler → HTTP 400
```

Các route `/input/:id`, `/expected`, `/unexpected` trong HTTP tests chỉ là tình huống kiểm thử; chúng không được mount vào app production.

Trong error handler, lần theo ba trường hợp chính:

- `ZodError`: trả `400 VALIDATION_ERROR` với thông tin trường dữ liệu sai.
- `AppError` operational có status hợp lệ: dùng status/code đã khai báo; 5xx vẫn ẩn message/details nội bộ.
- Lỗi không mong đợi hoặc không operational: trả `500 INTERNAL_SERVER_ERROR`, ghi log để điều tra.

HTTP 4xx thông thường không được ghi thành error log. Khi đọc log 5xx, dùng `requestId` để đối chiếu với ID client nhận được.

## 5. Luồng tắt server

Sau khi hiểu `start()`, quay lại đọc `shutdown()` và các handler ở `server.ts`:

```text
SIGINT / SIGTERM
→ shutdown()
→ ngừng nhận request mới, chờ request đang xử lý
→ disconnectDatabase() → pool.end()
→ log Server stopped
→ flushLogger() → chờ log ghi xong
→ exit 0
```

`uncaughtException`, `unhandledRejection`, lỗi startup hoặc lỗi HTTP server dẫn đến shutdown với mã thoát `1`. Có cờ chống đóng lặp và deadline 10 giây; quá deadline thì buộc thoát mã `1`.

Điểm cần đọc kỹ trong `logger.ts`: `flushLogger()` chờ cả Winston và underlying file streams. Đây là bước bảo đảm log cuối được ghi trước khi process thoát trong shutdown bình thường.

## 6. Vị trí của service khi có nghiệp vụ sau này

Sơ đồ dưới là hướng mở rộng đã ghi trong tài liệu. Hiện chưa có các service/repository nghiệp vụ hay client bên thứ ba này:

```text
Controller của module
    ↓
modules/<feature>/*.service.ts — nghiệp vụ
    ├── Repository của module → pg.Pool → PostgreSQL
    └── src/services/ → API/SDK của hệ thống bên thứ ba
```

Khi đọc dự án hiện tại, chỉ cần biết vị trí và trách nhiệm này. `src/services/` hiện chứa README hướng dẫn.

## 7. Dùng tests để tự kiểm tra mức độ hiểu

| Đọc test | Thử giải thích trước khi xem assertion |
| --- | --- |
| `http.test.ts` | `/health`, đường dẫn không tồn tại, JSON sai và lỗi async sẽ trả gì? ID ở response liên hệ với log như thế nào? |
| `env.test.ts` | PORT hoặc DATABASE_URL sai thì schema chấp nhận hay từ chối? |
| `server.test.ts` | Tắt server khi request chưa xong thì pool đóng lúc nào? Fatal error làm process thoát mã bao nhiêu? |
| `logger.test.ts` | Info/error được ghi vào file nào? Đổi ngày hoặc shutdown thì log được xử lý thế nào? |

`tests/fixtures/server-process.mjs` hỗ trợ test lifecycle: chạy server trong process con, mock I/O PostgreSQL và gửi sự kiện kiểm thử qua IPC. Nó không phải entry point production.

Các lệnh kiểm tra:

```sh
npm.cmd run typecheck
npm.cmd test
```

Đọc [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) khi cần tra cứu toàn bộ cấu trúc và các quyết định hiện tại; đọc [README.md](README.md) khi cần cấu hình/chạy ứng dụng.
