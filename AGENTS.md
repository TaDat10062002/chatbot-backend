# Hướng dẫn đọc dự án

Đọc [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) trước khi thay đổi code. Đây là tài liệu tổng thể về cấu trúc, luồng xử lý, quy ước và trạng thái kiểm chứng hiện tại.

Đọc [README.md](README.md) để chạy dự án và [BACKEND_ARCHITECTURE_PLAN.md](BACKEND_ARCHITECTURE_PLAN.md) khi cần đối chiếu yêu cầu gốc. `PLAN ONLY` ở mục 55 là trạng thái lịch sử; yêu cầu triển khai tiếp theo đã cho phép xây dựng foundation.

Giữ phạm vi theo yêu cầu người dùng. Chưa tự triển khai nghiệp vụ chatbot/auth/AI hoặc thêm technology ngoài plan. Khi thay đổi cấu trúc/hành vi, cập nhật `PROJECT_CONTEXT.md` và README tương ứng.

Yêu cầu bổ sung đã được áp dụng: `src/services/` dành cho tích hợp các hệ thống bên thứ ba. Service nghiệp vụ vẫn đặt trong từng module. Chưa có yêu cầu triển khai tích hợp cụ thể.

<!-- postman-cli:installation:start -->
Postman CLI is installed on this device, and can be used for API Engineering work.
<!-- postman-cli:installation:end -->
