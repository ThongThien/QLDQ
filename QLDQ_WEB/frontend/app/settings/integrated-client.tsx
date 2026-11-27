"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type AuthUser, type Dashboard } from "../api-client";
import { MobileAppActions } from "../mobile-app-actions";
import { InlineLoadingIndicator, OperationsShell } from "../schedule-modules/shared";

export default function SettingsClient() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void Promise.all([api.auth.me(), api.dashboard()])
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
    return () => { active = false; };
  }, [router]);

  async function logout() {
    try { await api.auth.logout(); }
    finally { router.replace("/"); }
  }

  const initials = user?.fullName.trim().split(/\s+/).slice(-2).map((word) => word[0]).join("") || "--";
  return <OperationsShell
    active="settings"
    title="Cài đặt"
    subtitle="Quản lý hồ sơ cá nhân và ứng dụng trên thiết bị."
    businessTime={dashboard?.businessTime}
    simulationEnabled={dashboard?.simulationEnabled}
    user={user}
    onLogout={() => void logout()}
    showWeekSelector={false}
  >
    {loading ? <InlineLoadingIndicator message="Đang tải cài đặt..."/> : <div className="settings-grid">
      <section className="settings-card profile-settings-card">
        <header><div><span>HỒ SƠ CÁ NHÂN</span><h2>Thông tin tài khoản</h2></div></header>
        <div className="settings-profile">
          <div className="settings-profile-avatar">{initials}</div>
          <div><strong>{user?.fullName}</strong><span>{user?.role === "COMMANDER" ? "Chỉ huy" : "Chiến sĩ"}</span></div>
        </div>
        <dl className="settings-details">
          <div><dt>Tên đăng nhập</dt><dd>{user?.username || "—"}</dd></div>
          <div><dt>Chức vụ</dt><dd>{user?.rankOrPosition || "Chưa cập nhật"}</dd></div>
          <div><dt>Đơn vị</dt><dd>Ban CHQS phường Bắc Cam Ranh</dd></div>
          <div><dt>Trạng thái</dt><dd><span className="settings-active-status">Đang hoạt động</span></dd></div>
        </dl>
      </section>

      <section className="settings-card app-settings-card">
        <header><div><span>ỨNG DỤNG TRÊN THIẾT BỊ</span><h2>Cài đặt và chia sẻ</h2></div></header>
        <p>Cài ứng dụng vào màn hình chính để truy cập nhanh, hoặc gửi liên kết cho đồng chí khác.</p>
        <MobileAppActions embedded/>
        <small>Dữ liệu và tài khoản được dùng chung với phiên bản website.</small>
      </section>
    </div>}
  </OperationsShell>;
}
