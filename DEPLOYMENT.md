# Triển khai QLDQ: Docker Hub, VPS và Vercel

## 1. Tạo Docker Hub repository

1. Đăng nhập [Docker Hub](https://hub.docker.com/).
2. Tạo repository tên `qldq-new` (Public là đơn giản nhất; Private vẫn được).
3. Vào **Account settings → Personal access tokens**, tạo token chỉ có quyền Read/Write.
4. Không dùng mật khẩu Docker Hub trong GitHub; chỉ lưu access token vào Secret.

## 2. Khai báo GitHub Actions

Trong repository GitHub, vào **Settings → Secrets and variables → Actions**.

### Repository Secrets

| Tên | Nội dung |
|---|---|
| `DOCKER_USERNAME` | Docker Hub username |
| `DOCKER_TOKEN` | Docker Hub personal access token có quyền Read/Write |
| `VPS_HOST` | IP hoặc hostname của VPS |
| `VPS_PORT` | Cổng SSH, thường là `22` |
| `VPS_USERNAME` | Tài khoản SSH có quyền chạy Docker |
| `VPS_PASSWORD` | Mật khẩu SSH của user deploy trên VPS |

Nên tạo GitHub Environment tên `production` và giới hạn chỉ branch `main` được deploy.

Nếu đã cài GitHub CLI, có thể nhập tương tác mà không ghi mật khẩu vào command history:

```bash
gh secret set DOCKER_USERNAME
gh secret set DOCKER_TOKEN
gh secret set VPS_HOST
gh secret set VPS_PORT
gh secret set VPS_USERNAME
gh secret set VPS_PASSWORD
```

## 3. Chuẩn bị VPS

VPS cần Docker Engine, Docker Compose plugin và cho phép inbound TCP 80/443. DNS của
`API_DOMAIN` phải trỏ đến VPS để Caddy tự xin chứng chỉ HTTPS.

```bash
sudo mkdir -p /opt/qldq
sudo chown -R "$USER":"$USER" /opt/qldq
cd /opt/qldq
```

Sao chép `deploy/vps.env.example` thành `/opt/qldq/.env`, thay toàn bộ placeholder rồi khóa quyền:

```bash
chmod 600 /opt/qldq/.env
```

Không đặt `SQL_INIT_MODE=always` trên VPS vì `seed.sql` xóa dữ liệu nghiệp vụ.

## 4. Vercel frontend

Import repository GitHub vào Vercel và đặt:

- Root Directory: `QLDQ_WEB/frontend`
- Framework: Next.js
- Production branch: `main`
- `NEXT_PUBLIC_API_URL=https://api.example.com/api`

Đặt `FRONTEND_URL` trong `/opt/qldq/.env` đúng bằng URL production của Vercel. Nếu có
custom domain, nên dùng `app.example.com` cho Vercel và `api.example.com` cho VPS; khi đó
có thể dùng `SESSION_COOKIE_SAME_SITE=lax`. Với hai domain khác site, dùng `none` và luôn
giữ `SESSION_COOKIE_SECURE=true`.

## 5. Chạy pipeline

Commit các file triển khai và push lên `main`. Workflow sẽ:

1. Compile và test backend.
2. Build/push `qldq-new:sha-<commit>` và `qldq-new:latest`.
3. Chép Compose/Caddy lên VPS bằng mật khẩu SSH trong GitHub Secret.
4. Pull image, restart container và kiểm tra `/api/auth/csrf`.

Theo dõi tại **GitHub → Actions → Backend CI/CD**. Vercel tự triển khai frontend qua Git integration.
