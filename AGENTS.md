# Hướng dẫn bắt buộc cho AI

Các quy tắc dưới đây áp dụng cho mọi tác vụ trong repository này.

## Luôn lập kế hoạch trước khi làm

- Trước mọi hành động làm thay đổi trạng thái dự án, phải kiểm tra các file liên quan và trình bày kế hoạch cụ thể cho người dùng.
- Kế hoạch phải nêu rõ phạm vi, file dự kiến bị ảnh hưởng, cách kiểm chứng, rủi ro và conflict nếu có.
- Chỉ được bắt đầu sửa code, cài dependency, chạy migration hoặc thực hiện hành động ghi khác sau khi đã trình bày kế hoạch. Việc đọc và phân tích để lập kế hoạch được phép thực hiện trước.
- Sau khi đã trình bày kế hoạch, có thể tiếp tục thực hiện yêu cầu nếu người dùng không yêu cầu `PLAN ONLY` và không có conflict cần người dùng quyết định.

## STRICT — Không sửa backend business rule

- Tuyệt đối không thêm, xóa, viết lại, diễn giải lại hoặc thay đổi backend business rule.
- Phải giữ nguyên hành vi backend hiện có, validation semantics, authorization decisions, domain constraints, calculations, workflows và API business outcomes.
- Refactor, sửa bug, viết test, thay đổi kiến trúc hoặc infrastructure cũng không được làm thay đổi business rule, kể cả thay đổi hành vi ngoài ý muốn.
- Nếu một yêu cầu cần thay đổi backend business rule thì phải dừng trước khi sửa, chỉ rõ rule bị ảnh hưởng và báo conflict cho người dùng. Không tự suy đoán hoặc tự triển khai rule thay thế.
- Không tự suy diễn business rule còn thiếu và không tự implement chatbot/business logic chưa được định nghĩa rõ.

## Source of truth

- Phải đọc [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md) trước khi phân tích, lập kế hoạch hoặc thay đổi dự án.
- Dùng `BACKEND_ARCHITECTURE_PLAN.md` làm source of truth để hiểu backend architecture, project structure, technology choices, implementation phases, scope và constraints.
- Không dùng tài liệu `.md` khác làm nguồn thay thế cho architecture hoặc project structure.
- Nếu code hoặc yêu cầu hiện tại conflict với source of truth mà không thuộc ngoại lệ đã ghi, phải báo conflict trong kế hoạch và dừng trước khi thay đổi code.

## Đồng bộ cấu trúc dự án

- Khi cấu trúc dự án thay đổi, bắt buộc cập nhật đồng bộ [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md) trong cùng tác vụ.
- Thay đổi cấu trúc bao gồm: thêm, xóa, di chuyển hoặc đổi tên thư mục/file có vai trò kiến trúc; thay đổi module/layer; thay đổi entry point; thay đổi vị trí của route, validation, service, repository hoặc infrastructure.
- Phần cây thư mục, mô tả trách nhiệm layer, dependency flow và các quy tắc liên quan trong source of truth phải phản ánh đúng cấu trúc mới sau thay đổi.
- Không được xem tác vụ hoàn thành nếu code và `BACKEND_ARCHITECTURE_PLAN.md` chưa đồng bộ.
- Nếu thay đổi cấu trúc conflict với source of truth hiện tại, phải nêu conflict trong kế hoạch và chỉ cập nhật sau khi người dùng chấp thuận thay đổi kiến trúc.

## Hướng dẫn dự án

Giữ phạm vi theo yêu cầu người dùng. Chưa tự triển khai nghiệp vụ chatbot/auth/AI hoặc thêm technology ngoài plan.

Yêu cầu bổ sung đã được áp dụng: `src/services/` dành cho tích hợp các hệ thống bên thứ ba. Service nghiệp vụ vẫn đặt trong từng module. Chưa có yêu cầu triển khai tích hợp cụ thể.

Swagger đã được người dùng yêu cầu bổ sung sau plan gốc. Chỉ import/mount `/docs` khi `NODE_ENV=development`; giữ UI, spec và assets không truy cập được trong test/production. Khi sửa API, cập nhật `src/infrastructure/swagger/openapi.ts` tương ứng.

Theo yêu cầu đơn giản hóa của người dùng, `src/app.ts` là entry point duy nhất: validate env, khởi tạo Supabase SDK, tạo Express và `listen`. Hiện chưa cần quản lý lifecycle: không thêm graceful shutdown, signal/fatal-error handlers hoặc timeout drain request. Không tạo lại `server.ts` hay các cơ chế này theo plan cũ khi chưa được yêu cầu. HTTP tests dùng `createApp(env)`; import hàm này không tự khởi động ứng dụng.

Implementation logger và custom error middleware/404 middleware đã được gỡ để người dùng tự viết. Không tự khôi phục các phần này khi chưa được yêu cầu. Giữ nguyên dependency `winston` và `winston-daily-rotate-file` trong package.

Truy cập dữ liệu dùng `createAdminClient` từ `@supabase/server/core` với `SUPABASE_URL` và `SUPABASE_SECRET_KEY`, tạo client Supabase SDK thay cho `pg`/`DATABASE_URL` trong plan gốc. Client dùng chung nằm ở `src/infrastructure/database/supabase.ts`, chỉ dùng phía backend. Không đưa secret key vào frontend, Swagger hoặc log; không đăng nhập user trên client admin. `SUPABASE_PUBLISHABLE_KEY` và `SUPABASE_JWKS_URL` là tùy chọn chuẩn bị cho auth; chưa có middleware xác thực request. Khi có nghiệp vụ, repository gọi SDK và backend tự kiểm tra quyền truy cập dữ liệu.

<!-- postman-cli:installation:start -->
Postman CLI is installed on this device, and can be used for API Engineering work.
<!-- postman-cli:installation:end -->
