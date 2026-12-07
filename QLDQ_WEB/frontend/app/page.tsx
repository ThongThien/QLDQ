"use client";

import {
  FormEvent,
  ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import {
  LOCATIONS,
  STATUS_LABEL,
  WEEKLY_SHIFT_TIMES,
  formatDate,
  shortDate,
} from "./ui-data";
import type { WeeklyRosterDay } from "./ui-data";
import type {
  CurrentUser,
  GuardRecord,
  GuardSchedule,
  ScheduleStatus,
  View,
} from "./types";
import {
  api,
  ApiError,
  type AuthUser,
  type Dashboard,
  type GuardShift,
  type GuardTeamInput,
  type GuardWeekSignOff,
  type NotificationItem,
  type RosterMetadata,
  type Soldier,
  type SoldierCreateInput,
  type WorkItem,
  type WorkSchedule,
  vietnamToday,
} from "./api-client";
import { NotificationBell } from "./notification-bell";
import { BusinessClock } from "./business-clock";
import { useVisibilityPolling } from "./use-visibility-polling";
import { AppSidebar, type SidebarItem } from "./app-sidebar";
import { UnitLogo } from "./unit-brand";
import {
  InlineLoadingIndicator,
  LoadingProgressModal,
  PdfPreviewButton,
  SchedulePreview,
  printPdfFile,
  useInAppConfirm,
} from "./schedule-modules/shared";
import {
  GuardRosterReport,
  reportFilename,
} from "./schedule-modules/print-templates";
import {
  announceGuardGeneration,
  GUARD_GENERATION_COMPLETED,
  hasActiveGuardGeneration,
} from "./guard-generation-monitor";

type GuardForm = Pick<
  GuardSchedule,
  | "date"
  | "startTime"
  | "endTime"
  | "location"
  | "assignedSoldiers"
  | "status"
  | "note"
>;
const EMPTY_FORM: GuardForm = {
  date: "",
  startTime: "18:00",
  endTime: "20:00",
  location: LOCATIONS[0],
  assignedSoldiers: [],
  status: "DRAFT",
  note: "",
};
type IconName =
  | "grid"
  | "calendar"
  | "users"
  | "shield"
  | "bell"
  | "chevron"
  | "plus"
  | "clock"
  | "pin"
  | "check"
  | "eye"
  | "edit"
  | "close"
  | "file"
  | "alert"
  | "menu"
  | "arrow";
const PATHS: Record<IconName, ReactNode> = {
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  shield: (
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  chevron: <path d="m9 18 6-6-6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  edit: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
    </>
  ),
  close: <path d="M18 6 6 18M6 6l12 12" />,
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </>
  ),
  alert: (
    <>
      <path d="M10.3 2.9 1.8 17a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 2.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  arrow: <path d="m9 18 6-6-6-6" />,
};
function Icon({ name, size = 19 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
function StatusBadge({ status }: { status: ScheduleStatus }) {
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      <span />
      {STATUS_LABEL[status]}
    </span>
  );
}
function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon name="calendar" size={24} />
      </div>
      <p>{children}</p>
    </div>
  );
}

function LoginScreen({
  onLogin,
}: {
  onLogin: (username: string, password: string) => Promise<void>;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await onLogin(username, password);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Không thể kết nối tới Backend.",
      );
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <main className="portal-home">
      <div className="portal-frame">
        <header className="portal-header">
          <div className="portal-identity">
            <UnitLogo />
            <div>
              <span>BAN CHQS PHƯỜNG BẮC CAM RANH</span>
              <strong>TRUNG ĐỘI DÂN QUÂN THƯỜNG TRỰC</strong>
            </div>
          </div>
          <div className="portal-classification">
            <Icon name="shield" size={17} />
            <span>HỆ THỐNG NỘI BỘ</span>
          </div>
        </header>
        <section className="portal-content">
          <div className="portal-intro">
            <span className="portal-eyebrow">CỔNG ĐIỀU HÀNH ĐƠN VỊ</span>
            <h1>
              Quản lý tập trung.
              <br />
              <em>Điều hành chính xác.</em>
            </h1>
            <p>
              Không gian làm việc thống nhất phục vụ quản lý quân số, lịch trực
              gác, công tác tuần và nhiệm vụ theo dõi địa bàn.
            </p>
            <div className="portal-capabilities">
              <div>
                <Icon name="users" size={20} />
                <span>
                  <strong>Quân số</strong>
                  <small>Biên chế theo tiểu đội</small>
                </span>
              </div>
              <div>
                <Icon name="shield" size={20} />
                <span>
                  <strong>Trực gác</strong>
                  <small>Phân công và ký chốt</small>
                </span>
              </div>
              <div>
                <Icon name="calendar" size={20} />
                <span>
                  <strong>Công tác</strong>
                  <small>Lịch tuần và địa bàn</small>
                </span>
              </div>
            </div>
          </div>
          <aside className={`portal-access ${loginOpen ? "is-login" : ""}`}>
            {!loginOpen ? (
              <>
                <div className="portal-access-mark">
                  <Icon name="shield" size={28} />
                </div>
                <span className="portal-access-code">
                  TRUY CẬP CÓ KIỂM SOÁT
                </span>
                <h2>Cổng thông tin nội bộ</h2>
                <p>
                  Dành cho Chỉ huy và chiến sĩ thuộc Trung đội Dân quân thường
                  trực. Mọi hoạt động được xác thực và ghi nhận.
                </p>
                <button
                  type="button"
                  className="btn btn-primary portal-login-button"
                  onClick={() => setLoginOpen(true)}
                >
                  Đăng nhập hệ thống <Icon name="arrow" size={17} />
                </button>
                <small className="portal-access-note">
                  Sử dụng tài khoản do đơn vị cấp
                </small>
              </>
            ) : (
              <form className="login-form portal-login-form" onSubmit={submit}>
                <div className="login-title">
                  <span>XÁC THỰC TÀI KHOẢN</span>
                  <h2>Đăng nhập hệ thống</h2>
                  <p>Nhập thông tin tài khoản được đơn vị cấp.</p>
                </div>
                <label>
                  <span>Tài khoản</span>
                  <input
                    autoFocus
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </label>
                <label>
                  <span>Mật khẩu</span>
                  <span className="password-input">
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={
                        showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                      }
                    >
                      <Icon name="eye" size={18} />
                    </button>
                  </span>
                </label>
                {error && (
                  <p className="login-error" role="alert">
                    {error}
                  </p>
                )}
                <button
                  className="btn btn-primary login-submit"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? "Đang xác thực..." : "Đăng nhập"}{" "}
                  {!submitting && <Icon name="arrow" size={17} />}
                </button>
                <button
                  type="button"
                  className="portal-back-button"
                  disabled={submitting}
                  onClick={() => {
                    setLoginOpen(false);
                    setError("");
                  }}
                >
                  ← Quay lại
                </button>
              </form>
            )}
          </aside>
        </section>
        <div className="portal-bottom">
          <span>QUẢN LÝ NỘI BỘ · KHÔNG PHÁT HÀNH RA NGOÀI</span>
          <span>BẮC CAM RANH</span>
        </div>
      </div>
    </main>
  );
}

function getRequestedView(user: CurrentUser): View {
  const requestedView = new URLSearchParams(window.location.search).get("view");
  if (requestedView === "schedules") return "schedules";
  if (requestedView === "soldiers" && user === "COMMANDER") return "soldiers";
  return "overview";
}

export default function Home() {
  const [schedules, setSchedules] = useState<GuardSchedule[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [soldiers, setSoldiers] = useState<Soldier[]>([]);
  const [rosterMetadata, setRosterMetadata] = useState<RosterMetadata>({
    squads: [],
    dutyTags: [],
  });
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [areaItems, setAreaItems] = useState<WorkItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [workItemDetail, setWorkItemDetail] = useState<WorkItem | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState(5);
  const [loadMessage, setLoadMessage] = useState(
    "Đang kiểm tra phiên đăng nhập...",
  );
  const [dataError, setDataError] = useState("");
  const [weekStart, setWeekStart] = useState("");
  const [followCurrentWeek, setFollowCurrentWeek] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUser>("COMMANDER");
  const [selectedWeeklySlot, setSelectedWeeklySlot] = useState<{
    dayIndex: number;
    shiftIndex: number;
  } | null>(null);
  const [view, setView] = useState<View>("overview");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [guardWeekOpen, setGuardWeekOpen] = useState(false);
  const [guardWeekSignOpen, setGuardWeekSignOpen] = useState(false);
  const [guardPrintOpen, setGuardPrintOpen] = useState(false);
  const [guardWeekSignOff, setGuardWeekSignOff] =
    useState<GuardWeekSignOff | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const sessionEpochRef = useRef(0);
  const loadingRequestRef = useRef(0);
  const guardWeekSubmittingRef = useRef(false);
  const [actionError, setActionError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const { confirm, confirmation } = useInAppConfirm();
  const isCommander = currentUser === "COMMANDER";
  const selected = schedules.find((item) => item.id === selectedId) ?? null;
  const weeklyRoster = buildWeeklyRoster(schedules, weekStart, workItems);

  function clearSessionData() {
    setSchedules([]);
    setDashboard(null);
    setSoldiers([]);
    setRosterMetadata({ squads: [], dutyTags: [] });
    setWorkItems([]);
    setAreaItems([]);
    setNotifications([]);
    setGuardWeekSignOff(null);
    setWeekStart("");
    setSelectedId(null);
    setWorkItemDetail(null);
    setEditingId(null);
    setEditorOpen(false);
    setGuardWeekOpen(false);
    setGuardWeekSignOpen(false);
    setGuardPrintOpen(false);
    setActionError("");
    setDataError("");
    setToast("");
    setMobileNav(false);
  }

  function expireClientSession() {
    sessionEpochRef.current += 1;
    loadingRequestRef.current += 1;
    clearSessionData();
    setDataLoading(false);
    setAuthenticated(false);
    setAuthUser(null);
    setCurrentUser("COMMANDER");
    setView("overview");
    setFollowCurrentWeek(true);
  }

  async function loadData(
    user: AuthUser,
    requestedFrom?: string,
    background = false,
    forceRefresh = false,
  ) {
    const sessionEpoch = sessionEpochRef.current;
    const loadingRequest = background
      ? loadingRequestRef.current
      : ++loadingRequestRef.current;
    const isCurrentRequest = () =>
      sessionEpoch === sessionEpochRef.current &&
      (background || loadingRequest === loadingRequestRef.current);
    const updateProgress = (progress: number, message: string) => {
      if (!background && isCurrentRequest()) {
        setLoadProgress(progress);
        setLoadMessage(message);
      }
    };
    if (!background) {
      setDataLoading(true);
      setDataError("");
      updateProgress(8, "Đang lấy thông tin tổng quan...");
    }
    try {
      const summary = await api.dashboard(forceRefresh);
      if (!isCurrentRequest()) return;
      updateProgress(22, "Đang xác định tuần công tác...");
      const range = requestedFrom
        ? { from: requestedFrom, to: addDays(requestedFrom, 6) }
        : { from: summary.weekStartDate, to: summary.weekEndDate };
      const linkedShiftId =
        typeof window === "undefined"
          ? 0
          : Number(
              new URLSearchParams(window.location.search).get("guardShift"),
            );
      const linkedWorkItemId =
        typeof window === "undefined"
          ? 0
          : Number(new URLSearchParams(window.location.search).get("workItem"));
      if (user.role === "COMMANDER") {
        let completed = 0;
        const total = 8;
        const track = async <T,>(request: Promise<T>) => {
          try {
            return await request;
          } finally {
            completed += 1;
            updateProgress(
              22 + Math.round((completed / total) * 63),
              "Đang tải dữ liệu dành cho Chỉ huy...",
            );
          }
        };
        const [
          guards,
          roster,
          metadata,
          work,
          area,
          notificationPage,
          signOff,
        ] = await Promise.all([
          track(api.guards.list(range.from, range.to, undefined, forceRefresh)),
          track(api.soldiers()),
          track(api.rosterMetadata()),
          track(api.schedules("work-schedules").list()),
          track(api.schedules("area-monitoring").list()),
          track(api.notifications.list(0, 6)),
          track(api.guards.signOff(range.from, forceRefresh)),
          track(api.leaveRequests.list()),
        ]);
        if (!isCurrentRequest()) return;
        const linked =
          linkedShiftId &&
          !guards.content.some((item) => item.id === linkedShiftId)
            ? await api.guards.get(linkedShiftId)
            : null;
        if (!isCurrentRequest()) return;
        setWeekStart(range.from);
        setSchedules(
          [...guards.content, ...(linked ? [linked] : [])].map((item) =>
            mapGuardShift(item),
          ),
        );
        setDashboard(summary);
        setSoldiers(roster.content);
        setRosterMetadata(metadata);
        setGuardWeekSignOff(signOff);
        setWorkItems(dashboardItems(work.content, user));
        setAreaItems(dashboardItems(area.content, user));
        setNotifications(notificationPage.content);
      } else {
        let completed = 0;
        const total = 5;
        const track = async <T,>(request: Promise<T>) => {
          try {
            return await request;
          } finally {
            completed += 1;
            updateProgress(
              22 + Math.round((completed / total) * 63),
              "Đang tải nhiệm vụ của Chiến sĩ...",
            );
          }
        };
        const [guards, work, area, notificationPage] = await Promise.all([
          track(api.guards.list(range.from, range.to, undefined, forceRefresh)),
          track(api.schedules("work-schedules").list()),
          track(api.schedules("area-monitoring").list()),
          track(api.notifications.list(0, 6)),
          track(api.leaveRequests.list()),
        ]);
        if (!isCurrentRequest()) return;
        const linked =
          linkedShiftId &&
          !guards.content.some((item) => item.id === linkedShiftId)
            ? await api.guards.get(linkedShiftId)
            : null;
        if (!isCurrentRequest()) return;
        setWeekStart(range.from);
        setSchedules(
          [...guards.content, ...(linked ? [linked] : [])].map((item) =>
            mapGuardShift(item, user.username),
          ),
        );
        setDashboard(summary);
        setSoldiers([]);
        setGuardWeekSignOff(null);
        setWorkItems(dashboardItems(work.content, user));
        setAreaItems(dashboardItems(area.content, user));
        setNotifications(notificationPage.content);
      }
      updateProgress(92, "Đang hoàn thiện giao diện...");
      if (linkedShiftId) setSelectedId(linkedShiftId);
      if (linkedWorkItemId) {
        const linkedItem = await api.workItems.get(linkedWorkItemId);
        if (!isCurrentRequest()) return;
        setWorkItemDetail(linkedItem);
      }
      updateProgress(100, "Đã tải xong dữ liệu");
      return true;
    } catch (cause) {
      if (!isCurrentRequest()) return false;
      if (cause instanceof ApiError && cause.status === 401)
        expireClientSession();
      else if (!background)
        setDataError(
          cause instanceof Error
            ? cause.message
            : "Không thể tải dữ liệu từ Backend.",
        );
      return false;
    } finally {
      if (!background && isCurrentRequest()) setDataLoading(false);
    }
  }
  const loadDataFromEffect = useEffectEvent(loadData);
  useEffect(() => {
    let active = true;
    api.auth
      .me(true)
      .then((user) => {
        if (!active) return;
        const restoredUser: CurrentUser =
          user.role === "COMMANDER" ? "COMMANDER" : user.fullName;
        setCurrentUser(restoredUser);
        setAuthUser(user);
        setAuthenticated(true);
        const params = new URLSearchParams(window.location.search);
        const generatedWeek =
          params.get("guardGenerated") === "1" ? params.get("weekStart") : null;
        setView(generatedWeek ? "schedules" : getRequestedView(restoredUser));
        void (async () => {
          const loaded = await loadDataFromEffect(
            user,
            generatedWeek ?? undefined,
            false,
            Boolean(generatedWeek),
          );
          if (!active || !generatedWeek || !loaded) return;
          setFollowCurrentWeek(false);
          setWeekStart(generatedWeek);
          setToast(
            "Đã tạo lịch gác thành công. Các ca gác của tuần mới đã được cập nhật.",
          );
          window.history.replaceState(
            {},
            "",
            `/?view=schedules&weekStart=${encodeURIComponent(generatedWeek)}`,
          );
        })();
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useVisibilityPolling(
    () =>
      authUser
        ? loadData(
            authUser,
            followCurrentWeek ? undefined : weekStart || undefined,
            true,
          )
        : undefined,
    authenticated && Boolean(authUser),
  );
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(
      () => setToast(""),
      toast.includes("tạo") ? 6500 : 2800,
    );
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const completed = async (event: Event) => {
      const job = (
        event as CustomEvent<{
          weekStartDate: string;
          result?: { createdShiftCount: number; assignmentCount: number };
        }>
      ).detail;
      setFollowCurrentWeek(false);
      setView("schedules");
      setWeekStart(job.weekStartDate);
      window.history.replaceState(
        {},
        "",
        `/?view=schedules&weekStart=${encodeURIComponent(job.weekStartDate)}`,
      );
      const loaded = authUser
        ? await loadDataFromEffect(authUser, job.weekStartDate, true, true)
        : false;
      if (!loaded) {
        setToast(
          "Lịch gác đã tạo xong nhưng chưa thể tải dữ liệu mới. Vui lòng thử lại.",
        );
        return;
      }
      if (job.result)
        setToast(
          `Đã tạo thành công ${job.result.createdShiftCount} ca gác và ${job.result.assignmentCount} lượt phân công.`,
        );
      document
        .querySelector<HTMLElement>(".main-content")
        ?.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener(GUARD_GENERATION_COMPLETED, completed);
    return () =>
      window.removeEventListener(GUARD_GENERATION_COMPLETED, completed);
  }, [authUser]);
  async function login(username: string, password: string) {
    sessionEpochRef.current += 1;
    loadingRequestRef.current += 1;
    clearSessionData();
    const loggedIn = await api.auth.login(username, password);
    const user: CurrentUser =
      loggedIn.role === "COMMANDER" ? "COMMANDER" : loggedIn.fullName;
    setCurrentUser(user);
    setAuthUser(loggedIn);
    setAuthenticated(true);
    setView(getRequestedView(user));
    await loadData(loggedIn);
  }
  async function logout() {
    if (
      !(await confirm({
        title: "Xác nhận đăng xuất",
        message:
          "Phiên làm việc hiện tại sẽ kết thúc. Bạn có muốn đăng xuất khỏi hệ thống?",
        confirmLabel: "Đăng xuất",
        danger: true,
      }))
    )
      return;
    sessionEpochRef.current += 1;
    loadingRequestRef.current += 1;
    try {
      await api.auth.logout();
    } finally {
      expireClientSession();
    }
  }
  function openCreate() {
    setActionError("");
    setGuardWeekOpen(true);
  }
  function openEdit(id: number) {
    setActionError("");
    setEditingId(id);
    setSelectedId(null);
    setEditorOpen(true);
  }
  async function createGuardWeek(
    monday: string,
    teams: GuardTeamInput[],
    dailyDutyOfficerIds: number[],
  ) {
    if (!authUser || actionBusy || guardWeekSubmittingRef.current) return;
    if (hasActiveGuardGeneration()) {
      setActionError(
        "Một tiến trình tạo lịch gác đang chạy. Hãy theo dõi thanh tiến trình ở góc màn hình.",
      );
      return;
    }
    guardWeekSubmittingRef.current = true;
    setActionBusy(true);
    setActionError("");
    try {
      const job = await api.guards.startGenerateWeek(
        monday,
        teams,
        dailyDutyOfficerIds,
      );
      announceGuardGeneration(job);
      setFollowCurrentWeek(false);
      setWeekStart(monday);
      setGuardWeekOpen(false);
      setToast("Đã bắt đầu tạo lịch gác ở chế độ nền");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401)
        setAuthenticated(false);
      else
        setActionError(
          cause instanceof Error
            ? cause.message
            : "Không thể tạo lịch gác tuần.",
        );
    } finally {
      guardWeekSubmittingRef.current = false;
      setActionBusy(false);
    }
  }
  async function signGuardWeek(password: string, note: string) {
    if (!authUser || !weekStart || actionBusy) return;
    setActionBusy(true);
    setActionError("");
    try {
      const signed = await api.guards.signWeek(weekStart, { password, note });
      setGuardWeekSignOff(signed);
      setGuardWeekSignOpen(false);
      setToast("Đã ký chốt lịch gác tuần");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401)
        setAuthenticated(false);
      else
        setActionError(
          cause instanceof Error
            ? cause.message
            : "Không thể ký chốt lịch gác tuần.",
        );
    } finally {
      setActionBusy(false);
    }
  }
  async function saveSchedule(values: GuardForm, publish: boolean) {
    if (!authUser || actionBusy) return;
    const soldierIds = values.assignedSoldiers
      .map((name) => soldiers.find((item) => item.fullName === name)?.id)
      .filter((id): id is number => id !== undefined);
    if (!soldierIds.length) {
      setActionError("Cần phân công ít nhất một chiến sĩ.");
      return;
    }
    const endDate =
      values.endTime <= values.startTime
        ? addDays(values.date, 1)
        : values.date;
    const current = editingId
      ? schedules.find((item) => item.id === editingId)
      : null;
    const body = {
      startAt: `${values.date}T${values.startTime}:00+07:00`,
      endAt: `${endDate}T${values.endTime}:00+07:00`,
      location: "Cổng chính",
      note: values.note,
      status: (publish || current?.managementStatus === "PUBLISHED"
        ? "PUBLISHED"
        : "DRAFT") as "DRAFT" | "PUBLISHED",
      soldierIds,
    };
    setActionBusy(true);
    setActionError("");
    try {
      const validation = await api.assignmentValidation.guard({
        startAt: body.startAt,
        endAt: body.endAt,
        soldierIds,
        excludeGuardShiftId: editingId ?? undefined,
      });
      if (
        validation.warnings.length &&
        !(await confirm({
          title: "Cảnh báo trùng lịch",
          message: formatConflictWarning(
            validation.warnings.map((warning) => warning.message),
          ),
          confirmLabel: "Vẫn lưu ca gác",
          danger: true,
        }))
      )
        return;
      if (editingId) await api.guards.update(editingId, body);
      else await api.guards.create(body);
      setEditorOpen(false);
      setSelectedId(null);
      setView("schedules");
      setToast(editingId ? "Đã cập nhật ca gác" : "Đã tạo ca gác");
      await loadData(
        authUser,
        followCurrentWeek ? undefined : weekStart || undefined,
        true,
      );
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401)
        setAuthenticated(false);
      else
        setActionError(
          cause instanceof Error
            ? cause.message
            : "Không thể lưu thay đổi ca gác.",
        );
    } finally {
      setActionBusy(false);
    }
  }
  async function updateStatus(id: number, status: ScheduleStatus) {
    if (!authUser || actionBusy) return;
    const item = schedules.find((shift) => shift.id === id);
    const deleting =
      status === "CANCELLED" && item?.managementStatus === "DRAFT";
    const actionLabel = deleting
      ? "Xóa ca nháp"
      : status === "CANCELLED"
        ? "Hủy ca gác"
        : "Công bố ca gác";
    if (
      !(await confirm({
        title: actionLabel,
        message: deleting
          ? "Ca gác nháp sẽ bị xóa khỏi hệ thống."
          : status === "CANCELLED"
            ? "Ca gác sẽ bị hủy và chiến sĩ được phân công sẽ nhận thông báo."
            : "Ca gác sẽ được công bố đến các chiến sĩ được phân công.",
        confirmLabel: actionLabel,
        danger: status === "CANCELLED",
      }))
    )
      return;
    setActionBusy(true);
    try {
      if (deleting) await api.guards.remove(id);
      else await api.guards.status(id, status as "PUBLISHED" | "CANCELLED");
      setSelectedId(null);
      setToast(
        deleting
          ? "Đã xóa ca nháp"
          : status === "CANCELLED"
            ? "Đã hủy ca gác"
            : "Đã công bố ca gác",
      );
      await loadData(
        authUser,
        followCurrentWeek ? undefined : weekStart || undefined,
        true,
      );
    } catch (cause) {
      handleActionError(cause, setAuthenticated, setDataError);
    } finally {
      setActionBusy(false);
    }
  }
  async function acknowledge(id: number) {
    if (!authUser || actionBusy) return;
    setActionBusy(true);
    try {
      await api.guards.acknowledge(id);
      setToast("Đã xác nhận xem lịch");
      await loadData(
        authUser,
        followCurrentWeek ? undefined : weekStart || undefined,
        true,
      );
    } catch (cause) {
      handleActionError(cause, setAuthenticated, setDataError);
    } finally {
      setActionBusy(false);
    }
  }
  async function submitRecord(id: number, record: GuardRecord) {
    if (!authUser || actionBusy) return;
    const resultCondition =
      record.condition === "Bình thường"
        ? "NORMAL"
        : record.condition === "Có sự việc"
          ? "INCIDENT"
          : "REQUIRES_REPORT";
    setActionBusy(true);
    try {
      await api.guards.result(id, {
        resultCondition,
        resultContent: record.content,
        incidentNote: resultCondition === "NORMAL" ? null : record.incident,
      });
      setToast("Đã gửi ghi nhận ca gác");
      setSelectedId(null);
      await loadData(
        authUser,
        followCurrentWeek ? undefined : weekStart || undefined,
        true,
      );
    } catch (cause) {
      handleActionError(cause, setAuthenticated, setDataError);
    } finally {
      setActionBusy(false);
    }
  }
  function changeWeek(days: number) {
    if (authUser && weekStart) {
      setFollowCurrentWeek(false);
      void loadData(authUser, addDays(weekStart, days));
    }
  }
  if (!authReady)
    return (
      <LoadingProgressModal
        progress={Math.max(loadProgress, 5)}
        message={loadMessage}
      />
    );
  if (!authenticated) return <LoginScreen onLogin={login} />;
  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          className="mobile-menu"
          onClick={() => setMobileNav((v) => !v)}
          aria-label="Mở menu"
        >
          <Icon name="menu" />
        </button>
        <UnitLogo compact />
        <div className="brand-copy">
          <strong>QUẢN LÝ TRUNG ĐỘI DÂN QUÂN</strong>
          <span>Ban CHQS phường Bắc Cam Ranh · Dân quân thường trực</span>
        </div>
        <div className="topbar-spacer" />
        <BusinessClock
          value={dashboard?.businessTime}
          frozen={dashboard?.simulationEnabled}
          className="business-clock"
        />
        <NotificationBell
          key={authUser?.username ?? "anonymous"}
          accountKey={authUser?.username ?? "anonymous"}
        />
        <div className="user-select-wrap">
          <div className="avatar">
            {isCommander
              ? "CH"
              : currentUser
                  .split(" ")
                  .slice(-2)
                  .map((word) => word[0])
                  .join("")}
          </div>
          <div className="select-copy">
            <span>
              {isCommander
                ? "Chỉ huy · Ban CHQS phường"
                : "Chiến sĩ · Dân quân thường trực"}
            </span>
            <strong>{isCommander ? "Chỉ huy" : currentUser}</strong>
          </div>
        </div>
        <button className="logout-button" onClick={() => void logout()}>
          Đăng xuất
        </button>
      </header>
      <AppSidebar
        active={view as SidebarItem}
        commander={isCommander}
        open={mobileNav}
        onClose={() => setMobileNav(false)}
        onSelect={(item) => setView(item as View)}
      />
      {dataLoading && !dashboard && (
        <LoadingProgressModal progress={loadProgress} message={loadMessage} />
      )}
      <main className="main-content">
        {dataLoading && dashboard && (
          <InlineLoadingIndicator message="Đang cập nhật dữ liệu mới..." />
        )}
        {dataError && (
          <div className="panel data-state error">
            {dataError}{" "}
            <button
              className="text-button"
              onClick={() =>
                authUser &&
                void loadData(
                  authUser,
                  followCurrentWeek ? undefined : weekStart || undefined,
                )
              }
            >
              Thử lại
            </button>
          </div>
        )}
        {!dataError &&
          view === "overview" &&
          (isCommander ? (
            <CommanderDashboard
              schedules={schedules}
              dashboard={dashboard}
              workItems={workItems}
              areaItems={areaItems}
              notifications={notifications}
              onOpen={setSelectedId}
              onOpenWork={setWorkItemDetail}
              onNavigate={() => setView("schedules")}
            />
          ) : (
            <SoldierDashboard
              soldier={currentUser}
              dashboard={dashboard}
              schedules={schedules}
              workItems={workItems}
              areaItems={areaItems}
              notifications={notifications}
              onOpen={setSelectedId}
              onOpenWork={setWorkItemDetail}
              onNavigate={() => setView("schedules")}
            />
          ))}
        {view === "schedules" &&
          (isCommander ? (
            <>
              <GuardWeekSignPanel
                signOff={guardWeekSignOff}
                hasSchedule={schedules.length > 0}
                onSign={() => {
                  setActionError("");
                  setGuardWeekSignOpen(true);
                }}
              />
              <CommanderSchedules
                schedules={schedules}
                onOpen={setSelectedId}
                onEdit={openEdit}
                onCreate={openCreate}
              />
              <WeeklyRosterBoard
                roster={weeklyRoster}
                onPreview={() => setGuardPrintOpen(true)}
                onOpen={(dayIndex, shiftIndex) =>
                  setSelectedWeeklySlot({ dayIndex, shiftIndex })
                }
                onPrevious={() => changeWeek(-7)}
                onNext={() => changeWeek(7)}
              />
            </>
          ) : (
            <>
              <MySchedules
                soldier={currentUser}
                schedules={schedules}
                onOpen={setSelectedId}
              />
              <div className="soldier-roster-heading">
                <span>THỜI KHÓA BIỂU TOÀN ĐƠN VỊ</span>
                <h2>Toàn bộ ca trực trong tuần</h2>
                <p>
                  Chiến sĩ có thể xem phân công của tất cả các ca và mở từng ô
                  để xem ghi chú bàn giao.
                </p>
              </div>
              <WeeklyRosterBoard
                roster={weeklyRoster}
                onPreview={() => setGuardPrintOpen(true)}
                onOpen={(dayIndex, shiftIndex) =>
                  setSelectedWeeklySlot({ dayIndex, shiftIndex })
                }
                onPrevious={() => changeWeek(-7)}
                onNext={() => changeWeek(7)}
              />
            </>
          ))}
        {view === "soldiers" && isCommander && (
          <SoldierDirectory
            soldiers={soldiers}
            metadata={rosterMetadata}
            onChanged={() =>
              authUser
                ? loadData(
                    authUser,
                    followCurrentWeek ? undefined : weekStart || undefined,
                    true,
                  )
                : Promise.resolve()
            }
          />
        )}
      </main>
      {guardWeekOpen && (
        <GuardWeekSetupModal
          soldiers={soldiers}
          initialDate={weekStart || dashboard?.weekStartDate || ""}
          busy={actionBusy}
          error={actionError}
          onCancel={() => {
            setGuardWeekOpen(false);
            setActionError("");
          }}
          onConfirm={(date, teams, officers) =>
            void createGuardWeek(date, teams, officers)
          }
        />
      )}
      {guardWeekSignOpen && (
        <GuardWeekSignModal
          weekStart={weekStart}
          busy={actionBusy}
          error={actionError}
          onCancel={() => {
            setGuardWeekSignOpen(false);
            setActionError("");
          }}
          onConfirm={(password, note) => void signGuardWeek(password, note)}
        />
      )}
      {editorOpen && (
        <GuardShiftEditor
          soldiers={soldiers}
          defaultDate={dashboard?.date}
          schedule={
            editingId
              ? schedules.find((item) => item.id === editingId)
              : undefined
          }
          busy={actionBusy}
          error={actionError}
          onClose={() => {
            setEditorOpen(false);
            setActionError("");
          }}
          onSave={saveSchedule}
        />
      )}
      {selectedWeeklySlot && (
        <WeeklySlotDetail
          day={weeklyRoster[selectedWeeklySlot.dayIndex]}
          shiftIndex={selectedWeeklySlot.shiftIndex}
          onClose={() => setSelectedWeeklySlot(null)}
        />
      )}
      {guardPrintOpen && weeklyRoster.length > 0 && (
        <SchedulePreview
          orientation="landscape"
          onClose={() => setGuardPrintOpen(false)}
          onDownload={() =>
            printPdfFile(
              reportFilename(
                "lich-gac-cong",
                weeklyRoster[0].date,
                weeklyRoster[6].date,
              ),
            )
          }
        >
          <GuardRosterReport roster={weeklyRoster} signOff={guardWeekSignOff} />
        </SchedulePreview>
      )}
      {selected && (
        <ScheduleDetail
          schedule={
            !isCommander &&
            selected.occurrenceStatus === "COMPLETED" &&
            !selected.guardRecord
              ? { ...selected, status: "PUBLISHED" }
              : selected
          }
          isCommander={isCommander}
          onClose={() => setSelectedId(null)}
          onEdit={() => openEdit(selected.id)}
          onStatus={updateStatus}
          onAcknowledge={acknowledge}
          onRecord={submitRecord}
        />
      )}
      {selected && isCommander && <AssignmentProgress schedule={selected} />}
      {workItemDetail && (
        <WorkItemDetail
          item={workItemDetail}
          onClose={() => {
            setWorkItemDetail(null);
            window.history.replaceState({}, "", "/");
          }}
        />
      )}
      {confirmation}
      {toast && (
        <div className="toast">
          <span>
            <Icon name="check" size={17} />
          </span>
          {toast}
        </div>
      )}
    </div>
  );
}

function buildBalancedGuardTeams(soldiers: Soldier[]) {
  const result: number[][] = [];
  const groups = Array.from(
    new Map(
      soldiers
        .filter(isGuardRosterEligible)
        .map((soldier) => [soldier.squad?.id ?? -soldier.id, [] as Soldier[]]),
    ).keys(),
  ).map((key) =>
    soldiers.filter(
      (soldier) =>
        isGuardRosterEligible(soldier) &&
        (soldier.squad?.id ?? -soldier.id) === key,
    ),
  );
  groups.forEach((active) => {
    if (active.length < 2) return;
    const teamCount = Math.ceil(active.length / 3);
    const threePersonTeams = active.length - teamCount * 2;
    let cursor = 0;
    for (let index = 0; index < teamCount; index++) {
      const size = index < threePersonTeams ? 3 : 2;
      result.push(
        active.slice(cursor, cursor + size).map((soldier) => soldier.id),
      );
      cursor += size;
    }
  });
  return result;
}

function isGuardRosterEligible(soldier: Soldier) {
  const excludedLabels = new Set([
    "bếp",
    "làm việc cho cán bộ",
    "tiểu đội trưởng",
  ]);
  return (
    soldier.active &&
    soldier.guardEligible &&
    !soldier.dutyTags.some((tag) =>
      excludedLabels.has(tag.name.trim().toLocaleLowerCase("vi")),
    )
  );
}

function personInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0])
    .join("")
    .toLocaleUpperCase("vi");
}

function compactPersonName(name: string) {
  return name.trim();
}

function GuardWeekSetupModal({
  soldiers,
  initialDate,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  soldiers: Soldier[];
  initialDate: string;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (
    date: string,
    teams: GuardTeamInput[],
    dailyDutyOfficerIds: number[],
  ) => void;
}) {
  const active = soldiers.filter(isGuardRosterEligible);
  const dutyCandidates = soldiers.filter((soldier) => soldier.active);
  const [date, setDate] = useState(initialDate);
  const [teams, setTeams] = useState<number[][]>(() =>
    buildBalancedGuardTeams(active),
  );
  const [dutyOfficerIds, setDutyOfficerIds] = useState<number[]>(() =>
    dutyCandidates.slice(0, 7).map((soldier) => soldier.id),
  );
  const [localError, setLocalError] = useState("");
  const usedIds = teams.flat();
  const unassigned = active.filter((soldier) => !usedIds.includes(soldier.id));
  function updateMember(
    teamIndex: number,
    memberIndex: number,
    soldierId: number,
  ) {
    setTeams((current) =>
      current.map((team, index) =>
        index === teamIndex
          ? team.map((id, position) =>
              position === memberIndex ? soldierId : id,
            )
          : team,
      ),
    );
    setLocalError("");
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (new Date(`${date}T12:00:00+07:00`).getUTCDay() !== 1) {
      setLocalError("Ngày bắt đầu tuần phải là Thứ Hai.");
      return;
    }
    if (usedIds.length < 12) {
      setLocalError(
        "Cần chọn ít nhất 12 chiến sĩ để bảo đảm tối đa 2 ca/ngày và không trực đêm liên tiếp.",
      );
      return;
    }
    if (new Set(usedIds).size !== usedIds.length) {
      setLocalError("Một chiến sĩ không được nằm trong hai tổ gác.");
      return;
    }
    if (teams.some((team) => team.length < 2 || team.length > 3)) {
      setLocalError("Mỗi tổ gác phải có từ 2 đến 3 người.");
      return;
    }
    if (
      dutyOfficerIds.length !== 7 ||
      dutyOfficerIds.some(
        (id) => !dutyCandidates.some((soldier) => soldier.id === id),
      )
    ) {
      setLocalError("Phải chọn đủ người trực ban cho 7 ngày trong tuần.");
      return;
    }
    if (new Set(dutyOfficerIds).size !== 7) {
      setLocalError("Mỗi người chỉ được trực ban một ngày trong tuần.");
      return;
    }
    onConfirm(
      date,
      teams.map((soldierIds) => ({ soldierIds })),
      dutyOfficerIds,
    );
  }
  return (
    <div className="modal-layer">
      <button
        className="modal-backdrop"
        disabled={busy}
        onClick={onCancel}
        aria-label="Đóng"
      />
      <form className="modal guard-week-setup" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span>TẠO LỊCH GÁC TỰ ĐỘNG</span>
            <h2>Chọn tổ gác và tuần thực hiện</h2>
            <p>
              Mỗi tổ 2–3 người; hệ thống luân phiên cặp, tối đa 2 ca/ngày và
              không xếp hai đêm liên tiếp.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            disabled={busy}
            onClick={onCancel}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="form-body">
          <div className="form-grid two">
            <label>
              <span>Ngày bắt đầu tuần (Thứ Hai)</span>
              <input
                required
                type="date"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setLocalError("");
                }}
              />
            </label>
            <div className="guard-eligibility-note">
              <strong>Quân số được phân ca</strong>
              <small>
                Đã loại tự động: Bếp, Làm việc cho cán bộ và Tiểu đội trưởng.
              </small>
            </div>
          </div>
          <div className="guard-rule-summary">
            <span>
              <b>2</b> người/ca
            </span>
            <span>
              <b>≤ 2</b> ca/ngày
            </span>
            <span>
              <b>21:00–05:00</b> là ca đêm
            </span>
            <span>
              <b>0</b> đêm liên tiếp
            </span>
          </div>
          <section className="daily-duty-officers">
            <header>
              <strong>Người trực ban theo ngày</strong>
              <small>
                Có thể chọn bất kỳ chiến sĩ đang hoạt động; tên được rút gọn để
                dễ quan sát.
              </small>
            </header>
            <div>
              {Array.from({ length: 7 }, (_, dayIndex) => (
                <label key={dayIndex}>
                  <span>Ngày {dayIndex + 1}</span>
                  <select
                    value={dutyOfficerIds[dayIndex] ?? ""}
                    onChange={(event) =>
                      setDutyOfficerIds((current) =>
                        Array.from({ length: 7 }, (_, index) =>
                          index === dayIndex
                            ? Number(event.target.value)
                            : (current[index] ??
                              dutyCandidates[
                                index % Math.max(dutyCandidates.length, 1)
                              ]?.id),
                        ),
                      )
                    }
                  >
                    <option value="">Chọn người trực ban</option>
                    {dutyCandidates.map((soldier) => (
                      <option key={soldier.id} value={soldier.id}>
                        {personInitials(soldier.fullName)} ·{" "}
                        {compactPersonName(soldier.fullName)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </section>
          <div className="guard-team-toolbar">
            <div>
              <strong>
                {teams.length} tổ gác · {usedIds.length} chiến sĩ
              </strong>
              <small>
                Trong tổ 3 người, các cặp A–B, A–C và B–C được xoay vòng.
              </small>
            </div>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => setTeams(buildBalancedGuardTeams(active))}
            >
              Chia tổ cân bằng
            </button>
          </div>
          <div className="guard-team-list">
            {teams.map((team, teamIndex) => (
              <section key={teamIndex}>
                <header>
                  <strong>Tổ {String(teamIndex + 1).padStart(2, "0")}</strong>
                  <span>
                    {team.length === 3 ? "3 cặp luân phiên" : "1 cặp cố định"}
                  </span>
                </header>
                <div className="guard-team-members">
                  {team.map((soldierId, memberIndex) => {
                    const selectedSoldier = active.find(
                      (soldier) => soldier.id === soldierId,
                    );
                    return (
                      <label
                        className="guard-team-member"
                        key={memberIndex}
                        title={selectedSoldier?.fullName}
                      >
                        <span className="guard-member-avatar">
                          {personInitials(
                            selectedSoldier?.fullName ?? "Chiến sĩ",
                          )}
                        </span>
                        <select
                          value={soldierId}
                          aria-label={`Thành viên ${memberIndex + 1} của tổ ${teamIndex + 1}`}
                          disabled={busy}
                          onChange={(event) =>
                            updateMember(
                              teamIndex,
                              memberIndex,
                              Number(event.target.value),
                            )
                          }
                        >
                          {active.map((soldier) => (
                            <option
                              key={soldier.id}
                              value={soldier.id}
                              disabled={
                                usedIds.includes(soldier.id) &&
                                soldier.id !== soldierId
                              }
                            >
                              {compactPersonName(soldier.fullName)}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                  {team.length < 3 && unassigned.length > 0 && (
                    <button
                      type="button"
                      className="team-member-button"
                      onClick={() =>
                        setTeams((current) =>
                          current.map((value, index) =>
                            index === teamIndex
                              ? [...value, unassigned[0].id]
                              : value,
                          ),
                        )
                      }
                    >
                      + Thêm người
                    </button>
                  )}
                  {team.length > 2 && (
                    <button
                      type="button"
                      className="team-member-remove"
                      onClick={() =>
                        setTeams((current) =>
                          current.map((value, index) =>
                            index === teamIndex ? value.slice(0, -1) : value,
                          ),
                        )
                      }
                    >
                      Bớt
                    </button>
                  )}
                </div>
              </section>
            ))}
          </div>
          {unassigned.length > 0 && (
            <p className="guard-unassigned">
              <strong>Chưa xếp tổ:</strong>{" "}
              {unassigned.map((soldier) => soldier.fullName).join(", ")}
            </p>
          )}
          {(localError || error) && (
            <p className="form-error" role="alert">
              {localError || error}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Hủy
          </button>
          <button className="btn btn-primary" disabled={busy} type="submit">
            {busy ? "Đang tạo lịch..." : "Tạo và tự động phân công"}
          </button>
        </div>
      </form>
    </div>
  );
}

function GuardWeekSignPanel({
  signOff,
  hasSchedule,
  onSign,
}: {
  signOff: GuardWeekSignOff | null;
  hasSchedule: boolean;
  onSign: () => void;
}) {
  if (!hasSchedule) return null;
  return (
    <section className={`guard-sign-panel ${signOff?.signed ? "signed" : ""}`}>
      <div>
        <Icon name="shield" size={22} />
        <p>
          <strong>
            {signOff?.signed
              ? "Lịch tuần đã được ký chốt"
              : "Lịch tuần chưa ký chốt"}
          </strong>
          <span>
            {signOff?.signed && signOff.signedBy && signOff.signedAt
              ? `${signOff.signedBy.fullName} · ${new Date(signOff.signedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`
              : "Chỉ ký sau khi toàn bộ 84 ca đã kết thúc; kết quả còn trống sẽ được điền An toàn, bình thường."}
          </span>
        </p>
      </div>
      {signOff?.signed ? (
        <code title={signOff.dataHash ?? ""}>
          {signOff.dataHash?.slice(0, 16)}…
        </code>
      ) : (
        <button className="btn btn-primary" onClick={onSign}>
          Ký chốt tuần
        </button>
      )}
    </section>
  );
}

function GuardWeekSignModal({
  weekStart,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  weekStart: string;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (password: string, note: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="modal-layer">
      <button
        className="modal-backdrop"
        disabled={busy}
        onClick={onCancel}
        aria-label="Đóng"
      />
      <form
        className="module-confirm guard-sign-modal"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(password, note);
        }}
      >
        <div className="module-confirm-icon">
          <Icon name="shield" />
        </div>
        <h2>Ký chốt lịch gác tuần</h2>
        <p>
          Tuần bắt đầu {weekStart ? formatDate(weekStart) : "—"}. Sau khi ký,
          mọi ca trong tuần sẽ bị khóa chỉnh sửa.
        </p>
        <label>
          <span>Mật khẩu Chỉ huy</span>
          <span className="password-input">
            <input
              required
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            >
              <Icon name="eye" size={18} />
            </button>
          </span>
        </label>
        <label>
          <span>Ghi chú ký chốt</span>
          <textarea
            rows={3}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <small>
          Đây là xác nhận điện tử nội bộ, có lưu người ký, thời điểm và mã
          SHA-256 của dữ liệu tuần.
        </small>
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Hủy
          </button>
          <button className="btn btn-primary" disabled={busy} type="submit">
            {busy ? "Đang ký..." : "Xác nhận ký chốt"}
          </button>
        </div>
      </form>
    </div>
  );
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T12:00:00+07:00`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function mapGuardShift(
  item: GuardShift,
  currentUsername?: string,
): GuardSchedule {
  const relevant = currentUsername
    ? item.assignments.find(
        (assignment) => assignment.soldier.username === currentUsername,
      )
    : null;
  const result = relevant?.status === "COMPLETED" ? relevant : undefined;
  const condition =
    result?.resultCondition === "INCIDENT"
      ? "Có sự việc"
      : result?.resultCondition === "REQUIRES_REPORT"
        ? "Cần báo cáo"
        : "Bình thường";
  return {
    id: item.id,
    date: item.date,
    startTime: item.startTime.slice(0, 5),
    endTime: item.endTime.slice(0, 5),
    startAt: item.startAt,
    endAt: item.endAt,
    location: item.location,
    assignedSoldiers: item.assignedSoldiers.map((soldier) => soldier.fullName),
    soldierIds: item.assignedSoldiers.map((soldier) => soldier.id),
    status: item.status,
    managementStatus: item.managementStatus,
    occurrenceStatus: item.occurrenceStatus,
    note: item.note ?? "",
    acknowledged: relevant
      ? relevant.acknowledgedAt !== null
      : item.acknowledged,
    hasIncident: item.hasIncident,
    assignments: item.assignments.map((assignment) => ({
      soldierId: assignment.soldier.id,
      username: assignment.soldier.username,
      fullName: assignment.soldier.fullName,
      acknowledgedAt: assignment.acknowledgedAt,
      status: assignment.status,
      resultCondition: assignment.resultCondition,
      resultContent: assignment.resultContent,
      incidentNote: assignment.incidentNote,
      completedAt: assignment.completedAt,
    })),
    guardRecord: result
      ? {
          condition,
          content: result.resultContent ?? "",
          incident: result.incidentNote ?? "Không phát sinh.",
          submittedAt: result.completedAt ?? "",
        }
      : undefined,
  };
}

function buildWeeklyRoster(
  schedules: GuardSchedule[],
  from: string,
  workItems: WorkItem[] = [],
): WeeklyRosterDay[] {
  if (!from) return [];
  const starts = [7, 9, 11, 13, 15, 17, 19, 21, 23, 1, 3, 5];
  return Array.from({ length: 7 }, (_, dayIndex) => {
    const date = addDays(from, dayIndex);
    const assignments = Array(12).fill("") as string[];
    const slots: NonNullable<WeeklyRosterDay["slots"]> = Array.from(
      { length: 12 },
      () => ({
        id: null,
        status: "upcoming",
        label: "Chưa phân công",
        note: "Chưa có ca gác trong khung giờ này.",
        location: "Cổng chính",
      }),
    );
    schedules
      .filter(
        (item) =>
          operationalGuardDate(item) === date && item.status !== "CANCELLED",
      )
      .forEach((item) => {
        const hour = Number(item.startTime.slice(0, 2));
        const index = starts.reduce(
          (best, value, candidate) =>
            Math.abs(value - hour) < Math.abs(starts[best] - hour)
              ? candidate
              : best,
          0,
        );
        assignments[index] = item.assignedSoldiers.join(", ");
        const incident = item.assignments.find(
          (assignment) => assignment.incidentNote,
        )?.incidentNote;
        slots[index] = {
          id: item.id,
          status: item.hasIncident
            ? "incident"
            : item.occurrenceStatus === "COMPLETED"
              ? "completed"
              : item.occurrenceStatus === "ONGOING"
                ? "ongoing"
                : "upcoming",
          label: item.hasIncident
            ? "Có sự cố"
            : item.occurrenceStatus === "COMPLETED"
              ? "Đã trực"
              : item.occurrenceStatus === "ONGOING"
                ? "Đang trực"
                : "Chưa trực",
          note:
            incident ||
            item.guardRecord?.content ||
            item.note ||
            "Không có ghi chú.",
          location: item.location,
        };
      });
    const dutyOfficerFromWork = [
      ...new Set(
        workItems
          .filter(
            (item) =>
              item.workDate === date && /^TBb\s*:/i.test(item.dutyLeader ?? ""),
          )
          .map((item) =>
            (item.dutyLeader as string).replace(/^TBb\s*:\s*/i, "").trim(),
          )
          .filter(Boolean),
      ),
    ].join(", ");
    const dutyOfficerFromGuard =
      schedules
        .find((item) => operationalGuardDate(item) === date)
        ?.note?.match(/^Trực ban:\s*([^.]*)\./i)?.[1]
        ?.trim() ?? "";
    const dutyOfficerName = dutyOfficerFromWork || dutyOfficerFromGuard;
    const dutyOfficer = dutyOfficerName ? personInitials(dutyOfficerName) : "";
    return { date, dutyOfficer, assignments, slots };
  });
}

function operationalGuardDate(item: GuardSchedule) {
  return Number(item.startTime.slice(0, 2)) < 7
    ? addDays(item.date, -1)
    : item.date;
}

function handleActionError(
  cause: unknown,
  setAuthenticated: (value: boolean) => void,
  setError: (value: string) => void,
) {
  if (cause instanceof ApiError && cause.status === 401)
    setAuthenticated(false);
  else
    setError(
      cause instanceof Error ? cause.message : "Thao tác không thành công.",
    );
}

function formatConflictWarning(messages: string[]) {
  const unique = [...new Set(messages)];
  return `Phát hiện ${unique.length} xung đột phân công:\n\n${unique.map((message) => `• ${message}`).join("\n")}\n\nBạn vẫn muốn lưu phân công này?`;
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
function StatCard({
  icon,
  label,
  value,
  note,
  tone,
}: {
  icon: IconName;
  label: string;
  value: number | string;
  note: string;
  tone: string;
}) {
  const display =
    typeof value === "number" ? value.toString().padStart(2, "0") : value;
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>
        <Icon name={icon} />
      </div>
      <div className="stat-copy">
        <span>{label}</span>
        <strong>{display}</strong>
        <small>{note}</small>
      </div>
    </div>
  );
}

type WeeklySlotStatus = "completed" | "ongoing" | "incident" | "upcoming";

function getWeeklySlotInfo(
  day: WeeklyRosterDay,
  shiftIndex: number,
): {
  status: WeeklySlotStatus;
  label: string;
  note: string;
  id: number | null;
  location: string;
} {
  return (
    day.slots?.[shiftIndex] ?? {
      status: "upcoming",
      label: "Chưa phân công",
      note: "Chưa có ca gác trong khung giờ này.",
      id: null,
      location: "Cổng chính",
    }
  );
}

function WeeklyRosterBoard({
  roster,
  onPreview,
  onOpen,
  onPrevious,
  onNext,
}: {
  roster: WeeklyRosterDay[];
  onPreview: () => void;
  onOpen: (dayIndex: number, shiftIndex: number) => void;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <section className="panel weekly-roster">
      <div className="weekly-roster-head">
        <div>
          <span>
            BAN CHQS PHƯỜNG BẮC CAM RANH · TRUNG ĐỘI DÂN QUÂN THƯỜNG TRỰC
          </span>
          <h2>Lịch gác cổng</h2>
          <p>
            Từ {shortDate(roster[0]?.date ?? "")} đến{" "}
            {shortDate(roster[6]?.date ?? "")} · Mỗi ngày trực tính từ 07:00 đến
            07:00 hôm sau
          </p>
        </div>
        <div>
          <div className="week-legend">
            <span>
              <i className="legend-completed" />
              Đã trực
            </span>
            <span>
              <i className="legend-ongoing" />
              Đang trực
            </span>
            <span>
              <i className="legend-upcoming" />
              Chưa trực
            </span>
          </div>
          <div className="week-navigation">
            <PdfPreviewButton onClick={onPreview} />
            <button className="btn btn-outline" onClick={onPrevious}>
              ‹ Tuần trước
            </button>
            <button className="btn btn-outline" onClick={onNext}>
              Tuần sau ›
            </button>
          </div>
        </div>
      </div>
      <div className="weekly-roster-scroll">
        <table className="weekly-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              {roster.map((day) => (
                <th key={day.date}>
                  {shortDate(day.date)}
                  <small>
                    {day.dutyOfficer ? `TBb: ${day.dutyOfficer}` : "TBb: —"}
                  </small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WEEKLY_SHIFT_TIMES.map((time, shiftIndex) => (
              <tr key={time}>
                <th>{time}</th>
                {roster.map((day, dayIndex) => {
                  const info = getWeeklySlotInfo(day, shiftIndex);
                  const assignedNames =
                    day.assignments[shiftIndex]?.split(", ").filter(Boolean) ??
                    [];
                  return (
                    <td key={`${day.date}-${time}`}>
                      <button
                        type="button"
                        className={`duty-cell duty-${info.status}`}
                        onClick={() => onOpen(dayIndex, shiftIndex)}
                      >
                        <strong className="duty-names">
                          {assignedNames.length ? (
                            assignedNames.map((name) => (
                              <span key={name} title={name}>
                                {name}
                              </span>
                            ))
                          ) : (
                            <span>—</span>
                          )}
                        </strong>
                        <small title={info.label}>{info.label}</small>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="weekly-roster-note">
        <span>
          <Icon name="alert" size={16} />
        </span>
        <p>
          <strong>Quy định bàn giao:</strong> Có mặt trước giờ nhận ca 10 phút,
          kiểm tra trang bị và ký nhận sổ trực.
        </p>
      </div>
    </section>
  );
}
function dashboardItems(schedules: WorkSchedule[], user: AuthUser) {
  void user;
  return schedules
    .filter((schedule) => schedule.status === "PUBLISHED")
    .flatMap((schedule) => schedule.items);
}

function taskPeriod(item: WorkItem) {
  if (item.allDay || item.period === "ALL_DAY") return "Cả ngày";
  const period =
    item.period === "MORNING"
      ? "Sáng"
      : item.period === "AFTERNOON"
        ? "Chiều"
        : item.period === "EVENING"
          ? "Tối"
          : "Theo giờ";
  return `${period} · ${item.startTime?.slice(0, 5) ?? "--:--"}–${item.endTime?.slice(0, 5) ?? "--:--"}`;
}

function prioritizedTasks(items: WorkItem[], today?: string) {
  const priority = { ONGOING: 0, UPCOMING: 1, COMPLETED: 2 } as const;
  return [...items]
    .filter((item) => item.workDate >= (today ?? "") || item.workDate === today)
    .sort(
      (a, b) =>
        Number(b.workDate === today) - Number(a.workDate === today) ||
        priority[a.occurrenceStatus] - priority[b.occurrenceStatus] ||
        `${a.workDate}${a.startTime ?? ""}`.localeCompare(
          `${b.workDate}${b.startTime ?? ""}`,
        ),
    )
    .slice(0, 6);
}

function TaskOverview({
  kicker,
  items,
  today,
  href,
  onOpen,
}: {
  kicker: string;
  items: WorkItem[];
  today?: string;
  href?: string;
  onOpen: (item: WorkItem) => void;
}) {
  const visible = prioritizedTasks(items, today);
  const statusLabel = (status: WorkItem["occurrenceStatus"]) =>
    status === "ONGOING"
      ? "Đang thực hiện"
      : status === "COMPLETED"
        ? "Đã hoàn thành"
        : "Sắp thực hiện";
  return (
    <section className="panel dashboard-task-panel">
      <div className="panel-head">
        <div>
          <span className="section-kicker">{kicker}</span>
        </div>
        {href && (
          <a className="text-button" href={href}>
            Xem chi tiết <Icon name="arrow" size={15} />
          </a>
        )}
      </div>
      <div className="dashboard-task-list">
        {visible.map((item) => (
          <button key={item.id} onClick={() => onOpen(item)}>
            <span className="task-date">
              <strong>
                {item.workDate === today ? "Hôm nay" : shortDate(item.workDate)}
              </strong>
              <small>{taskPeriod(item)}</small>
            </span>
            <span className="task-content">
              <strong>{item.content}</strong>
              <small>
                <Icon name="pin" size={13} />
                {item.location || "Chưa xác định địa điểm"}
              </small>
              <small>
                <Icon name="users" size={13} />
                {item.assignedSoldiers
                  .map((soldier) => soldier.fullName)
                  .join(", ") ||
                  item.participantsDescription ||
                  "Chưa phân công"}
              </small>
            </span>
            <span
              className={`task-state state-${item.occurrenceStatus.toLowerCase()}`}
            >
              {statusLabel(item.occurrenceStatus)}
            </span>
            <Icon name="chevron" size={16} />
          </button>
        ))}
      </div>
      {!visible.length && (
        <EmptyState>Chưa có nhiệm vụ phù hợp trong thời gian tới.</EmptyState>
      )}
    </section>
  );
}

function NotificationOverview({ items }: { items: NotificationItem[] }) {
  const link = (item: NotificationItem) =>
    item.referenceType === "GUARD_SHIFT"
      ? `/?view=schedules&guardShift=${item.referenceId}`
      : item.referenceType === "LEAVE_REQUEST"
        ? `/leave-requests?request=${item.referenceId}`
        : `/?workItem=${item.referenceId}`;
  return (
    <section className="panel dashboard-notifications">
      <div className="panel-head">
        <div>
          <span className="section-kicker">THÔNG TIN CẦN CHÚ Ý</span>
          <h2>Thông báo mới</h2>
        </div>
        <span className="activity-count">
          {items.filter((item) => !item.readAt).length} chưa đọc
        </span>
      </div>
      <div>
        {items.slice(0, 5).map((item) => (
          <a
            key={item.id}
            href={link(item)}
            className={item.readAt ? "read" : "unread"}
          >
            <i />
            <span>
              <strong>{item.title}</strong>
              <small>{item.content}</small>
            </span>
            <Icon name="chevron" size={15} />
          </a>
        ))}
      </div>
      {!items.length && <EmptyState>Chưa có thông báo mới.</EmptyState>}
    </section>
  );
}

function GuardOverview({
  schedules,
  dashboard,
  today,
  onOpen,
  onNavigate,
}: {
  schedules: GuardSchedule[];
  dashboard: Dashboard | null;
  today?: string;
  onOpen: (id: number) => void;
  onNavigate: () => void;
}) {
  const focus = schedules
    .filter(
      (item) =>
        item.status !== "CANCELLED" &&
        (item.date === today ||
          item.occurrenceStatus === "ONGOING" ||
          item.occurrenceStatus === "UPCOMING"),
    )
    .slice(0, 3);
  return (
    <section className="panel guard-overview">
      <div className="panel-head">
        <div>
          <span className="section-kicker text-black">THÔNG TIN TRỰC GÁC</span>
        </div>
        <button className="text-button" onClick={onNavigate}>
          Xem lịch gác <Icon name="arrow" size={15} />
        </button>
      </div>
      <div className="guard-overview-list">
        {focus.map((item) => (
          <button key={item.id} onClick={() => onOpen(item.id)}>
            <span>
              {shortDate(item.date)} · {item.startTime}–{item.endTime}
            </span>
            <strong>{item.assignedSoldiers.join(", ")}</strong>
            <StatusBadge status={item.status} />
          </button>
        ))}
      </div>
      {!focus.length && (
        <EmptyState>Không có ca gác đang diễn ra hoặc sắp tới.</EmptyState>
      )}
    </section>
  );
}

function CommanderDashboard({
  schedules,
  dashboard,
  workItems,
  areaItems,
  notifications,
  onOpen,
  onOpenWork,
  onNavigate,
}: {
  schedules: GuardSchedule[];
  dashboard: Dashboard | null;
  workItems: WorkItem[];
  areaItems: WorkItem[];
  notifications: NotificationItem[];
  onOpen: (id: number) => void;
  onOpenWork: (item: WorkItem) => void;
  onNavigate: () => void;
}) {
  const dashboardDate = dashboard?.date;
  return (
    <div className="home-dashboard">
      <PageHeading
        eyebrow="TRUNG TÂM ĐIỀU HÀNH"
        title="Tổng quan hoạt động đơn vị"
        description={
          dashboardDate
            ? `${formatDate(dashboardDate)} · Theo dõi quân số, công tác tuần và nhiệm vụ địa bàn.`
            : "Theo dõi quân số, công tác tuần và nhiệm vụ địa bàn."
        }
        action={
          <a className="btn btn-primary" href="/work-schedule">
            <Icon name="file" size={17} /> Xem lịch công tác
          </a>
        }
      />
      <div className="home-command-stack">
        <TaskOverview
          kicker="NHIỆM VỤ HÔM NAY"
          items={workItems}
          today={dashboardDate}
          href="/work-schedule"
          onOpen={onOpenWork}
        />
        <TaskOverview
          kicker="PHÂN CÔNG ĐỊA BÀN"
          items={areaItems}
          today={dashboardDate}
          href="/area-monitoring"
          onOpen={onOpenWork}
        />
        <NotificationOverview items={notifications} />
      </div>
    </div>
  );
}

function CommanderSchedules({
  schedules,
  onOpen,
  onEdit,
  onCreate,
}: {
  schedules: GuardSchedule[];
  onOpen: (id: number) => void;
  onEdit: (id: number) => void;
  onCreate: () => void;
}) {
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const filtered = schedules.filter(
    (item) =>
      (!date || item.date === date) && (!status || item.status === status),
  );
  return (
    <>
      <PageHeading
        eyebrow="QUẢN LÝ NHIỆM VỤ"
        title="Lịch gác"
        description="Tạo, phân công và theo dõi toàn bộ ca gác của đơn vị."
        action={
          <button className="btn btn-primary" onClick={onCreate}>
            <Icon name="plus" size={17} /> Tạo ca gác
          </button>
        }
      />
      <section className="panel table-panel">
        <div className="filter-bar">
          <div className="filter-title">
            <Icon name="calendar" />
            <div>
              <strong>Lịch gác đơn vị</strong>
              <span>{filtered.length} ca được hiển thị</span>
            </div>
          </div>
          <div className="filters">
            <label>
              <span>Ngày trực</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              <span>Trạng thái</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="DRAFT">Nháp</option>
                <option value="PUBLISHED">Đã công bố</option>
                <option value="COMPLETED">Đã hoàn thành</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            </label>
            {(date || status) && (
              <button
                className="clear-filter"
                onClick={() => {
                  setDate("");
                  setStatus("");
                }}
              >
                Xóa lọc
              </button>
            )}
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>NGÀY TRỰC</th>
                <th>THỜI GIAN</th>
                <th>VỊ TRÍ</th>
                <th>CHIẾN SĨ</th>
                <th>XÁC NHẬN</th>
                <th>TRẠNG THÁI</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} onClick={() => onOpen(item.id)}>
                  <td>
                    <strong>{shortDate(item.date)}</strong>
                    <small>{formatDate(item.date)}</small>
                  </td>
                  <td>
                    <span className="time-pill">
                      <Icon name="clock" size={14} />
                      {item.startTime} – {item.endTime}
                    </span>
                  </td>
                  <td>{item.location}</td>
                  <td>
                    <div className="soldier-cell">
                      <span>
                        {item.assignedSoldiers[0]
                          .split(" ")
                          .slice(-2)
                          .map((word) => word[0])
                          .join("")}
                      </span>
                      <strong>{item.assignedSoldiers.join(", ")}</strong>
                    </div>
                  </td>
                  <td>
                    <span className={item.acknowledged ? "ack yes" : "ack"}>
                      {item.acknowledged ? "Đã xem" : "Chưa xem"}
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(item.id);
                      }}
                      aria-label="Chỉnh sửa"
                    >
                      <Icon name="edit" size={17} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <EmptyState>Không có ca gác phù hợp với bộ lọc.</EmptyState>
        )}
      </section>
    </>
  );
}

function SoldierDashboard({
  soldier,
  dashboard,
  schedules,
  workItems,
  areaItems,
  notifications,
  onOpen,
  onOpenWork,
  onNavigate,
}: {
  soldier: string;
  dashboard: Dashboard | null;
  schedules: GuardSchedule[];
  workItems: WorkItem[];
  areaItems: WorkItem[];
  notifications: NotificationItem[];
  onOpen: (id: number) => void;
  onOpenWork: (item: WorkItem) => void;
  onNavigate: () => void;
}) {
  void areaItems;
  void notifications;
  return (
    <div className="home-dashboard">
      <PageHeading
        eyebrow="TRANG CÁ NHÂN"
        title={`Chào đồng chí ${soldier.split(" ").slice(-2).join(" ")}`}
        description={
          dashboard?.date
            ? `${formatDate(dashboard.date)} · Các nhiệm vụ được phân công cho đồng chí.`
            : "Các nhiệm vụ được phân công cho đồng chí."
        }
      />
      <div className="home-primary-grid">
        <GuardOverview
          schedules={schedules}
          dashboard={dashboard}
          today={dashboard?.date}
          onOpen={onOpen}
          onNavigate={onNavigate}
        />
        <TaskOverview
          kicker="CÔNG VIỆC HÔM NAY VÀ SẮP TỚI"
          items={workItems}
          today={dashboard?.date}
          onOpen={onOpenWork}
        />
      </div>
    </div>
  );
}

function MySchedules({
  soldier,
  schedules,
  onOpen,
}: {
  soldier: string;
  schedules: GuardSchedule[];
  onOpen: (id: number) => void;
}) {
  const [tab, setTab] = useState<"upcoming" | "completed">("upcoming");
  const own = schedules.filter(
    (item) =>
      item.assignedSoldiers.includes(soldier) &&
      ["PUBLISHED", "COMPLETED"].includes(item.status),
  );
  const filtered = own.filter((item) =>
    tab === "upcoming"
      ? item.status === "PUBLISHED"
      : item.status === "COMPLETED",
  );
  return (
    <>
      <PageHeading
        eyebrow="NHIỆM VỤ CÁ NHÂN"
        title="Lịch gác của tôi"
        description="Các ca gác đã được Chỉ huy công bố và phân công cho đồng chí."
      />
      <div className="tabs">
        <button
          className={tab === "upcoming" ? "active" : ""}
          onClick={() => setTab("upcoming")}
        >
          Sắp tới{" "}
          <span>
            {own.filter((item) => item.status === "PUBLISHED").length}
          </span>
        </button>
        <button
          className={tab === "completed" ? "active" : ""}
          onClick={() => setTab("completed")}
        >
          Đã hoàn thành{" "}
          <span>
            {own.filter((item) => item.status === "COMPLETED").length}
          </span>
        </button>
      </div>
      <div className="my-schedule-grid">
        {filtered.map((item) => (
          <button
            className="my-shift-card"
            key={item.id}
            onClick={() => onOpen(item.id)}
          >
            <div className="my-card-top">
              <div>
                <span>{shortDate(item.date)}</span>
                <strong>{formatDate(item.date)}</strong>
              </div>
              <StatusBadge status={item.status} />
            </div>

            <div className="my-card-time text-black">
              <strong className="text-black">
                {item.startTime} – {item.endTime}
              </strong>
            </div>

            <div className="my-card-place">
              <Icon name="pin" size={16} />
              <strong>{item.location}</strong>
            </div>

            <div className="my-card-foot">
              <span className={item.acknowledged ? "ack yes" : "ack"}>
                <Icon name={item.acknowledged ? "check" : "eye"} size={13} />
                {item.acknowledged ? "Đã xác nhận" : "Chưa xác nhận"}
              </span>
              <Icon name="chevron" size={16} />
            </div>
          </button>
        ))}
      </div>
      {!filtered.length && (
        <div className="panel">
          <EmptyState>
            {tab === "upcoming"
              ? "Chưa có ca gác sắp tới."
              : "Chưa có ca gác đã hoàn thành."}
          </EmptyState>
        </div>
      )}
    </>
  );
}

function SoldierDirectory({
  soldiers,
  metadata,
  onChanged,
}: {
  soldiers: Soldier[];
  metadata: RosterMetadata;
  onChanged: () => Promise<unknown>;
}) {
  const emptyForm: SoldierCreateInput = {
    username: "",
    password: "",
    fullName: "",
    rankOrPosition: "Chiến sĩ DQTT",
    active: true,
    squadId: metadata.squads[0]?.id ?? null,
    dutyTagIds: [],
  };
  const [editing, setEditing] = useState<Soldier | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [newTag, setNewTag] = useState("");
  const [newTagGuardEligible, setNewTagGuardEligible] = useState(true);
  const [editingTagId, setEditingTagId] = useState<number | null>(null);
  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, squadId: metadata.squads[0]?.id ?? null });
    setFormError("");
    setShowPassword(false);
  }
  function openEdit(soldier: Soldier) {
    setEditing(soldier);
    setForm({
      username: soldier.username,
      password: "",
      fullName: soldier.fullName,
      rankOrPosition: soldier.rankOrPosition || "Chiến sĩ DQTT",
      active: soldier.active,
      squadId: soldier.squad?.id ?? null,
      dutyTagIds: soldier.dutyTags.map((tag) => tag.id),
    });
    setFormError("");
    setShowPassword(false);
  }
  async function saveSoldier(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFormError("");
    try {
      if (editing)
        await api.updateSoldier(editing.id, {
          password: form.password || undefined,
          fullName: form.fullName,
          rankOrPosition: form.rankOrPosition,
          active: form.active,
          squadId: form.squadId,
          dutyTagIds: form.dutyTagIds,
        });
      else await api.createSoldier(form);
      await onChanged();
      setEditing(undefined);
    } catch (cause) {
      setFormError(
        cause instanceof Error
          ? cause.message
          : "Không thể lưu thông tin chiến sĩ.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function addTag() {
    if (!newTag.trim() || busy) return;
    setBusy(true);
    setFormError("");
    try {
      const tag = editingTagId
        ? await api.updateDutyTag(editingTagId, {
            name: newTag.trim(),
            guardEligible: newTagGuardEligible,
          })
        : await api.createDutyTag({
            name: newTag.trim(),
            guardEligible: newTagGuardEligible,
          });
      if (!editingTagId)
        setForm((value) => ({
          ...value,
          dutyTagIds: [...value.dutyTagIds, tag.id],
        }));
      setNewTag("");
      setEditingTagId(null);
      setNewTagGuardEligible(true);
      await onChanged();
    } catch (cause) {
      setFormError(
        cause instanceof Error ? cause.message : "Không thể lưu nhãn.",
      );
    } finally {
      setBusy(false);
    }
  }
  const filtered = soldiers;
  return (
    <>
      <PageHeading
        eyebrow="QUẢN LÝ QUÂN SỐ"
        title="Quân số theo tiểu đội"
        description="Theo dõi biên chế, nhiệm vụ và khả năng tham gia trực gác."
        action={
          <button className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={17} /> Thêm chiến sĩ
          </button>
        }
      />
      <section className="panel duty-tag-management">
        <div>
          <strong>Quản lý nhãn công tác</strong>
          <small>Tạo mới hoặc sửa nhãn và quyền tham gia trực gác.</small>
        </div>
        <select
          value={editingTagId ?? ""}
          onChange={(event) => {
            const id = event.target.value ? Number(event.target.value) : null;
            const tag = metadata.dutyTags.find((item) => item.id === id);
            setEditingTagId(id);
            setNewTag(tag?.name ?? "");
            setNewTagGuardEligible(tag?.guardEligible ?? true);
          }}
        >
          <option value="">Tạo nhãn mới</option>
          {metadata.dutyTags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>
        <input
          value={newTag}
          onChange={(event) => setNewTag(event.target.value)}
          placeholder="Tên nhãn công tác"
        />
        <label>
          <input
            type="checkbox"
            checked={newTagGuardEligible}
            onChange={(event) => setNewTagGuardEligible(event.target.checked)}
          />{" "}
          Có thể trực gác
        </label>
        <button
          type="button"
          className="btn btn-outline"
          disabled={busy || !newTag.trim()}
          onClick={() => void addTag()}
        >
          {editingTagId ? "Lưu thay đổi" : "Thêm nhãn"}
        </button>
      </section>
      <section className="panel soldier-directory soldier-directory-compact">
        <div className="squad-columns">
          {metadata.squads.map((squad) => {
            const members = filtered.filter(
              (soldier) => soldier.squad?.id === squad.id,
            );
            const leader = members.find((soldier) =>
              soldier.dutyTags.some((tag) => tag.name === "Tiểu đội trưởng"),
            );
            return (
              <section className="squad-column" key={squad.id}>
                <header>
                  <div>
                    <span>{squad.code}</span>
                    <div>
                      <strong>{squad.name}</strong>
                      <small>
                        {members.length} đồng chí
                        {leader
                          ? ` · TĐT: ${compactPersonName(leader.fullName)}`
                          : ""}
                      </small>
                    </div>
                  </div>
                </header>
                <div className="squad-member-list">
                  {members.map((soldier) => (
                    <button
                      type="button"
                      className="squad-member"
                      key={soldier.id}
                      onClick={() => openEdit(soldier)}
                    >
                      <span className="person-avatar">
                        {personInitials(soldier.fullName)}
                      </span>
                      <span className="squad-member-copy">
                        <strong title={soldier.fullName}>
                          {compactPersonName(soldier.fullName)}
                        </strong>
                        <small>
                          {soldier.rankOrPosition || "Chiến sĩ DQTT"}
                        </small>
                        <span className="duty-tag-row">
                          {soldier.dutyTags.map((tag) => (
                            <i
                              className={tag.guardEligible ? "" : "excluded"}
                              key={tag.id}
                            >
                              {tag.name}
                            </i>
                          ))}
                          {!soldier.guardEligible && (
                            <i className="excluded">Không xếp gác</i>
                          )}
                        </span>
                      </span>
                    </button>
                  ))}
                  {!members.length && (
                    <small className="squad-empty">Chưa có chiến sĩ</small>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        {filtered.some((soldier) => !soldier.squad) && (
          <div className="unassigned-soldiers">
            <strong>Chưa xếp tiểu đội</strong>
            {filtered
              .filter((soldier) => !soldier.squad)
              .map((soldier) => (
                <button key={soldier.id} onClick={() => openEdit(soldier)}>
                  {soldier.fullName}
                </button>
              ))}
          </div>
        )}
      </section>
      {editing !== undefined && (
        <div className="modal-layer">
          <button
            className="modal-backdrop"
            disabled={busy}
            onClick={() => setEditing(undefined)}
            aria-label="Đóng"
          />
          <form className="modal soldier-create-modal" onSubmit={saveSoldier}>
            <div className="modal-head">
              <div>
                <span>QUẢN LÝ QUÂN SỐ</span>
                <h2>{editing ? "Cập nhật chiến sĩ" : "Thêm chiến sĩ mới"}</h2>
                <p>Thông tin biên chế và phân loại công tác.</p>
              </div>
              <button
                type="button"
                className="modal-close"
                disabled={busy}
                onClick={() => setEditing(undefined)}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="form-body">
              <div className="form-grid two">
                <label>
                  <span>
                    Họ và tên <b>*</b>
                  </span>
                  <input
                    required
                    value={form.fullName}
                    onChange={(event) =>
                      setForm({ ...form, fullName: event.target.value })
                    }
                  />
                </label>
                <label>
                  <span>
                    Tên đăng nhập <b>*</b>
                  </span>
                  <input
                    required
                    disabled={Boolean(editing)}
                    minLength={3}
                    pattern="[a-zA-Z0-9._-]+"
                    value={form.username}
                    onChange={(event) =>
                      setForm({ ...form, username: event.target.value })
                    }
                  />
                </label>
                <label>
                  <span>
                    {editing ? "Mật khẩu mới (nếu đổi)" : "Mật khẩu *"}
                  </span>
                  <span className="password-input">
                    <input
                      required={!editing}
                      type={showPassword ? "text" : "password"}
                      minLength={8}
                      value={form.password}
                      onChange={(event) =>
                        setForm({ ...form, password: event.target.value })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      <Icon name="eye" size={18} />
                    </button>
                  </span>
                </label>
                <label>
                  <span>Chức vụ</span>
                  <input
                    value={form.rankOrPosition}
                    onChange={(event) =>
                      setForm({ ...form, rankOrPosition: event.target.value })
                    }
                  />
                </label>
                <label>
                  <span>
                    Tiểu đội <b>*</b>
                  </span>
                  <select
                    required
                    value={form.squadId ?? ""}
                    onChange={(event) =>
                      setForm({ ...form, squadId: Number(event.target.value) })
                    }
                  >
                    <option value="">Chọn tiểu đội</option>
                    {metadata.squads.map((squad) => (
                      <option key={squad.id} value={squad.id}>
                        {squad.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Trạng thái</span>
                  <select
                    value={form.active ? "active" : "inactive"}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        active: event.target.value === "active",
                      })
                    }
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="inactive">Ngừng hoạt động</option>
                  </select>
                </label>
              </div>
              <div className="duty-tag-editor">
                <span>Nhãn công tác</span>
                <div className="duty-tag-options">
                  {metadata.dutyTags.map((tag) => (
                    <label
                      key={tag.id}
                      className={
                        form.dutyTagIds.includes(tag.id) ? "selected" : ""
                      }
                    >
                      <input
                        type="checkbox"
                        checked={form.dutyTagIds.includes(tag.id)}
                        onChange={() =>
                          setForm((value) => ({
                            ...value,
                            dutyTagIds: value.dutyTagIds.includes(tag.id)
                              ? value.dutyTagIds.filter((id) => id !== tag.id)
                              : [...value.dutyTagIds, tag.id],
                          }))
                        }
                      />
                      <span>{tag.name}</span>
                      {!tag.guardEligible && <small>Không xếp gác</small>}
                    </label>
                  ))}
                </div>
                <div className="new-duty-tag">
                  <input
                    value={newTag}
                    onChange={(event) => setNewTag(event.target.value)}
                    placeholder="Thêm nhãn khác..."
                  />
                  <label>
                    <input
                      type="checkbox"
                      checked={newTagGuardEligible}
                      onChange={(event) =>
                        setNewTagGuardEligible(event.target.checked)
                      }
                    />{" "}
                    Có thể trực gác
                  </label>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => void addTag()}
                  >
                    Thêm nhãn
                  </button>
                </div>
              </div>
              {formError && <p className="form-error">{formError}</p>}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => setEditing(undefined)}
              >
                Hủy
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Đang lưu..." : "Lưu thông tin"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

function WeeklySlotDetail({
  day,
  shiftIndex,
  onClose,
}: {
  day: WeeklyRosterDay;
  shiftIndex: number;
  onClose: () => void;
}) {
  const info = getWeeklySlotInfo(day, shiftIndex);
  return (
    <div className="modal-layer">
      <button className="modal-backdrop" onClick={onClose} aria-label="Đóng" />
      <div className="modal slot-detail-modal">
        <div className="modal-head">
          <div>
            <span>CHI TIẾT CA GÁC CỔNG</span>
            <h2>{WEEKLY_SHIFT_TIMES[shiftIndex]}</h2>
            <p>{formatDate(day.date)}</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="slot-detail-body">
          <div className={`slot-status-banner ${info.status}`}>
            <span>
              <Icon
                name={
                  info.status === "incident"
                    ? "alert"
                    : info.status === "completed"
                      ? "check"
                      : "clock"
                }
              />
            </span>
            <div>
              <strong>{info.label}</strong>
              <small>
                {info.status === "incident"
                  ? "Ca gác có nội dung cần Chỉ huy xem lại"
                  : info.status === "completed"
                    ? "Chiến sĩ đã hoàn thành ca trực"
                    : info.id
                      ? "Ca gác chưa đến thời gian thực hiện"
                      : "Chưa có phân công"}
              </small>
            </div>
          </div>
          <dl className="slot-facts">
            <div>
              <dt>Chiến sĩ được phân công</dt>
              <dd>{day.assignments[shiftIndex] || "Chưa phân công"}</dd>
            </div>
            <div>
              <dt>Vị trí</dt>
              <dd>{info.location}</dd>
            </div>
          </dl>
          <div className="soldier-note">
            <span>GHI NHẬN CỦA CHIẾN SĨ</span>
            <p>{info.note}</p>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

function WorkItemDetail({
  item,
  onClose,
}: {
  item: WorkItem;
  onClose: () => void;
}) {
  const period = item.allDay
    ? "Cả ngày"
    : item.period === "MORNING"
      ? "Buổi sáng"
      : item.period === "AFTERNOON"
        ? "Buổi chiều"
        : "Buổi tối";
  return (
    <div className="modal-layer">
      <button className="modal-backdrop" onClick={onClose} aria-label="Đóng" />
      <div className="drawer">
        <div className="drawer-head">
          <div>
            <span>CHI TIẾT NHIỆM VỤ</span>
            <h2>{item.content}</h2>
          </div>
          <button className="modal-close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">
          <div className="detail-section">
            <span className="detail-label">THỜI GIAN VÀ ĐỊA ĐIỂM</span>
            <div className="detail-list">
              <div>
                <span className="detail-list-icon">
                  <Icon name="calendar" />
                </span>
                <p>
                  <small>Ngày thực hiện</small>
                  <strong>
                    {formatDate(item.workDate)} · {period}
                  </strong>
                </p>
              </div>
              <div>
                <span className="detail-list-icon">
                  <Icon name="clock" />
                </span>
                <p>
                  <small>Khung giờ</small>
                  <strong>
                    {item.allDay
                      ? "Cả ngày"
                      : `${item.startTime?.slice(0, 5)} – ${item.endTime?.slice(0, 5)}`}
                  </strong>
                </p>
              </div>
              <div>
                <span className="detail-list-icon">
                  <Icon name="pin" />
                </span>
                <p>
                  <small>Địa điểm / khu vực</small>
                  <strong>{item.location || "Chưa xác định"}</strong>
                </p>
              </div>
            </div>
          </div>
          <div className="detail-section">
            <span className="detail-label">LỰC LƯỢNG THỰC HIỆN</span>
            <div className="detail-list">
              <div>
                <span className="detail-list-icon">
                  <Icon name="users" />
                </span>
                <p>
                  <small>Chiến sĩ được phân công</small>
                  <strong>
                    {item.assignedSoldiers
                      .map((soldier) => soldier.fullName)
                      .join(", ") || "Chưa phân công"}
                  </strong>
                </p>
              </div>
              <div>
                <span className="detail-list-icon">
                  <Icon name="file" />
                </span>
                <p>
                  <small>Ghi chú</small>
                  <strong>
                    {item.note || item.preparation || "Không có ghi chú"}
                  </strong>
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="drawer-actions">
          <button className="btn btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

function AssignmentProgress({ schedule }: { schedule: GuardSchedule }) {
  return (
    <aside className="assignment-progress-panel">
      <div className="assignment-progress-head">
        <span>THEO DÕI TỪNG CHIẾN SĨ</span>
        <strong>{schedule.assignments.length} người được phân công</strong>
      </div>
      <div className="assignment-progress-list">
        {schedule.assignments.map((assignment) => (
          <article
            key={assignment.soldierId}
            className={assignment.incidentNote ? "has-incident" : ""}
          >
            <div>
              <strong>{assignment.fullName}</strong>
              <small>@{assignment.username}</small>
            </div>
            <span
              className={
                assignment.acknowledgedAt
                  ? "person-state confirmed"
                  : "person-state"
              }
            >
              {assignment.acknowledgedAt ? "Đã xác nhận" : "Chưa xác nhận"}
            </span>
            <dl>
              <div>
                <dt>Thực hiện</dt>
                <dd>
                  {assignment.status === "COMPLETED"
                    ? "Đã gửi kết quả"
                    : "Chưa hoàn tất"}
                </dd>
              </div>
              {assignment.resultCondition && (
                <div>
                  <dt>Kết quả</dt>
                  <dd>
                    {assignment.resultCondition === "NORMAL"
                      ? "Bình thường"
                      : assignment.resultCondition === "INCIDENT"
                        ? "Có sự cố"
                        : "Cần báo cáo"}
                  </dd>
                </div>
              )}
              {assignment.resultContent && (
                <div className="wide">
                  <dt>Nội dung</dt>
                  <dd>{assignment.resultContent}</dd>
                </div>
              )}
              {assignment.incidentNote && (
                <div className="wide incident">
                  <dt>Sự cố / vấn đề</dt>
                  <dd>{assignment.incidentNote}</dd>
                </div>
              )}
            </dl>
          </article>
        ))}
      </div>
    </aside>
  );
}

function GuardShiftEditor({
  soldiers,
  defaultDate,
  schedule,
  busy = false,
  error = "",
  onClose,
  onSave,
}: {
  soldiers: Soldier[];
  defaultDate?: string;
  schedule?: GuardSchedule;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onSave: (values: GuardForm, publish: boolean) => void;
}) {
  const activeSoldiers = soldiers.filter((item) => item.active);
  const [form, setForm] = useState<GuardForm>(
    schedule
      ? {
          date: schedule.date,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          location: schedule.location,
          assignedSoldiers: [...schedule.assignedSoldiers],
          status: schedule.status,
          note: schedule.note,
        }
      : {
          ...EMPTY_FORM,
          date: defaultDate ?? vietnamToday(),
          assignedSoldiers: activeSoldiers
            .slice(0, 2)
            .map((item) => item.fullName),
        },
  );
  const [search, setSearch] = useState("");
  const candidates = activeSoldiers.filter(
    (item) =>
      !form.assignedSoldiers.includes(item.fullName) &&
      (!search ||
        item.fullName
          .toLocaleLowerCase("vi")
          .includes(search.toLocaleLowerCase("vi")) ||
        item.username.toLowerCase().includes(search.toLowerCase())),
  );
  function toggleSoldier(name: string) {
    setForm((current) => ({
      ...current,
      assignedSoldiers: current.assignedSoldiers.includes(name)
        ? current.assignedSoldiers.filter((item) => item !== name)
        : [...current.assignedSoldiers, name],
    }));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(form, schedule?.managementStatus === "PUBLISHED");
  }
  return (
    <div className="modal-layer">
      <button
        className="modal-backdrop"
        disabled={busy}
        onClick={onClose}
        aria-label="Đóng"
      />
      <form className="modal editor-modal guard-shift-editor" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span>CẬP NHẬT PHÂN CÔNG</span>
            <h2>{schedule ? "Chỉnh sửa ca gác" : "Tạo ca gác"}</h2>
            <p>
              Điều chỉnh thời gian, ghi chú và gán chiến sĩ tương tự danh sách
              assignee.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            disabled={busy}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="form-body">
          <div className="form-section-title">
            <span>1</span>
            <div>
              <strong>Thời gian thực hiện</strong>
              <small>Hỗ trợ ca gác qua đêm</small>
            </div>
          </div>
          <div className="form-grid three">
            <label>
              <span>
                Ngày trực <b>*</b>
              </span>
              <input
                required
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm({ ...form, date: event.target.value })
                }
              />
            </label>
            <label>
              <span>
                Giờ bắt đầu <b>*</b>
              </span>
              <input
                required
                type="time"
                value={form.startTime}
                onChange={(event) =>
                  setForm({ ...form, startTime: event.target.value })
                }
              />
            </label>
            <label>
              <span>
                Giờ kết thúc <b>*</b>
              </span>
              <input
                required
                type="time"
                value={form.endTime}
                onChange={(event) =>
                  setForm({ ...form, endTime: event.target.value })
                }
              />
            </label>
          </div>
          <div className="form-section-title">
            <span>2</span>
            <div>
              <strong>Assignee ca gác</strong>
              <small>Nhấn để thêm hoặc bỏ chiến sĩ khỏi ca</small>
            </div>
          </div>
          <div className="assignee-picker">
            <div className="assignee-selected">
              {form.assignedSoldiers.map((name) => (
                <button
                  type="button"
                  key={name}
                  disabled={busy}
                  onClick={() => toggleSoldier(name)}
                >
                  <span>
                    {name
                      .split(" ")
                      .slice(-2)
                      .map((word) => word[0])
                      .join("")}
                  </span>
                  {name}
                  <b>×</b>
                </button>
              ))}
              {!form.assignedSoldiers.length && (
                <small>Chưa có chiến sĩ được phân công.</small>
              )}
            </div>
            <label>
              <span>Tìm và thêm chiến sĩ</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nhập tên hoặc tài khoản..."
              />
            </label>
            {search && (
              <div className="assignee-results">
                {candidates.slice(0, 8).map((soldier) => (
                  <button
                    type="button"
                    key={soldier.id}
                    onClick={() => {
                      toggleSoldier(soldier.fullName);
                      setSearch("");
                    }}
                  >
                    <span>{soldier.fullName}</span>
                    <small>
                      @{soldier.username} ·{" "}
                      {soldier.rankOrPosition || "Chiến sĩ DQTT"}
                    </small>
                  </button>
                ))}
                {!candidates.length && (
                  <small>Không còn chiến sĩ phù hợp.</small>
                )}
              </div>
            )}
          </div>
          <label className="full-field">
            <span>Ghi chú nhiệm vụ</span>
            <textarea
              rows={3}
              value={form.note}
              onChange={(event) =>
                setForm({ ...form, note: event.target.value })
              }
              placeholder="Yêu cầu, lưu ý bàn giao ca..."
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Icon name="check" size={16} />
            {busy ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ScheduleEditor({
  soldiers,
  defaultDate,
  schedule,
  busy = false,
  onClose,
  onSave,
}: {
  soldiers: Soldier[];
  defaultDate?: string;
  schedule?: GuardSchedule;
  busy?: boolean;
  onClose: () => void;
  onSave: (values: GuardForm, publish: boolean) => void;
}) {
  const soldierNames = soldiers
    .filter((item) => item.active)
    .map((item) => item.fullName);
  const SOLDIERS = soldierNames;
  const [form, setForm] = useState<GuardForm>(
    schedule
      ? {
          date: schedule.date,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          location: schedule.location,
          assignedSoldiers: [...schedule.assignedSoldiers],
          status: schedule.status,
          note: schedule.note,
        }
      : {
          ...EMPTY_FORM,
          date: defaultDate ?? vietnamToday(),
          assignedSoldiers: soldierNames.slice(0, 2),
        },
  );
  function submit(event: FormEvent, publish: boolean) {
    event.preventDefault();
    onSave(form, publish);
  }
  if (busy)
    return (
      <div className="modal-layer">
        <button className="modal-backdrop" disabled aria-label="Đang lưu" />
        <div className="module-confirm">
          <div className="auth-loading">
            <span />
          </div>
          <h2>Đang lưu thay đổi...</h2>
          <p>Vui lòng chờ hệ thống cập nhật dữ liệu ca gác.</p>
        </div>
      </div>
    );
  return (
    <div className="modal-layer">
      <button className="modal-backdrop" onClick={onClose} aria-label="Đóng" />
      <form className="modal editor-modal" onSubmit={(e) => submit(e, false)}>
        <div className="modal-head">
          <div>
            <span>
              {schedule ? "CẬP NHẬT PHÂN CÔNG" : "PHÂN CÔNG NHIỆM VỤ"}
            </span>
            <h2>{schedule ? "Chỉnh sửa ca gác" : "Tạo ca gác mới"}</h2>
            <p>Điền đầy đủ thông tin ca trực và chiến sĩ thực hiện.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="form-body">
          <div className="form-section-title">
            <span>1</span>
            <div>
              <strong>Thời gian thực hiện</strong>
              <small>Ngày và khung giờ của ca gác</small>
            </div>
          </div>
          <div className="form-grid three">
            <label>
              <span>
                Ngày trực <b>*</b>
              </span>
              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </label>
            <label>
              <span>
                Giờ bắt đầu <b>*</b>
              </span>
              <input
                required
                type="time"
                value={form.startTime}
                onChange={(e) =>
                  setForm({ ...form, startTime: e.target.value })
                }
              />
            </label>
            <label>
              <span>
                Giờ kết thúc <b>*</b>
              </span>
              <input
                required
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              />
            </label>
          </div>
          <div className="form-section-title">
            <span>2</span>
            <div>
              <strong>Phân công nhiệm vụ</strong>
              <small>Vị trí và chiến sĩ nhận ca</small>
            </div>
          </div>
          <div className="form-grid three">
            <label>
              <span>
                Địa điểm <b>*</b>
              </span>
              <select
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              >
                {LOCATIONS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            {form.assignedSoldiers.map((soldier, index) => (
              <label key={index}>
                <span>
                  Chiến sĩ {index + 1} <b>*</b>
                </span>
                <select
                  value={soldier}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      assignedSoldiers: form.assignedSoldiers.map(
                        (item, personIndex) =>
                          personIndex === index ? e.target.value : item,
                      ),
                    })
                  }
                >
                  {SOLDIERS.map((item) => (
                    <option
                      key={item}
                      disabled={
                        form.assignedSoldiers.includes(item) && item !== soldier
                      }
                    >
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <label className="full-field">
            <span>Ghi chú nhiệm vụ</span>
            <textarea
              rows={3}
              placeholder="Nhập yêu cầu, lưu ý trong ca gác..."
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Hủy bỏ
          </button>
          <div>
            <button type="submit" className="btn btn-outline">
              <Icon name="file" size={16} /> Lưu nháp
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={(e) => submit(e, true)}
            >
              <Icon name="check" size={16} />{" "}
              {schedule?.status === "PUBLISHED"
                ? "Lưu thay đổi"
                : "Công bố lịch"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function ScheduleDetail({
  schedule,
  isCommander,
  onClose,
  onEdit,
  onStatus,
  onAcknowledge,
  onRecord,
}: {
  schedule: GuardSchedule;
  isCommander: boolean;
  onClose: () => void;
  onEdit: () => void;
  onStatus: (id: number, status: ScheduleStatus) => void;
  onAcknowledge: (id: number) => void;
  onRecord: (id: number, record: GuardRecord) => void;
}) {
  const [recordMode, setRecordMode] = useState(false);
  const [condition, setCondition] =
    useState<GuardRecord["condition"]>("Bình thường");
  const [content, setContent] = useState("Ca trực diễn ra bình thường.");
  const [incident, setIncident] = useState("Không phát sinh.");
  function sendRecord(event: FormEvent) {
    event.preventDefault();
    onRecord(schedule.id, {
      condition,
      content,
      incident,
      submittedAt: new Date().toISOString(),
    });
  }
  return (
    <div className="modal-layer">
      <button className="modal-backdrop" onClick={onClose} aria-label="Đóng" />
      <div className="drawer">
        <div className="drawer-head">
          <div>
            <span>CHI TIẾT CA GÁC</span>
            <h2>Mã ca #{schedule.id.toString().slice(-4)}</h2>
          </div>
          <button className="modal-close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">
          <div className="detail-date">
            <div>
              <span>
                {new Date(`${schedule.date}T00:00:00`)
                  .toLocaleDateString("vi-VN", { month: "short" })
                  .toUpperCase()}
              </span>
              <strong>
                {new Date(`${schedule.date}T00:00:00`)
                  .getDate()
                  .toString()
                  .padStart(2, "0")}
              </strong>
            </div>
            <section>
              <StatusBadge status={schedule.status} />
              <h3>{formatDate(schedule.date)}</h3>
              <p>
                <Icon name="clock" size={17} />
                {schedule.startTime} – {schedule.endTime}
              </p>
            </section>
          </div>
          <div className="detail-section">
            <span className="detail-label">THÔNG TIN PHÂN CÔNG</span>
            <div className="detail-list">
              <div>
                <span className="detail-list-icon">
                  <Icon name="pin" />
                </span>
                <p>
                  <small>Vị trí trực</small>
                  <strong>{schedule.location}</strong>
                </p>
              </div>
              <div>
                <span className="detail-list-icon">
                  <Icon name="users" />
                </span>
                <p>
                  <small>Chiến sĩ thực hiện</small>
                  <strong>{schedule.assignedSoldiers.join(", ")}</strong>
                </p>
              </div>
              <div>
                <span className="detail-list-icon">
                  <Icon name="file" />
                </span>
                <p>
                  <small>Ghi chú nhiệm vụ</small>
                  <strong>{schedule.note || "Không có ghi chú"}</strong>
                </p>
              </div>
            </div>
          </div>
          <div className="ack-box">
            <div
              className={schedule.acknowledged ? "ack-large yes" : "ack-large"}
            >
              <Icon name={schedule.acknowledged ? "check" : "eye"} />
              <div>
                <strong>
                  {schedule.acknowledged
                    ? "Đã xác nhận xem lịch"
                    : "Chưa xác nhận xem lịch"}
                </strong>
                <span>
                  {schedule.acknowledged
                    ? "Chiến sĩ đã tiếp nhận thông tin ca gác."
                    : "Đang chờ chiến sĩ xác nhận."}
                </span>
              </div>
            </div>
            {!isCommander && !schedule.acknowledged && (
              <button
                className="btn btn-primary"
                onClick={() => onAcknowledge(schedule.id)}
              >
                Xác nhận đã xem
              </button>
            )}
          </div>
          {schedule.guardRecord ? (
            <div className="record-result">
              <div className="record-title">
                <span>
                  <Icon name="check" />
                </span>
                <div>
                  <small>KẾT QUẢ CA GÁC</small>
                  <strong>{schedule.guardRecord.condition}</strong>
                </div>
              </div>
              <dl>
                <div>
                  <dt>Nội dung ghi nhận</dt>
                  <dd>{schedule.guardRecord.content}</dd>
                </div>
                <div>
                  <dt>Sự việc phát sinh</dt>
                  <dd>{schedule.guardRecord.incident}</dd>
                </div>
              </dl>
            </div>
          ) : (
            !isCommander &&
            schedule.status === "PUBLISHED" &&
            (recordMode ? (
              <form className="record-form" onSubmit={sendRecord}>
                <span className="detail-label">GHI NHẬN CA GÁC</span>
                <label>
                  <span>Tình trạng</span>
                  <select
                    value={condition}
                    onChange={(e) =>
                      setCondition(e.target.value as GuardRecord["condition"])
                    }
                  >
                    <option>Bình thường</option>
                    <option>Có sự việc</option>
                    <option>Cần báo cáo</option>
                  </select>
                </label>
                <label>
                  <span>
                    Nội dung <b>*</b>
                  </span>
                  <textarea
                    required
                    rows={3}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                  />
                </label>
                <label>
                  <span>Sự việc phát sinh</span>
                  <textarea
                    rows={2}
                    value={incident}
                    onChange={(e) => setIncident(e.target.value)}
                  />
                </label>
                <button className="btn btn-primary" type="submit">
                  <Icon name="check" size={16} /> Gửi ghi nhận
                </button>
              </form>
            ) : (
              <button
                className="record-prompt"
                onClick={() => setRecordMode(true)}
              >
                <span>
                  <Icon name="file" />
                </span>
                <div>
                  <strong>Ghi nhận kết quả ca gác</strong>
                  <small>Hoàn thành báo cáo sau khi kết thúc nhiệm vụ</small>
                </div>
                <Icon name="chevron" />
              </button>
            ))
          )}
        </div>
        {isCommander && (
          <div className="drawer-actions">
            <button className="btn btn-outline" onClick={onEdit}>
              <Icon name="edit" size={16} /> Chỉnh sửa
            </button>
            {schedule.status === "DRAFT" && (
              <button
                className="btn btn-primary"
                onClick={() => onStatus(schedule.id, "PUBLISHED")}
              >
                <Icon name="check" size={16} /> Công bố
              </button>
            )}
            {!["CANCELLED", "COMPLETED"].includes(schedule.status) && (
              <button
                className="btn btn-danger"
                onClick={() => onStatus(schedule.id, "CANCELLED")}
              >
                Hủy lịch
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
