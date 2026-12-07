"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type AuthUser, type Dashboard } from "../api-client";
import { MobileAppActions } from "../mobile-app-actions";
import {
  InlineLoadingIndicator,
  OperationsShell,
} from "../schedule-modules/shared";

export default function SettingsClient() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([api.auth.me(true), api.dashboard()])
      .then(([profile, summary]) => {
        if (!active) return;
        setUser(profile);
        setDashboard(summary);
      })
      .catch(() => {
        if (active) router.replace("/");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function logout() {
    try {
      await api.auth.logout();
    } finally {
      router.replace("/");
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) return;
    if (newPassword.length < 8) {
      setPasswordMessage({
        kind: "error",
        text: "Mật khẩu mới cần có ít nhất 8 ký tự.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        kind: "error",
        text: "Xác nhận mật khẩu mới chưa khớp.",
      });
      return;
    }
    setPasswordBusy(true);
    setPasswordMessage(null);
    try {
      await api.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({
        kind: "success",
        text: "Đã đổi mật khẩu thành công.",
      });
    } catch (cause) {
      setPasswordMessage({
        kind: "error",
        text:
          cause instanceof ApiError ? cause.message : "Không thể đổi mật khẩu.",
      });
    } finally {
      setPasswordBusy(false);
    }
  }

  const initials =
    user?.fullName
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((word) => word[0])
      .join("") || "--";
  return (
    <OperationsShell
      active="settings"
      title="Cài đặt"
      subtitle="Quản lý hồ sơ cá nhân và ứng dụng trên thiết bị."
      businessTime={dashboard?.businessTime}
      simulationEnabled={dashboard?.simulationEnabled}
      user={user}
      onLogout={() => void logout()}
      showWeekSelector={false}
    >
      {loading ? (
        <InlineLoadingIndicator message="Đang tải cài đặt..." />
      ) : (
        <div className="settings-grid">
          <section className="settings-card profile-settings-card">
            <header>
              <div>
                <span>HỒ SƠ CÁ NHÂN</span>
                <h2>Thông tin tài khoản</h2>
              </div>
            </header>
            <div className="settings-profile">
              <div className="settings-profile-avatar">{initials}</div>
              <div>
                <strong>{user?.fullName}</strong>
                <span>
                  {user?.role === "COMMANDER" ? "Chỉ huy" : "Chiến sĩ"}
                </span>
              </div>
            </div>
            <dl className="settings-details">
              <div>
                <dt>Tên đăng nhập</dt>
                <dd>{user?.username || "—"}</dd>
              </div>
              <div>
                <dt>Chức vụ</dt>
                <dd>{user?.rankOrPosition || "Chưa cập nhật"}</dd>
              </div>
              <div>
                <dt>Đơn vị</dt>
                <dd>Ban CHQS phường Bắc Cam Ranh</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <span className="settings-active-status">Đang hoạt động</span>
                </dd>
              </div>
            </dl>
          </section>

          <section className="settings-card app-settings-card">
            <header>
              <div>
                <span>ỨNG DỤNG TRÊN THIẾT BỊ</span>
                <h2>Cài đặt và chia sẻ</h2>
              </div>
            </header>
            <p>
              Cài ứng dụng vào màn hình chính để truy cập nhanh, hoặc gửi liên
              kết cho đồng chí khác.
            </p>
            <MobileAppActions embedded />
            <small>
              Dữ liệu và tài khoản được dùng chung với phiên bản website.
            </small>
          </section>

          <section className="settings-card password-settings-card">
            <header>
              <div>
                <span>BẢO MẬT TÀI KHOẢN</span>
                <h2>Đổi mật khẩu</h2>
              </div>
            </header>
            <div className="password-warning">
              <p>
                Nên sử dụng mật khẩu riêng, tối thiểu 8 ký tự và không chia sẻ
                cho người khác.
              </p>
            </div>
            <form className="settings-password-form" onSubmit={changePassword}>
              <label>
                <span>Mật khẩu hiện tại</span>
                <input
                  required
                  autoComplete="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </label>
              <label>
                <span>Mật khẩu mới</span>
                <input
                  required
                  minLength={8}
                  autoComplete="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </label>
              <label>
                <span>Xác nhận mật khẩu mới</span>
                <input
                  required
                  minLength={8}
                  autoComplete="new-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </label>
              {passwordMessage && (
                <p
                  className={`settings-password-message ${passwordMessage.kind}`}
                  role="status"
                >
                  {passwordMessage.text}
                </p>
              )}
              <button
                className="btn btn-primary"
                type="submit"
                disabled={passwordBusy}
              >
                {passwordBusy ? "Đang cập nhật..." : "Đổi mật khẩu"}
              </button>
            </form>
          </section>
        </div>
      )}
    </OperationsShell>
  );
}
