# QLDQ Web – Quản lý Dân quân thường trực

Frontend của hệ thống hỗ trợ Chỉ huy và chiến sĩ Dân quân thường trực quản lý tập trung lịch gác, lịch công tác tuần, nhiệm vụ theo dõi địa bàn, lịch trực tuần, đơn tranh thủ và thông báo nghiệp vụ.

## Vai trò và luồng sử dụng

### Chỉ huy

- Theo dõi tổng quan ca gác, lịch công tác, lịch địa bàn và thông báo cần xử lý.
- Tạo lịch gác 7 ngày với 84 ca, phân tổ gác và chọn người trực ban riêng cho từng ngày.
- Hệ thống tự loại khỏi danh sách phân ca người có nhãn `Bếp`, `Làm việc cho cán bộ`, `Tiểu đội trưởng` hoặc nhãn không đủ điều kiện gác.
- Soạn lịch công tác tuần trên biểu mẫu lớn theo từng ngày; mỗi ngày có thể thêm nhiều nội dung và nhập văn bản dài.
- Soạn lịch theo dõi địa bàn theo cùng cách, chọn trực tiếp chiến sĩ thực hiện cho từng lượt.
- Công bố, xem trước và xuất biểu mẫu PDF; xét duyệt đơn tranh thủ; ký chốt lịch gác sau khi hoàn thành tuần.

### Chiến sĩ

- Xem nhanh nhiệm vụ và ca gác cá nhân trước các kế hoạch chung của đơn vị.
- Xem lịch công tác, lịch theo dõi địa bàn và lịch trực tuần; tiểu đội của tài khoản được đánh dấu màu xanh.
- Xác nhận ca, báo cáo kết quả/sự cố, gửi đơn tranh thủ và nhận thông báo nghiệp vụ.
- Quản lý hồ sơ cơ bản, cài đặt PWA/chia sẻ ứng dụng và đổi mật khẩu bằng mật khẩu hiện tại.

## Quy ước lịch gác

- Một ngày nghiệp vụ bắt đầu lúc 07:00 và kết thúc lúc 07:00 ngày dương lịch kế tiếp.
- Các ca 01:00, 03:00 và 05:00 thuộc ngày nghiệp vụ hôm trước nhưng có thời gian thực ở ngày hôm sau.
- Mỗi ca gồm hai chiến sĩ. Backend kiểm tra lại điều kiện quân số, nhãn công tác và tính hợp lệ trước khi ghi dữ liệu.
- Tạo lịch gác là tiến trình nền. Giao diện theo dõi trạng thái, báo thành công và tự chuyển tới đúng tuần vừa tạo.

## Trải nghiệm giao diện

- Desktop dùng bố cục điều hành rõ ràng; biểu mẫu soạn lịch mở ở không gian lớn tương tự tài liệu hành chính.
- Mobile ưu tiên nhiệm vụ cá nhân, chuyển danh sách tuần thành thẻ không cuộn ngang ở màn hình tổng quan và giữ chi tiết đầy đủ khi mở lịch.
- Menu, logo, icon và màu chữ có độ tương phản rõ trong chế độ sáng/tối.
- Dữ liệu menu được nạp trước và lưu theo phiên đăng nhập; thao tác ghi nhẹ dùng thanh tiến trình nhỏ thay cho modal chặn toàn màn hình.

## Chạy local

Tạo `.env.local` từ `.env.example`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080/api
NEXT_PUBLIC_UNIT_LOGO_URL=
```

`NEXT_PUBLIC_API_URL` phải có hậu tố `/api`. Xác thực dùng session cookie của backend, vì vậy backend phải cho phép đúng origin frontend và credentials.

```bash
npm install
npm run dev
```

Mở `http://localhost:3000`. Khi thử trên điện thoại trong cùng mạng LAN, chạy frontend với host `0.0.0.0`, dùng địa chỉ IP máy tính và cấu hình backend/CORS tương ứng.

## Kiểm tra trước khi phát hành

```bash
npm run lint
npm run build
```

Frontend được thiết kế để triển khai trên Vercel; backend Spring Boot có thể chạy bằng Docker trên VPS. Không đưa mật khẩu, token hoặc thông tin database vào repository.
