# Hướng dẫn đọc dự án

Đọc [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) trước khi thay đổi code. Đây là tài liệu tổng thể về cấu trúc, luồng xử lý, quy ước và trạng thái kiểm chứng hiện tại.

Đọc [README.md](README.md) để chạy dự án và [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md) khi cần đối chiếu yêu cầu gốc. `PLAN ONLY` ở mục 55 là trạng thái lịch sử; yêu cầu triển khai tiếp theo đã cho phép xây dựng foundation.

Giữ phạm vi theo yêu cầu người dùng. Chưa tự triển khai nghiệp vụ chatbot/auth/AI hoặc thêm technology ngoài plan. Khi thay đổi cấu trúc/hành vi, cập nhật `PROJECT_CONTEXT.md` và README tương ứng.

Yêu cầu bổ sung đã được áp dụng: `src/services/` dành cho tích hợp các hệ thống bên thứ ba. Service nghiệp vụ vẫn đặt trong từng module. Chưa có yêu cầu triển khai tích hợp cụ thể.

Swagger đã được người dùng yêu cầu bổ sung sau plan gốc. Chỉ import/mount `/docs` khi `NODE_ENV=development`; giữ UI, spec và assets không truy cập được trong test/production. Khi sửa API, cập nhật `src/infrastructure/swagger/openapi.ts` tương ứng.

Theo yêu cầu đơn giản hóa của người dùng, `src/app.ts` là entry point duy nhất: validate env, khởi tạo Supabase SDK, tạo Express và `listen`. Hiện chưa cần quản lý lifecycle: không thêm graceful shutdown, signal/fatal-error handlers hoặc timeout drain request. Không tạo lại `server.ts` hay các cơ chế này theo plan cũ khi chưa được yêu cầu. HTTP tests dùng `createApp(env)`; import hàm này không tự khởi động ứng dụng.

Implementation logger và custom error middleware/404 middleware đã được gỡ để người dùng tự viết. Không tự khôi phục các phần này khi chưa được yêu cầu. Giữ nguyên dependency `winston` và `winston-daily-rotate-file` trong package.

Truy cập dữ liệu dùng `createAdminClient` từ `@supabase/server/core` với `SUPABASE_URL` và `SUPABASE_SECRET_KEY`, tạo client Supabase SDK thay cho `pg`/`DATABASE_URL` trong plan gốc. Client dùng chung nằm ở `src/infrastructure/database/supabase.ts`, chỉ dùng phía backend. Không đưa secret key vào frontend, Swagger hoặc log; không đăng nhập user trên client admin. `SUPABASE_PUBLISHABLE_KEY` và `SUPABASE_JWKS_URL` là tùy chọn chuẩn bị cho auth; chưa có middleware xác thực request. Khi có nghiệp vụ, repository gọi SDK và backend tự kiểm tra quyền truy cập dữ liệu.

<!-- postman-cli:installation:start -->
Postman CLI is installed on this device, and can be used for API Engineering work.
<!-- postman-cli:installation:end -->
