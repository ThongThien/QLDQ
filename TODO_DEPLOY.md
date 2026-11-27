# TODO triển khai QLDQ

Không ghi giá trị mật khẩu, token hoặc database vào tài liệu này.

## 1. Docker Hub

- [ ] Đăng nhập Docker Hub bằng tài khoản lưu trong `DOCKER_USERNAME`.
- [ ] Tạo repository tên chính xác `qldq-api`.
- [ ] Chọn Public để VPS pull đơn giản, hoặc Private nếu muốn giới hạn truy cập.
- [ ] Kiểm tra `DOCKER_TOKEN` còn hiệu lực và có quyền Read/Write.
- [ ] Không dùng mật khẩu tài khoản Docker Hub thay cho access token.

Kết quả cần có: `DOCKER_USERNAME/qldq-api`.

## 2. GitHub Repository Secrets

Vào **GitHub repository → Settings → Secrets and variables → Actions → Secrets**.

- [ ] `DOCKER_USERNAME`: đúng Docker Hub username.
- [ ] `DOCKER_TOKEN`: access token Docker Hub có quyền Read/Write.
- [ ] `VPS_HOST`: IP hoặc hostname VPS, không kèm `http://`.
- [ ] `VPS_PORT`: cổng SSH, thường là `22`.
- [ ] `VPS_USERNAME`: user SSH có quyền chạy lệnh `docker`.
- [ ] `VPS_PASSWORD`: mật khẩu SSH của user trên.
- [ ] Tạo Environment tên `production`.
- [ ] Trong Environment `production`, giới hạn deployment branch là `main`.

Workflow hiện sử dụng đúng sáu tên Secret trên; không cần tạo GitHub Variable khác.

## 3. Chuẩn bị VPS

- [ ] Cài Docker Engine.
- [ ] Cài Docker Compose plugin và kiểm tra bằng `docker compose version`.
- [ ] Cho `VPS_USERNAME` chạy Docker không cần nhập lại mật khẩu sudo trong pipeline.
- [ ] Tạo thư mục `/opt/qldq` và cấp quyền sở hữu cho `VPS_USERNAME`.
- [ ] Sao chép `deploy/vps.env.example` thành `/opt/qldq/.env`.
- [ ] Thay toàn bộ placeholder database, domain và VAPID trong `.env`.
- [ ] Chạy `chmod 600 /opt/qldq/.env`.
- [ ] Xác nhận `SQL_INIT_MODE=never` để không chạy seed xóa dữ liệu.
- [ ] Mở firewall TCP `80`, TCP `443`, UDP `443` và cổng SSH trong `VPS_PORT`.
- [ ] Không mở trực tiếp cổng backend `8080` ra Internet.

Lệnh chuẩn bị thư mục:

```bash
sudo mkdir -p /opt/qldq
sudo chown -R "$USER":"$USER" /opt/qldq
chmod 700 /opt/qldq
```

## 4. Domain và HTTPS

- [ ] Tạo DNS A record, ví dụ `api.example.com`, trỏ tới IPv4 của VPS.
- [ ] Nếu VPS có IPv6, tạo AAAA record đúng hoặc xóa AAAA sai.
- [ ] Đặt `API_DOMAIN=api.example.com` trong `/opt/qldq/.env`.
- [ ] Chờ DNS cập nhật trước lần deploy đầu để Caddy xin chứng chỉ HTTPS.

## 5. Vercel frontend

- [ ] Import repository `ThongThien/QLDQ` vào Vercel.
- [ ] Root Directory: `QLDQ_WEB/frontend`.
- [ ] Framework Preset: Next.js.
- [ ] Production Branch: `main`.
- [ ] Đặt `NEXT_PUBLIC_API_URL=https://api.example.com/api` cho Production.
- [ ] Nếu dùng Preview, thêm URL Preview vào `FRONTEND_URL` hoặc chỉ test API ở Production.
- [ ] Đặt `FRONTEND_URL` trên VPS bằng URL Vercel/custom domain chính xác, không có dấu `/` cuối.

Nếu frontend và API dùng chung domain gốc như `app.example.com` và `api.example.com`:

```env
SESSION_COOKIE_SECURE=true
SESSION_COOKIE_SAME_SITE=lax
```

Nếu dùng domain Vercel và domain API khác site:

```env
SESSION_COOKIE_SECURE=true
SESSION_COOKIE_SAME_SITE=none
```

## 6. Chạy CI/CD lần đầu

- [ ] Commit các file Docker, deploy và workflow.
- [ ] Push lên branch `main`.
- [ ] Mở **GitHub → Actions → Backend CI/CD**.
- [ ] Xác nhận job `Verify backend` thành công.
- [ ] Xác nhận job `Build and push Docker image` thành công.
- [ ] Xác nhận Docker Hub có tag `latest` và `sha-<commit>`.
- [ ] Xác nhận job `Deploy to VPS` thành công.
- [ ] Trên VPS chạy `cd /opt/qldq && docker compose ps`.
- [ ] Kiểm tra `https://api.example.com/api/auth/csrf` trả JSON token.

## 7. Kiểm tra sau deploy

- [ ] Đăng nhập tài khoản Chỉ huy trên Vercel.
- [ ] Logout rồi đăng nhập tài khoản Chiến sĩ; không còn dữ liệu phiên cũ.
- [ ] Tạo và duyệt đơn tranh thủ.
- [ ] Kiểm tra lịch gác, lịch công tác và theo dõi địa bàn.
- [ ] Kiểm tra thông báo in-app.
- [ ] Kiểm tra cài PWA và push notification trên điện thoại HTTPS.
- [ ] Khởi động lại VPS một lần và xác nhận container tự chạy lại.

## 8. Sau khi hệ thống ổn định

- [ ] Đổi SSH password định kỳ.
- [ ] Chuyển CI/CD từ password sang SSH key khi thuận tiện.
- [ ] Bật backup Supabase/PostgreSQL.
- [ ] Theo dõi dung lượng Docker và log Caddy/API.
- [ ] Thay `JPA_DDL_AUTO=update` bằng migration Flyway trước khi dữ liệu production quan trọng.
