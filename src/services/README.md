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

Tích hợp hiện có:

- `openai.service.ts`: khởi tạo OpenAI SDK ở phía server và gọi Responses API bằng
  `OPENAI_API_KEY` cùng `OPENAI_MODEL` đã được validate khi ứng dụng khởi động.
- Integration này chỉ là adapter giao tiếp với OpenAI; prompt và business rule chatbot
  phải nằm trong service của module khi có yêu cầu riêng.
