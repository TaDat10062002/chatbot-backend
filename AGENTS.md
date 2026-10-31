# AGENTS.md

Các quy tắc dưới đây áp dụng cho mọi tác vụ trong repository.

## 1. Bắt buộc lập kế hoạch trước khi thay đổi dự án

Trước mọi hành động làm thay đổi trạng thái dự án, phải:

1. Đọc và phân tích các file liên quan.
2. Trình bày kế hoạch cụ thể, bao gồm:
   - Phạm vi thực hiện.
   - Các file dự kiến thêm, sửa hoặc xóa.
   - Cách kiểm chứng kết quả.
   - Rủi ro và conflict tiềm ẩn.

Chỉ được sửa code, cài dependency, chạy migration hoặc thực hiện các thao tác ghi khác sau khi trình bày kế hoạch.

Được phép đọc và phân tích trước khi lập kế hoạch. Sau khi trình bày kế hoạch, có thể tiếp tục thực hiện nếu người dùng không yêu cầu `PLAN ONLY` và không có conflict cần người dùng quyết định.

## 2. STRICT — Bảo toàn backend business rule

Tuyệt đối không tự ý thêm, xóa, sửa hoặc diễn giải lại backend business rule.

Phải bảo toàn toàn bộ hành vi hiện tại, bao gồm:

- Validation semantics và authorization decisions.
- Domain constraints và calculations.
- Business workflows và API outcomes.

Quy tắc này áp dụng cho mọi tác vụ, kể cả refactor, bug fix, testing, thay đổi architecture và infrastructure.

Nếu yêu cầu cần thay đổi hoặc có nguy cơ làm thay đổi business rule:

- Dừng trước khi thực hiện.
- Chỉ rõ rule bị ảnh hưởng và nguyên nhân.
- Báo conflict để người dùng quyết định.

Không tự suy diễn rule còn thiếu hoặc implement chatbot/business logic chưa được định nghĩa.

## 3. Source of truth — BACKEND_ARCHITECTURE_PLAN.md

`BACKEND_ARCHITECTURE_PLAN.md` là tài liệu source of truth về backend architecture, project structure, technology choices, implementation phases và constraints.

Quy tắc đọc tài liệu:

- Không mặc định đọc toàn bộ `BACKEND_ARCHITECTURE_PLAN.md` trong mọi tác vụ.
- Chỉ đọc khi người dùng yêu cầu, hoặc khi tác vụ thực sự cần đối chiếu thông tin kiến trúc trong tài liệu.
- Khi cần tra cứu, chỉ đọc phần liên quan đến phạm vi công việc, không đọc toàn bộ nếu không cần thiết.
- Không sử dụng tài liệu `.md` khác để tự thay thế các quyết định kiến trúc trong source of truth.

Nếu phát hiện conflict giữa code, yêu cầu hiện tại và architecture plan:

- Chỉ rõ nội dung conflict.
- Không tự suy đoán hoặc tự thay đổi kiến trúc.
- Dừng trước khi thay đổi code và chờ người dùng quyết định.

## 4. Đồng bộ architecture plan

Khi thay đổi cấu trúc dự án, bắt buộc cập nhật `BACKEND_ARCHITECTURE_PLAN.md` trong cùng tác vụ.

Các thay đổi cấu trúc bao gồm:

- Thêm, xóa, di chuyển hoặc đổi tên file/thư mục có vai trò kiến trúc.
- Thay đổi module, layer hoặc entry point.
- Thay đổi vị trí route, validation, service, repository hoặc infrastructure.

Phải đồng bộ:

- Project directory tree.
- Trách nhiệm từng layer.
- Dependency flow.
- Các quy tắc kiến trúc liên quan.

Không được hoàn thành tác vụ nếu code và architecture plan chưa đồng bộ.

Nếu thay đổi cấu trúc conflict với architecture plan hiện tại, phải báo conflict và chờ người dùng chấp thuận trước khi thực hiện.

## 5. Project-specific constraints

Các quyết định dưới đây là ngoại lệ/bổ sung đã được người dùng chấp thuận. Phải giữ nguyên cho đến khi có yêu cầu thay đổi.

### 5.1. Scope

- Chỉ thực hiện đúng phạm vi người dùng yêu cầu.
- Không tự triển khai chatbot, authentication, AI hoặc technology mới ngoài plan.
- `src/services/` chỉ dành cho tích hợp hệ thống bên thứ ba.
- Business services đặt trong từng module.

### 5.2. Swagger

- Swagger được mount tại `/docs` chỉ khi `NODE_ENV=development`.
- Trong test/production, Swagger UI, OpenAPI spec và assets không được truy cập.
- Khi API thay đổi, cập nhật `src/infrastructure/swagger/openapi.ts`.

### 5.3. Application entry point

- `src/app.ts` là entry point duy nhất: validate env, khởi tạo Supabase SDK, tạo Express và `listen`.
- Không tạo lại `server.ts`.
- Chưa cần quản lý lifecycle: không tự thêm graceful shutdown, signal/fatal-error handlers hoặc timeout drain request.

HTTP tests phải sử dụng `createApp(env)`. Import hàm này không được tự khởi động ứng dụng.

### 5.4. Logger và error handling

- Logger implementation, custom error middleware và 404 middleware đã được gỡ để người dùng tự triển khai.
- Không tự khôi phục các phần này khi chưa được yêu cầu.
- Giữ nguyên dependencies `winston` và `winston-daily-rotate-file` trong `package.json`.

### 5.5. Supabase

Sử dụng `createAdminClient` từ `@supabase/server/core` với:

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`

Quy định:

- Client dùng chung tại `src/infrastructure/database/supabase.ts`.
- Chỉ sử dụng phía backend.
- Dùng Supabase SDK thay cho `pg`/`DATABASE_URL` trong architecture plan gốc.
- Không để lộ secret key trong frontend, Swagger hoặc logs.
- Không đăng nhập user bằng admin client.
- `SUPABASE_PUBLISHABLE_KEY` và `SUPABASE_JWKS_URL` chỉ là các biến tùy chọn chuẩn bị cho authentication.
- Hiện chưa có authentication middleware.
- Khi triển khai nghiệp vụ, repository sử dụng SDK và backend tự kiểm tra quyền truy cập dữ liệu.

## 6. Postman CLI

Postman CLI đã được cài đặt trên thiết bị và có thể sử dụng cho các tác vụ API Engineering.

<!-- postman-cli:installation:start -->

Postman CLI is installed on this device, and can be used for API Engineering work.

<!-- postman-cli:installation:end -->

## 7. Coding style — Simple & Readable

Ưu tiên code đơn giản, dễ hiểu và dễ bảo trì cho cả AI lẫn con người.

- Không overengineering, không áp dụng design pattern hoặc abstraction phức tạp khi chưa thực sự cần thiết.
- Không viết code quá vắn tắt, khó đọc hoặc sử dụng các kỹ thuật clever code không cần thiết.
- Ưu tiên cách triển khai trực tiếp, rõ ràng, dễ theo dõi luồng xử lý.
- Đặt tên biến, function, class và module có ý nghĩa, thể hiện đúng trách nhiệm.
- Chỉ tách function, component hoặc module khi giúp code dễ hiểu, dễ tái sử dụng hoặc phân chia trách nhiệm rõ ràng.
- Tránh tạo thêm layer, helper, utility hoặc abstraction không mang lại giá trị thực tế.
- Ưu tiên tính nhất quán với codebase hiện tại.
- Khi có nhiều cách triển khai, chọn cách đơn giản nhất nhưng vẫn đảm bảo đúng yêu cầu, an toàn và dễ bảo trì.

**Nguyên tắc:** Code không cần thể hiện kỹ thuật phức tạp. Code tốt là code mà một developer khác có thể đọc, hiểu và tiếp tục phát triển mà không phải mất nhiều thời gian giải mã.
