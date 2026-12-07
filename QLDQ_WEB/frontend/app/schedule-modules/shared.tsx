"use client";

import {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ModuleStatus } from "./types";
import { NotificationBell } from "../notification-bell";
import { BusinessClock } from "../business-clock";
import { AppSidebar } from "../app-sidebar";
import type { AuthUser } from "../api-client";
import { UnitLogo } from "../unit-brand";

export function ScheduleStatusBadge({ status }: { status: ModuleStatus }) {
  return (
    <span className={`module-status module-status-${status.toLowerCase()}`}>
      <i />
      {status === "DRAFT" ? "Bản nháp" : "Đã công bố"}
    </span>
  );
}

export function PdfDownloadButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn btn-outline" onClick={onClick}>
      ↓ Tải xuống PDF
    </button>
  );
}

export function PdfPreviewButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn btn-outline" onClick={onClick}>
      ▣ Xem trước PDF
    </button>
  );
}

export function NotificationPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="module-notification">
      <span>✓</span>
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}

export function LoadingProgressModal({
  progress,
  message,
}: {
  progress: number;
  message: string;
}) {
  const value = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div
      className="data-loading-layer"
      role="status"
      aria-live="polite"
      aria-label={`${message} ${value}%`}
    >
      <div className="data-loading-modal">
        <span className="data-loading-spinner" aria-hidden="true" />
        <div className="data-loading-copy">
          <span>ĐANG ĐỒNG BỘ DỮ LIỆU</span>
          <h2>{message}</h2>
          <p>Vui lòng chờ trong giây lát, không cần tải lại trang.</p>
        </div>
        <div className="data-loading-progress">
          <div>
            <strong>Tiến trình</strong>
            <b>{value}%</b>
          </div>
          <progress max="100" value={value}>
            {value}%
          </progress>
        </div>
      </div>
    </div>
  );
}

export function InlineLoadingIndicator({
  message = "Đang cập nhật dữ liệu...",
}: {
  message?: string;
}) {
  return (
    <div className="inline-loading-indicator" role="status" aria-live="polite">
      <span aria-hidden="true" />
      <strong>{message}</strong>
    </div>
  );
}

export function WriteProgressBar({
  message = "Đang lưu thay đổi...",
}: {
  message?: string;
}) {
  return (
    <div className="write-progress-bar" role="status" aria-live="polite">
      <div>
        <span aria-hidden="true" />
        <strong>{message}</strong>
      </div>
      <i aria-hidden="true">
        <b />
      </i>
    </div>
  );
}

type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

export function ConfirmDialog({
  options,
  onCancel,
  onConfirm,
}: {
  options: ConfirmOptions;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="modal-layer">
      <button className="modal-backdrop" onClick={onCancel} aria-label="Đóng" />
      <section
        className="module-confirm app-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-confirm-title"
      >
        <div
          className={`module-confirm-icon ${options.danger ? "danger" : ""}`}
        >
          {options.danger ? "!" : "✓"}
        </div>
        <h2 id="app-confirm-title">{options.title}</h2>
        <p>{options.message}</p>
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
          >
            {options.cancelLabel ?? "Quay lại"}
          </button>
          <button
            type="button"
            className={
              options.danger
                ? "btn btn-danger confirm-danger"
                : "btn btn-primary"
            }
            onClick={onConfirm}
          >
            {options.confirmLabel ?? "Xác nhận"}
          </button>
        </div>
      </section>
    </div>
  );
}

export function useInAppConfirm() {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((accepted: boolean) => void) | null>(null);
  const finish = useCallback((accepted: boolean) => {
    resolver.current?.(accepted);
    resolver.current = null;
    setOptions(null);
  }, []);
  const confirm = useCallback(
    (next: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setOptions(next);
      }),
    [],
  );
  useEffect(() => () => resolver.current?.(false), []);
  return {
    confirm,
    confirmation: options ? (
      <ConfirmDialog
        options={options}
        onCancel={() => finish(false)}
        onConfirm={() => finish(true)}
      />
    ) : null,
  };
}

export function PublishConfirmModal({
  title,
  busy = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="modal-layer">
      <button
        className="modal-backdrop"
        disabled={busy}
        onClick={onCancel}
        aria-label="Đóng"
      />
      <div className="module-confirm">
        <div className="module-confirm-icon">!</div>
        <h2>Xác nhận công bố</h2>
        <p>{title}</p>
        <small>
          Sau khi công bố, các chiến sĩ sẽ nhận được thông báo kiểm tra lịch.
        </small>
        <div>
          <button
            className="btn btn-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Đang công bố..." : "Công bố lịch"}
          </button>
        </div>
      </div>
    </div>
  );
}

export const isMondayDate = (date: string) =>
  Boolean(date) && new Date(`${date}T12:00:00+07:00`).getUTCDay() === 1;

export function WeekStartModal({
  title,
  initialDate,
  busy = false,
  serverError = "",
  onCancel,
  onConfirm,
  onDateChange,
}: {
  title: string;
  initialDate: string;
  busy?: boolean;
  serverError?: string;
  onCancel: () => void;
  onConfirm: (date: string) => void;
  onDateChange?: () => void;
}) {
  const [date, setDate] = useState(initialDate);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!isMondayDate(date)) {
      setError("Ngày bắt đầu tuần bắt buộc phải là Thứ Hai.");
      return;
    }
    setError("");
    onConfirm(date);
  }
  return (
    <div className="modal-layer">
      <button
        className="modal-backdrop"
        disabled={busy}
        onClick={onCancel}
        aria-label="Đóng"
      />
      <form className="module-confirm week-start-modal" onSubmit={submit}>
        <div className="module-confirm-icon">7</div>
        <h2>{title}</h2>
        <p>
          Chọn ngày bắt đầu tuần. Hệ thống chỉ chấp nhận Thứ Hai và không tạo
          trùng tuần.
        </p>
        <label>
          <span>Ngày bắt đầu tuần (Thứ Hai)</span>
          <input
            required
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setError("");
              onDateChange?.();
            }}
          />
        </label>
        {(error || serverError) && (
          <small className="field-error" role="alert">
            {error || serverError}
          </small>
        )}
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Đang tạo..." : "Tiếp tục"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CreateScheduleConfirmModal({
  title,
  weekStartDate,
  weekEndDate,
  itemCount,
  busy = false,
  error = "",
  onCancel,
  onPreview,
  onConfirm,
  confirmLabel = "Xác nhận tạo",
}: {
  title: string;
  weekStartDate: string;
  weekEndDate: string;
  itemCount: number;
  busy?: boolean;
  error?: string;
  onCancel: () => void;
  onPreview: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
}) {
  return (
    <div className="modal-layer">
      <button
        className="modal-backdrop"
        disabled={busy}
        onClick={onCancel}
        aria-label="Đóng"
      />
      <div className="module-confirm schedule-create-confirm">
        <div className="module-confirm-icon">✓</div>
        <h2>Xem trước và xác nhận</h2>
        <p>
          <strong>{title}</strong>
        </p>
        <dl>
          <div>
            <dt>Thời gian</dt>
            <dd>
              {formatModuleDate(weekStartDate)} –{" "}
              {formatModuleDate(weekEndDate)}
            </dd>
          </div>
          <div>
            <dt>Số nội dung</dt>
            <dd>{itemCount} công việc / lượt phân công</dd>
          </div>
        </dl>
        <small>Chỉ khi xác nhận, dữ liệu mới được ghi vào hệ thống.</small>
        {error && (
          <small className="field-error" role="alert">
            {error}
          </small>
        )}
        <div>
          <button
            className="btn btn-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Quay lại
          </button>
          <button
            className="btn btn-outline"
            disabled={busy}
            onClick={onPreview}
          >
            Xem bản đầy đủ
          </button>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Đang tạo..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SchedulePreview({
  children,
  orientation = "landscape",
  onClose,
  onDownload,
}: {
  children: ReactNode;
  orientation?: "portrait" | "landscape";
  onClose: () => void;
  onDownload: () => void;
}) {
  const [zoom, setZoom] = useState(0.9);
  return (
    <div className="modal-layer module-preview-layer">
      <button className="modal-backdrop" onClick={onClose} aria-label="Đóng" />
      <div
        className="module-preview"
        role="dialog"
        aria-modal="true"
        aria-label="Xem trước PDF"
      >
        <div className="module-preview-toolbar">
          <div>
            <strong>Xem trước PDF</strong>
            <span>Bố cục theo biểu mẫu hành chính gốc</span>
          </div>
          <div className="preview-zoom">
            <button
              onClick={() => setZoom((value) => Math.max(0.6, value - 0.1))}
              aria-label="Thu nhỏ"
            >
              −
            </button>
            <span>{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((value) => Math.min(1.3, value + 0.1))}
              aria-label="Phóng to"
            >
              +
            </button>
          </div>
          <div>
            <PdfDownloadButton onClick={onDownload} />
            <button className="btn btn-secondary" onClick={onClose}>
              Đóng
            </button>
          </div>
        </div>
        <div className="module-preview-scroll">
          <article
            id="pdf-print-target"
            className={`admin-document admin-document-${orientation}`}
            style={{ zoom }}
          >
            {children}
          </article>
        </div>
      </div>
    </div>
  );
}

export function printPdfFile(filename: string) {
  void filename;
  window.print();
}

export function OperationsShell({
  active,
  title,
  subtitle,
  businessTime,
  simulationEnabled,
  onTimeChanged,
  user,
  onLogout,
  showWeekSelector = true,
  children,
}: {
  active: "work" | "area" | "duty" | "leave" | "settings";
  title: string;
  subtitle: string;
  businessTime?: string;
  simulationEnabled?: boolean;
  onTimeChanged?: () => void;
  user: AuthUser | null;
  onLogout: () => void;
  showWeekSelector?: boolean;
  children: ReactNode;
}) {
  void onTimeChanged;
  const [menuOpen, setMenuOpen] = useState(false);
  const { confirm, confirmation } = useInAppConfirm();
  const commander = user?.role === "COMMANDER";
  const initials = commander
    ? "CH"
    : user?.fullName
        .split(" ")
        .slice(-2)
        .map((word) => word[0])
        .join("") || "CS";
  async function requestLogout() {
    if (
      await confirm({
        title: "Xác nhận đăng xuất",
        message:
          "Phiên làm việc hiện tại sẽ kết thúc. Bạn có muốn đăng xuất khỏi hệ thống?",
        confirmLabel: "Đăng xuất",
        danger: true,
      })
    )
      onLogout();
  }
  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          className="mobile-menu"
          onClick={() => setMenuOpen((value) => !value)}
          aria-label="Mở menu"
        >
          ☰
        </button>
        <UnitLogo compact />
        <div className="brand-copy">
          <strong>QUẢN LÝ TRUNG ĐỘI DÂN QUÂN</strong>
          <span>Ban CHQS phường Bắc Cam Ranh · Dân quân thường trực</span>
        </div>
        <div className="topbar-spacer" />
        <BusinessClock
          value={businessTime}
          frozen={simulationEnabled}
          className="business-clock"
        />
        <NotificationBell
          key={user?.username ?? "anonymous"}
          accountKey={user?.username ?? "anonymous"}
        />
        <div className="user-select-wrap">
          <div className="avatar">{initials}</div>
          <div className="select-copy">
            <span>
              {commander
                ? "Chỉ huy · Ban CHQS phường"
                : "Chiến sĩ · Dân quân thường trực"}
            </span>
            <strong>{user?.fullName || "Đang tải"}</strong>
          </div>
        </div>
        <button className="logout-button" onClick={() => void requestLogout()}>
          Đăng xuất
        </button>
      </header>
      <AppSidebar
        active={active}
        commander={commander}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      <main className="main-content operations-content">
        <div className="module-page-title">
          <div>
            <span>
              {commander ? "ĐIỀU HÀNH NHIỆM VỤ" : "THÔNG TIN NHIỆM VỤ"}
            </span>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
        </div>
        {children}
      </main>
      {confirmation}
    </div>
  );
}

export function ModuleToast({ children }: { children: ReactNode }) {
  return (
    <div className="module-toast">
      <span>✓</span>
      {children}
    </div>
  );
}

export const formatModuleDate = (date: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00+07:00`));
