# Services tích hợp bên thứ ba

Thư mục này dành cho code kết nối các hệ thống bên thứ ba theo yêu cầu bổ sung của chủ dự án.

Khi triển khai một tích hợp cụ thể, đặt client/service của hệ thống đó tại đây. Chỉ tạo file hoặc thư mục con khi có yêu cầu tích hợp thực tế.

Luồng gọi:

```text
Controller → Service của module → Service tích hợp bên thứ ba
```

- Service tích hợp chịu trách nhiệm giao tiếp với API/SDK của hệ thống bên ngoài.
- Business logic vẫn nằm tại `src/modules/<feature>/*.service.ts`.
- Service tích hợp không phụ thuộc Express Request/Response.
- Credentials lấy từ cấu hình môi trường đã validate; không hardcode hoặc ghi vào log.

Hiện tại thư mục chỉ có tài liệu này, chưa có tích hợp hoặc dependency mới.
