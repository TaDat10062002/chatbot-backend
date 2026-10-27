# Sơ đồ đọc code backend

Tài liệu này hướng dẫn đọc implementation hiện tại. Bắt đầu bằng một request `/api/v1/health` để thấy đường đi đầy đủ từ đầu vào đến response, sau đó đọc lỗi, validation và đoạn khởi động cơ bản.

## 1. Thứ tự đọc đề xuất

Mũi tên trong sơ đồ này là **thứ tự đọc**, không phải thứ tự thực thi:

```mermaid
flowchart TD
    A["1. package.json — lệnh chạy"] --> B["2. app.ts: createApp — bản đồ middleware"]
    B --> C["3. routes/index.ts → health.routes.ts → health.controller.ts"]
    C --> D["4. shared/ — request ID, validation, lỗi"]
    D --> E["5. env.ts → logger.ts → supabase.ts"]
    E --> F["6. app.ts: đoạn khởi động và listen"]
    F --> G["7. services/README.md — vị trí tích hợp bên thứ ba"]
    G --> H["8. tests/ — các tình huống cụ thể"]
```

| Bước | File cần đọc | Đọc xong cần trả lời được |
| --- | --- | --- |
| 1 | [package.json](package.json), sau đó xem [tsconfig.json](tsconfig.json) khi cần hiểu build | `dev`, `build`, `start`, `test` chạy gì? Source nằm ở `src/`, file build nằm ở đâu? |
| 2 | [src/app.ts](src/app.ts): phần `createApp(env)` | Request đi qua middleware theo thứ tự nào? Router được gắn ở đâu? Vì sao Swagger chỉ được import/mount khi development? Error handler nằm ở đâu? |
| 3 | [routes/index.ts](src/routes/index.ts) → [health.routes.ts](src/modules/health/health.routes.ts) → [health.controller.ts](src/modules/health/health.controller.ts) | `/api/v1/health` được khai báo ở đâu, gọi hàm nào, trả response gì? |
| 4 | Các file trong `shared/` theo thứ tự chi tiết ở mục 4 bên dưới | Request ID được tạo thế nào? Dữ liệu đã validate nằm ở đâu? Lỗi trở thành response ra sao? |
| 5 | [env.ts](src/config/env.ts) → [logger.ts](src/infrastructure/logger/logger.ts) → [supabase.ts](src/infrastructure/database/supabase.ts) | Cấu hình hợp lệ là gì? Log đi đâu? Client SDK dùng project URL và secret key như thế nào? |
| 6 | Quay lại `src/app.ts`: đoạn cuối file từ guard đến `app.listen()` | Khi nào HTTP port được mở? Vì sao import hàm tạo app trong test không khởi động server? |
| 7 | [services/README.md](src/services/README.md) | Service nghiệp vụ và service tích hợp bên thứ ba sẽ nằm ở đâu? |
| 8 | [http.test.ts](tests/http.test.ts) → [env.test.ts](tests/env.test.ts) → [supabase.test.ts](tests/supabase.test.ts) → [logger.test.ts](tests/logger.test.ts) → [swagger.test.ts](tests/swagger.test.ts) | Mỗi hành vi ở trên được kiểm chứng bằng tình huống nào? |

`app.ts` là entry point duy nhất. Đọc phần tạo Express ở bước 2, sau đó quay lại đoạn khởi động ở bước 6 khi đã hiểu các thành phần mà nó gọi.

## 2. Luồng khởi động thực tế

```mermaid
flowchart TD
    A["npm run dev"] --> B["tsx watch src/app.ts"]
    B --> C["Guard: file đang được chạy trực tiếp"]
    C --> D["Import env.ts — dotenv + Zod"]
    D --> E["configureLogger(env)"]
    E --> F["Import supabase.ts — tạo SDK client"]
    F --> H["createApp(env) — lắp middleware và routes"]
    H --> I["app.listen(PORT)"]
    I --> J["Log Server started — sẵn sàng nhận request"]
    D -- "Env sai" --> K["Node báo lỗi startup; không mở HTTP port"]
```

Đọc đoạn cuối `app.ts` và lần theo từng hàm được gọi. `npm start` chạy `dist/app.js` đã build với cùng luồng. `supabase.ts` gọi `createAdminClient` từ `@supabase/server/core` với URL và `SUPABASE_SECRET_KEY` đã validate. Một client được tạo cho toàn process. Khởi tạo SDK chưa gửi request kiểm tra key/database. Publishable key và JWKS URL được khai báo để chuẩn bị cho auth; chưa có middleware xác thực request.

Guard ở cuối `app.ts` chỉ chạy phần cấu hình môi trường/logger, khởi tạo SDK và listen khi file được chạy trực tiếp. HTTP tests import hàm `createApp(env)` và gọi riêng hàm này, nên không gọi Supabase hay mở port ứng dụng. Hiện không có hàm start/shutdown hoặc custom process handlers.

Khi đọc `app.ts`, chú ý nhánh `if (env.NODE_ENV === 'development')`: nhánh này dynamic import [swagger.ts](src/infrastructure/swagger/swagger.ts) rồi mount `/docs`. Ở test/production, cả import và mount đều được bỏ qua. [openapi.ts](src/infrastructure/swagger/openapi.ts) chứa tài liệu API hiện tại; không cần xem Swagger như một lớp xử lý nghiệp vụ.

## 3. Luồng một HTTP request

```mermaid
flowchart TD
    A["HTTP request"] --> B["requestIdMiddleware — gắn ID"]
    B --> C["helmet — security headers"]
    C --> D["cors — CORS headers"]
    D -- "Preflight" --> P["204 response"]
    D -- "Request thông thường" --> E["express.json — đọc JSON, giới hạn 1 MB"]
    E --> S{"Development và URL tài liệu /docs?"}
    S -- "Có" --> T["Swagger router: UI / spec / assets"]
    S -- "Không" --> F["/api/v1 → routes/index.ts"]
    E -- "JSON lỗi / quá lớn" --> X["errorHandlerMiddleware"]
    F -- "GET /api/v1/health" --> G["health.routes.ts"]
    G --> H["health.controller.ts: getHealth"]
    H --> I["200: status = ok"]
    F -- "Không khớp route" --> N["notFoundMiddleware → AppError 404"]
    N --> X
    X --> Y["Response lỗi: success, error, requestId"]
```

Khi đọc `app.ts`, theo dõi từng dòng `app.use(...)`. Trong các middleware của dự án, `next()` chuyển sang bước tiếp theo; `next(error)` chuyển vào luồng xử lý lỗi. Controller health gọi `res.json(...)` và kết thúc response, không tiếp tục đến middleware 404.

`GET /api/v1/health` hiện không có business service/repository, không gọi Supabase và không query database. Health là kiểm tra process đang chạy, không xác nhận project URL/key có hoạt động với Supabase thật hay không.

Swagger UI ở `/docs/`, JSON spec ở `/docs/openapi.json`. Trong test/production, các URL tài liệu không có router tương ứng nên đi đến 404. Trên Swagger UI, **Try it out** gửi một request mới tới `/api/v1/health`, đi qua luồng HTTP thông thường ở trên.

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

Middleware `validate()` đã được triển khai nhưng **chưa gắn vào route production nào**. `/api/v1/health` không cần schema đầu vào. Để xem validation hoạt động, đọc route `/input/:id` được dựng riêng trong `tests/http.test.ts`:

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

## 5. Vị trí của service khi có nghiệp vụ sau này

Sơ đồ dưới là hướng mở rộng đã ghi trong tài liệu. Hiện chưa có các service/repository nghiệp vụ hay client bên thứ ba này:

```text
Controller của module
    ↓
modules/<feature>/*.service.ts — nghiệp vụ
    ├── Repository của module → Supabase SDK → Supabase Data API
    └── src/services/ → API/SDK của hệ thống bên thứ ba
```

Khi đọc dự án hiện tại, chỉ cần biết vị trí và trách nhiệm này. `src/services/` hiện chứa README hướng dẫn.

## 6. Dùng tests để tự kiểm tra mức độ hiểu

| Đọc test | Thử giải thích trước khi xem assertion |
| --- | --- |
| `http.test.ts` | `/api/v1/health`, đường dẫn không tồn tại, JSON sai và lỗi async sẽ trả gì? ID ở response liên hệ với log như thế nào? |
| `env.test.ts` | PORT hoặc SUPABASE_URL sai, secret key trống thì schema chấp nhận hay từ chối? |
| `supabase.test.ts` | SDK có gửi đúng header xác thực không? Việc khởi tạo client có gọi network không? |
| `logger.test.ts` | Info/error được ghi vào file nào? Đổi ngày thì log được xử lý thế nào? |
| `swagger.test.ts` | UI/spec/assets có mở trong development và đều trả 404 trong test/production không? |

Tests tạo Express app riêng; phần quản lý lifecycle và các tests tương ứng đã được bỏ theo yêu cầu hiện tại.

Các lệnh kiểm tra:

```sh
npm.cmd run typecheck
npm.cmd test
```

Đọc [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) khi cần tra cứu toàn bộ cấu trúc và các quyết định hiện tại; đọc [README.md](README.md) khi cần cấu hình/chạy ứng dụng.
