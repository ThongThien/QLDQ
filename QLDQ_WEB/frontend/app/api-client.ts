const CONFIGURED_API_URL = process.env.NEXT_PUBLIC_API_URL?.trim();
const API_URL = typeof window !== "undefined" && ["localhost", "127.0.0.1", "192.168."].some((host) =>
  host.endsWith(".") ? window.location.hostname.startsWith(host) : window.location.hostname === host)
  ? CONFIGURED_API_URL || `${window.location.protocol}//${window.location.hostname}:8080/api`
  : "/api/backend";
const CACHE_PREFIX = "qldq-cache:v1:";
const AUTH_SESSION_KEY = "qldq-auth-user:v1";
const SESSION_CACHE_TTL = Number.POSITIVE_INFINITY;
export const WRITE_PROGRESS_EVENT = "qldq-write-progress";
export const AUTH_IDENTITY_CHANGED_EVENT = "qldq-auth-identity-changed";
const memoryCache = new Map<string, { savedAt: number; data: unknown }>();
const inFlightRequests = new Map<string, Promise<unknown>>();
let cacheUser = "anonymous";
let cacheGeneration = 0;
let sessionUser: AuthUser | null = null;

function readSessionUser() {
  if (sessionUser) return sessionUser;
  if (typeof window === "undefined") return null;
  try {
    sessionUser = JSON.parse(window.sessionStorage.getItem(AUTH_SESSION_KEY) ?? "null") as AuthUser | null;
    return sessionUser;
  } catch {
    window.sessionStorage.removeItem(AUTH_SESSION_KEY);
    return null;
  }
}

function writeSessionUser(user: AuthUser | null) {
  const previousUsername = sessionUser?.username ?? null;
  sessionUser = user;
  if (typeof window === "undefined") return;
  if (user) window.sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
  else window.sessionStorage.removeItem(AUTH_SESSION_KEY);
  const nextUsername = user?.username ?? null;
  if (previousUsername !== nextUsername) {
    window.dispatchEvent(new CustomEvent(AUTH_IDENTITY_CHANGED_EVENT, { detail: { previousUsername, nextUsername } }));
  }
}

export function currentAuthUsername() {
  return readSessionUser()?.username ?? "anonymous";
}

function cacheKey(path: string) { return `${CACHE_PREFIX}${cacheUser}:${path}`; }
function setCacheUser(username: string) {
  if (cacheUser !== username) {
    memoryCache.clear();
    inFlightRequests.clear();
    cacheGeneration += 1;
  }
  cacheUser = username;
}
function clearCurrentUserCache() {
  const prefix = `${CACHE_PREFIX}${cacheUser}:`;
  memoryCache.clear();
  inFlightRequests.clear();
  cacheGeneration += 1;
  if (typeof window !== "undefined") {
    Object.keys(window.localStorage).filter((key) => key.startsWith(prefix)).forEach((key) => window.localStorage.removeItem(key));
  }
}

function invalidateCacheForMutation(path: string) {
  const related = path.startsWith("/guard-shifts")
    ? ["/guard-shifts", "/dashboard", "/notifications", "/activity-logs"]
    : path.startsWith("/work-schedules")
      ? ["/work-schedules", "/dashboard", "/notifications", "/activity-logs", "/work-items"]
      : path.startsWith("/area-monitoring")
        ? ["/area-monitoring", "/dashboard", "/notifications", "/activity-logs", "/work-items"]
        : path.startsWith("/soldiers")
          ? ["/soldiers", "/dashboard", "/guard-shifts"]
          : path.startsWith("/leave-requests")
            ? ["/leave-requests", "/dashboard", "/notifications", "/activity-logs"]
            : [path.split("?")[0]];
  const userPrefix = `${CACHE_PREFIX}${cacheUser}:`;
  const matches = (key: string) => related.some((prefix) => key.slice(userPrefix.length).startsWith(prefix));
  [...memoryCache.keys()].filter(matches).forEach((key) => memoryCache.delete(key));
  [...inFlightRequests.keys()].filter(matches).forEach((key) => inFlightRequests.delete(key));
  cacheGeneration += 1;
  if (typeof window !== "undefined") {
    Object.keys(window.localStorage).filter((key) => key.startsWith(userPrefix) && matches(key)).forEach((key) => window.localStorage.removeItem(key));
  }
}
function readCache<T>(path: string) {
  const key = cacheKey(path);
  const memory = memoryCache.get(key) as { savedAt: number; data: T } | undefined;
  if (memory) return memory;
  if (typeof window === "undefined") return undefined;
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) ?? "null") as { savedAt: number; data: T } | null;
    if (stored) memoryCache.set(key, stored);
    return stored ?? undefined;
  } catch { window.localStorage.removeItem(key); return undefined; }
}
function writeCache<T>(path: string, data: T, persist = true, key = cacheKey(path)) {
  const entry = { savedAt: Date.now(), data };
  memoryCache.set(key, entry);
  if (persist && typeof window !== "undefined") {
    try { window.localStorage.setItem(key, JSON.stringify(entry)); } catch { /* cache is optional */ }
  }
}

export type UserRole = "COMMANDER" | "SOLDIER";
export type AuthUser = { id: number; username: string; fullName: string; rankOrPosition: string | null; role: UserRole; squad: Squad | null };
export type SoldierBrief = { id: number; username: string; fullName: string; rankOrPosition: string | null; active: boolean };
export type Assignment = { id: number; soldier: SoldierBrief; acknowledgedAt: string | null; status: "ASSIGNED" | "COMPLETED"; resultCondition: "NORMAL" | "INCIDENT" | "REQUIRES_REPORT" | null; resultContent: string | null; incidentNote: string | null; completedAt: string | null };
export type GuardShift = { id: number; startAt: string; endAt: string; date: string; startTime: string; endTime: string; location: string; note: string | null; managementStatus: "DRAFT" | "PUBLISHED" | "CANCELLED"; occurrenceStatus: "UPCOMING" | "ONGOING" | "COMPLETED"; status: "DRAFT" | "PUBLISHED" | "COMPLETED" | "CANCELLED"; createdBy: SoldierBrief; assignedSoldiers: SoldierBrief[]; assignments: Assignment[]; acknowledged: boolean; hasIncident: boolean; createdAt: string; updatedAt: string };
export type GuardShiftInput = { startAt: string; endAt: string; location: string; note: string; status: "DRAFT" | "PUBLISHED"; soldierIds: number[] };
export type GuardWeekResponse = { weekStartDate: string; weekEndDate: string; createdShiftCount: number; assignmentCount: number };
export type GuardWeekJob = { jobId: string; weekStartDate: string; status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED"; progress: number; message: string; result: GuardWeekResponse | null; error: string | null };
export type GuardTeamInput = { soldierIds: number[] };
export type GuardWeekSignOff = { weekStartDate: string; weekEndDate: string; signed: boolean; signedBy: SoldierBrief | null; signedAt: string | null; dataHash: string | null; note: string | null };
export type Dashboard = { role: UserRole; businessTime: string; simulationEnabled: boolean; date: string; weekStartDate: string; weekEndDate: string; totalSoldiers: number; totalActiveSoldiers: number; shiftsToday: number; shiftsThisWeek: number; completedShifts: number; ongoingShifts: number; upcomingShifts: number; cancelledShifts: number; unacknowledgedAssignments: number; incidentOrReviewAssignments: number; weeklyWorkItems: number; completedWorkItems: number; workCompletionPercent: number; unreadNotifications: number };
export type Squad = { id: number; code: string; name: string; displayOrder: number };
export type DutyTag = { id: number; name: string; guardEligible: boolean };
export type RosterMetadata = { squads: Squad[]; dutyTags: DutyTag[] };
export type Soldier = { id: number; username: string; fullName: string; role: "SOLDIER"; rankOrPosition: string | null; active: boolean; squad: Squad | null; dutyTags: DutyTag[]; guardEligible: boolean; assignedShiftCount: number; completedShiftCount: number; createdAt: string; updatedAt: string };
export type SoldierCreateInput = { username: string; password: string; fullName: string; rankOrPosition: string; active: boolean; squadId: number | null; dutyTagIds: number[] };
export type SoldierUpdateInput = { password?: string; fullName: string; rankOrPosition: string; active: boolean; squadId: number | null; dutyTagIds: number[] };
export type Page<T> = { content: T[]; page: number; size: number; totalElements: number; totalPages: number; first: boolean; last: boolean };
export type ScheduleStatus = "DRAFT" | "PUBLISHED";
export type WorkPeriod = "MORNING" | "AFTERNOON" | "EVENING" | "ALL_DAY" | "CUSTOM";
export type WorkItem = { id: number; scheduleId: number; workDate: string; period: WorkPeriod; startTime: string | null; endTime: string | null; allDay: boolean; content: string; leader: string | null; participantsDescription: string | null; location: string | null; preparation: string | null; dutyLeader: string | null; note: string | null; sortOrder: number; occurrenceStatus: "UPCOMING" | "ONGOING" | "COMPLETED"; assignedSoldiers: SoldierBrief[]; createdAt: string; updatedAt: string };
export type WorkSchedule = { id: number; scheduleType: "WEEKLY_WORK" | "AREA_MONITORING"; title: string; weekStartDate: string; weekEndDate: string; weekLabel: string; scopeArea: string | null; generalNote: string | null; status: ScheduleStatus; createdBy: SoldierBrief; items: WorkItem[]; createdAt: string; updatedAt: string };
export type ScheduleInput = { title: string; weekStartDate: string; scopeArea: string | null; generalNote: string; status: ScheduleStatus };
export type WorkItemInput = { workDate: string; period: WorkPeriod; startTime: string | null; endTime: string | null; allDay: boolean; content: string; leader: string | null; participantsDescription: string | null; location: string | null; preparation: string | null; dutyLeader: string | null; note: string | null; sortOrder: number; soldierIds: number[] };
export type NotificationReferenceType = "GUARD_SHIFT" | "WORK_ITEM" | "AREA_MONITORING_ITEM" | "WORK_SCHEDULE" | "LEAVE_REQUEST";
export type NotificationItem = { id: number; title: string; content: string; type: string; referenceType: NotificationReferenceType; referenceId: number; createdAt: string; readAt: string | null };
export type PushStatus = { supported: boolean; publicKey: string; activeDeviceCount: number };
export type PushSubscriptionResult = { subscribed: boolean; activeDeviceCount: number };
export type ConflictWarning = { soldierId: number; soldierName: string; conflictType: "GUARD_SHIFT" | "WORK_ITEM"; referenceId: number; startAt: string; endAt: string; message: string };
export type AssignmentValidationResponse = { warnings: ConflictWarning[]; hasWarnings: boolean };
export type ActivityAction = "GUARD_CREATED" | "GUARD_SCHEDULE_CHANGED" | "GUARD_ASSIGNMENTS_CHANGED" | "GUARD_CANCELLED" | "GUARD_WEEK_SIGNED" | "WORK_SCHEDULE_CREATED" | "WORK_SCHEDULE_UPDATED" | "WORK_SCHEDULE_PUBLISHED" | "WORK_ITEM_CREATED" | "WORK_ITEM_UPDATED" | "WORK_ITEM_REMOVED" | "GUARD_ACKNOWLEDGED" | "GUARD_RESULT_SUBMITTED" | "GUARD_INCIDENT_REPORTED" | "LEAVE_REQUEST_SUBMITTED" | "LEAVE_REQUEST_APPROVED" | "LEAVE_REQUEST_REJECTED";
export type ActivityLog = { id: number; actor: { id: number; username: string; fullName: string; role: UserRole }; action: ActivityAction; targetType: "GUARD_SHIFT" | "GUARD_WEEK" | "WORK_SCHEDULE" | "WORK_ITEM" | "LEAVE_REQUEST"; targetId: number; description: string; createdAt: string };
export type TimeSimulationStatus = { enabled: boolean; currentTime: string; zoneId: string };
export type LeaveRequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type LeaveRequest = { id: number; soldier: SoldierBrief; reason: string; departureAt: string; returnAt: string; status: LeaveRequestStatus; decisionReason: string | null; reviewedBy: SoldierBrief | null; reviewedAt: string | null; createdAt: string; updatedAt: string };
export type LeaveRequestInput = { reason: string; departureAt: string; returnAt: string };

type CsrfToken = { headerName: string; parameterName: string; token: string };
let csrfToken: CsrfToken | null = null;

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly fieldErrors: Record<string, string> = {}) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}, invalidateCache = true): Promise<T> {
  const requestedBy = cacheUser;
  const method = (init.method ?? "GET").toUpperCase();
  const changing = !["GET", "HEAD", "OPTIONS"].includes(method);
  if (changing && !csrfToken) csrfToken = await request<CsrfToken>("/auth/csrf");
  const showWriteProgress = changing
    && !path.startsWith("/auth/")
    && !path.startsWith("/assignment-validation/")
    && !path.startsWith("/dev/")
    && !path.startsWith("/guard-shifts/generate-week");
  if (showWriteProgress && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(WRITE_PROGRESS_EVENT, { detail: 1 }));
  }
  const response = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(changing && csrfToken ? { [csrfToken.headerName]: csrfToken.token } : {}),
        ...init.headers,
      },
    }).finally(() => {
      if (showWriteProgress && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(WRITE_PROGRESS_EVENT, { detail: -1 }));
      }
    });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string; fieldErrors?: Record<string, string> } | null;
    if (response.status === 401) {
      csrfToken = null;
      if (cacheUser === requestedBy) {
        clearCurrentUserCache();
        writeSessionUser(null);
        setCacheUser("anonymous");
      }
    }
    throw new ApiError(response.status, body?.message ?? `Yêu cầu thất bại (${response.status})`, body?.fieldErrors);
  }
  if (response.status === 204) {
    if (changing && invalidateCache) invalidateCacheForMutation(path);
    return undefined as T;
  }
  const body = await response.json() as T;
  if (changing && invalidateCache) invalidateCacheForMutation(path);
  return body;
}

async function cachedRequest<T>(path: string, staleTimeMs: number, persist = true, force = false): Promise<T> {
  const key = cacheKey(path);
  if (force) {
    memoryCache.delete(key);
    inFlightRequests.delete(key);
    cacheGeneration += 1;
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
  }
  const cached = force ? undefined : readCache<T>(path);
  if (cached && Date.now() - cached.savedAt < staleTimeMs) return cached.data;
  const pending = inFlightRequests.get(key) as Promise<T> | undefined;
  if (pending) return pending;
  const generation = cacheGeneration;
  const fetchPromise = request<T>(path)
    .then((data) => {
      if (generation === cacheGeneration) writeCache(path, data, persist, key);
      return data;
    });
  inFlightRequests.set(key, fetchPromise);
  void fetchPromise.finally(() => {
    if (inFlightRequests.get(key) === fetchPromise) inFlightRequests.delete(key);
  }).catch(() => undefined);
  try {
    return await fetchPromise;
  } catch (cause) {
    if (cached && !(cause instanceof ApiError && (cause.status === 401 || cause.status === 403))) return cached.data;
    throw cause;
  }
}

const query = (values: Record<string, string | number | boolean | null | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => { if (value !== null && value !== undefined && value !== "") params.set(key, String(value)); });
  const result = params.toString();
  return result ? `?${result}` : "";
};

export const api = {
  auth: {
    login: async (username: string, password: string) => { const user = await request<AuthUser>("/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }); setCacheUser(user.username); writeSessionUser(user); return user; },
    me: async (force = false) => {
      const known = force ? null : readSessionUser();
      if (known) { setCacheUser(known.username); return known; }
      const user = await request<AuthUser>("/auth/me");
      const previous = readSessionUser();
      if (previous && previous.username !== user.username) {
        setCacheUser(previous.username);
        clearCurrentUserCache();
      }
      setCacheUser(user.username); writeSessionUser(user); return user;
    },
    logout: async () => {
      try { await request<void>("/auth/logout", { method: "POST" }); }
      finally { clearCurrentUserCache(); writeSessionUser(null); setCacheUser("anonymous"); csrfToken = null; }
    },
    changePassword: (currentPassword: string, newPassword: string) =>
      request<void>("/auth/password", { method: "PATCH", body: JSON.stringify({ currentPassword, newPassword }) }, false),
  },
  dashboard: (force = false) => cachedRequest<Dashboard>("/dashboard", SESSION_CACHE_TTL, true, force),
  timeSimulation: {
    status: () => request<TimeSimulationStatus>("/dev/time"),
    set: (simulatedAt: string) => request<TimeSimulationStatus>("/dev/time", { method: "PUT", body: JSON.stringify({ simulatedAt }) }),
    advance: (hours = 0, days = 0) => request<TimeSimulationStatus>("/dev/time/advance", { method: "POST", body: JSON.stringify({ hours, days }) }),
    reset: () => request<TimeSimulationStatus>("/dev/time", { method: "DELETE" }),
  },
  activityLogs: (filters: { from?: string; to?: string; action?: ActivityAction; targetType?: string; targetId?: number; page?: number; size?: number } = {}) => {
    const path = `/activity-logs${query({ page: 0, size: 10, ...filters })}`;
    return cachedRequest<Page<ActivityLog>>(path, SESSION_CACHE_TTL);
  },
  workItems: { get: (id: number) => cachedRequest<WorkItem>(`/work-items/${id}`, SESSION_CACHE_TTL) },
  notifications: {
    list: (page = 0, size = 20) => request<Page<NotificationItem>>(`/notifications${query({ page, size })}`),
    unreadCount: () => request<{ unreadCount: number }>("/notifications/unread-count"),
    markRead: (id: number) => request<NotificationItem>(`/notifications/${id}/read`, { method: "PATCH" }, false),
    markAllRead: () => request<void>("/notifications/read-all", { method: "PATCH" }, false),
  },
  push: {
    status: () => request<PushStatus>("/push/status"),
    subscribe: (body: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
      request<PushSubscriptionResult>("/push/subscribe", { method: "POST", body: JSON.stringify(body) }, false),
    unsubscribe: (endpoint: string) =>
      request<PushSubscriptionResult>("/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) }, false),
    test: () => request<void>("/push/test", { method: "POST" }, false),
  },
  leaveRequests: {
    list: (filters: { status?: LeaveRequestStatus; from?: string; to?: string; page?: number; size?: number } = {}) => {
      const path = `/leave-requests${query({ page: 0, size: 100, ...filters })}`;
      return cachedRequest<Page<LeaveRequest>>(path, SESSION_CACHE_TTL);
    },
    get: (id: number) => cachedRequest<LeaveRequest>(`/leave-requests/${id}`, SESSION_CACHE_TTL),
    create: (body: LeaveRequestInput) => request<LeaveRequest>("/leave-requests", { method: "POST", body: JSON.stringify(body) }),
    decide: (id: number, status: "APPROVED" | "REJECTED", reason: string) =>
      request<LeaveRequest>(`/leave-requests/${id}/decision`, { method: "PATCH", body: JSON.stringify({ status, reason }) }),
  },
  assignmentValidation: {
    guard: (body: { startAt: string; endAt: string; soldierIds: number[]; excludeGuardShiftId?: number }) =>
      request<AssignmentValidationResponse>("/assignment-validation/guard-shift", { method: "POST", body: JSON.stringify(body) }),
    work: (body: { workDate: string; startTime: string | null; endTime: string | null; allDay: boolean; soldierIds: number[]; excludeWorkItemId?: number }) =>
      request<AssignmentValidationResponse>("/assignment-validation/work-item", { method: "POST", body: JSON.stringify(body) }),
  },
  soldiers: (search = "", active?: boolean) => {
    const path = `/soldiers${query({ search, active, size: 100 })}`;
    return cachedRequest<Page<Soldier>>(path, SESSION_CACHE_TTL);
  },
  rosterMetadata: () => cachedRequest<RosterMetadata>("/soldiers/metadata", SESSION_CACHE_TTL),
  createSoldier: (body: SoldierCreateInput) => request<Soldier>("/soldiers", { method: "POST", body: JSON.stringify(body) }),
  updateSoldier: (id: number, body: SoldierUpdateInput) => request<Soldier>(`/soldiers/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  createDutyTag: (body: { name: string; guardEligible: boolean }) => request<DutyTag>("/soldiers/duty-tags", { method: "POST", body: JSON.stringify(body) }),
  updateDutyTag: (id: number, body: { name: string; guardEligible: boolean }) => request<DutyTag>(`/soldiers/duty-tags/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  guards: {
    list: (from: string, to: string, soldierId?: number, force = false) => { const path = `/guard-shifts${query({ from, to, soldierId, size: 100 })}`; return cachedRequest<Page<GuardShift>>(path, SESSION_CACHE_TTL, true, force); },
    get: (id: number) => cachedRequest<GuardShift>(`/guard-shifts/${id}`, SESSION_CACHE_TTL),
    create: (body: GuardShiftInput) => request<GuardShift>("/guard-shifts", { method: "POST", body: JSON.stringify(body) }),
    generateWeek: (weekStartDate: string, teams: GuardTeamInput[], dailyDutyOfficerIds: number[] = []) => request<GuardWeekResponse>("/guard-shifts/generate-week", { method: "POST", body: JSON.stringify({ weekStartDate, teams, dailyDutyOfficerIds }) }),
    startGenerateWeek: (weekStartDate: string, teams: GuardTeamInput[], dailyDutyOfficerIds: number[] = []) => request<GuardWeekJob>("/guard-shifts/generate-week-jobs", { method: "POST", body: JSON.stringify({ weekStartDate, teams, dailyDutyOfficerIds }) }),
    generateWeekProgress: (jobId: string) => request<GuardWeekJob>(`/guard-shifts/generate-week-jobs/${jobId}`),
    signOff: (weekStartDate: string, force = false) => cachedRequest<GuardWeekSignOff>(`/guard-shifts/weeks/${weekStartDate}/sign-off`, SESSION_CACHE_TTL, true, force),
    signWeek: (weekStartDate: string, body: { password: string; note: string }) => request<GuardWeekSignOff>(`/guard-shifts/weeks/${weekStartDate}/sign-off`, { method: "POST", body: JSON.stringify(body) }),
    update: (id: number, body: GuardShiftInput) => request<GuardShift>(`/guard-shifts/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    status: (id: number, status: "PUBLISHED" | "CANCELLED") => request<GuardShift>(`/guard-shifts/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    remove: (id: number) => request<void>(`/guard-shifts/${id}`, { method: "DELETE" }),
    acknowledge: (id: number) => request<GuardShift>(`/guard-shifts/${id}/acknowledgement`, { method: "POST" }),
    result: (id: number, body: { resultCondition: "NORMAL" | "INCIDENT" | "REQUIRES_REPORT"; resultContent: string; incidentNote: string | null }) => request<GuardShift>(`/guard-shifts/${id}/result`, { method: "POST", body: JSON.stringify(body) }),
  },
  schedules: (kind: "work-schedules" | "area-monitoring") => ({
    list: (mine = false) => { const path = `/${kind}${query({ size: 100, mine })}`; return cachedRequest<Page<WorkSchedule>>(path, SESSION_CACHE_TTL); },
    get: (id: number) => cachedRequest<WorkSchedule>(`/${kind}/${id}`, SESSION_CACHE_TTL),
    create: (body: ScheduleInput) => request<WorkSchedule>(`/${kind}`, { method: "POST", body: JSON.stringify(body) }),
    update: (id: number, body: ScheduleInput) => request<WorkSchedule>(`/${kind}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    publish: (id: number) => request<WorkSchedule>(`/${kind}/${id}/publish`, { method: "POST" }),
    remove: (id: number) => request<void>(`/${kind}/${id}`, { method: "DELETE" }),
    addItem: (id: number, body: WorkItemInput) => request<WorkItem>(`/${kind}/${id}/items`, { method: "POST", body: JSON.stringify(body) }),
    updateItem: (id: number, itemId: number, body: WorkItemInput) => request<WorkItem>(`/${kind}/${id}/items/${itemId}`, { method: "PUT", body: JSON.stringify(body) }),
    removeItem: (id: number, itemId: number) => request<void>(`/${kind}/${id}/items/${itemId}`, { method: "DELETE" }),
  }),
};

export function vietnamToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function weekRange(date = vietnamToday()) {
  const value = new Date(`${date}T12:00:00+07:00`);
  const day = value.getUTCDay();
  value.setUTCDate(value.getUTCDate() - (day === 0 ? 6 : day - 1));
  const format = (item: Date) => item.toISOString().slice(0, 10);
  const from = format(value);
  value.setUTCDate(value.getUTCDate() + 6);
  return { from, to: format(value) };
}
