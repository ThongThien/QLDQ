"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type AuthUser, type Dashboard, type LeaveRequest, type LeaveRequestStatus } from "../api-client";
import { InlineLoadingIndicator, OperationsShell, SchedulePreview, useInAppConfirm } from "../schedule-modules/shared";
import { useVisibilityPolling } from "../use-visibility-polling";

const STATUS_LABEL: Record<LeaveRequestStatus, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Không duyệt",
};

export function LeaveRequestsClient() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [items, setItems] = useState<LeaveRequest[]>([]);
  const [status, setStatus] = useState<LeaveRequestStatus | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<LeaveRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setLoadProgress] = useState(5);
  const [loadMessage, setLoadMessage] = useState("Đang kiểm tra phiên đăng nhập...");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [showPrint, setShowPrint] = useState(false);
  const openedRequestRef = useRef(false);

  const load = useCallback(async () => {
    const foreground = !user;
    if (foreground) { setLoading(true); setLoadProgress(8); setLoadMessage("Đang xác thực tài khoản..."); }
    try {
      const currentUser = user ?? await api.auth.me();
      if (!user) setUser(currentUser);
      if (foreground) { setLoadProgress(25); setLoadMessage("Đang tải danh sách đơn xin tranh thủ..."); }
      let completed = 0;
      const tracked = <T,>(promise: Promise<T>) => promise.finally(() => {
        completed += 1;
        if (foreground) setLoadProgress(25 + completed * 30);
      });
      const [result, summary] = await Promise.all([
        tracked(api.leaveRequests.list({ status: status || undefined, from: from || undefined, to: to || undefined })),
        tracked(api.dashboard()),
      ]);
      setItems(result.content);
      setDashboard(summary);
      setError("");
      const requestId = Number(new URLSearchParams(window.location.search).get("request"));
      if (requestId && !openedRequestRef.current) {
        openedRequestRef.current = true;
        const detail = result.content.find((item) => item.id === requestId) ?? await api.leaveRequests.get(requestId);
        setSelected(detail);
      }
      if (foreground) { setLoadProgress(100); setLoadMessage("Đã tải xong dữ liệu."); }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) { router.replace("/"); return; }
      setError(cause instanceof Error ? cause.message : "Không thể tải danh sách đơn xin tranh thủ.");
    } finally { if (foreground) setLoading(false); }
  }, [from, router, status, to, user]);

  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  useVisibilityPolling(load);

  async function logout() {
    await api.auth.logout(); router.replace("/");
  }

  function updated(item: LeaveRequest, message: string) {
    setItems((current) => current.map((candidate) => candidate.id === item.id ? item : candidate));
    setSelected(item); setToast(message); window.setTimeout(() => setToast(""), 3500);
  }

  return <OperationsShell active="leave" title={user?.role === "COMMANDER" ? "Quản lý đơn xin về tranh thủ" : "Xin về tranh thủ"}
    subtitle={user?.role === "COMMANDER" ? "Tiếp nhận, xem chi tiết và xử lý đề nghị của chiến sĩ." : "Điền thời gian và lý do để gửi Chỉ huy xem xét."}
    businessTime={dashboard?.businessTime} simulationEnabled={dashboard?.simulationEnabled} user={user} onLogout={() => void logout()} showWeekSelector={false}>
    {loading && <InlineLoadingIndicator message={loadMessage}/>}
    {toast && <div className="module-toast"><span>✓</span>{toast}</div>}
    {error && <div className="leave-alert" role="alert">{error}<button type="button" onClick={() => void load()}>Thử lại</button></div>}
    {user?.role === "SOLDIER" && <SoldierRequestForm onCreated={(item) => { setItems((current) => [item, ...current]); setToast("Đã gửi đơn đến Chỉ huy."); }}/>}
    <section className="leave-card">
      <header className="leave-section-head"><div><span>{user?.role === "COMMANDER" ? "DANH SÁCH ĐỀ NGHỊ" : "ĐƠN ĐÃ GỬI"}</span><h2>{user?.role === "COMMANDER" ? "Theo dõi và xét duyệt" : "Lịch sử xin tranh thủ"}</h2></div>
        {user?.role === "COMMANDER" && <button className="btn btn-outline" type="button" disabled={!items.some((item) => item.status === "APPROVED")} onClick={() => setShowPrint(true)}>▣ Xem trước / Xuất PDF đã duyệt</button>}
      </header>
      <div className="leave-filters">
        <label><span>Trạng thái</span><select value={status} onChange={(event) => setStatus(event.target.value as LeaveRequestStatus | "")}><option value="">Tất cả</option><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Không duyệt</option></select></label>
        <label><span>Từ ngày</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)}/></label>
        <label><span>Đến ngày</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)}/></label>
      </div>
      {!loading && (!items.length ? <div className="leave-state"><strong>Chưa có đơn phù hợp</strong><span>Dữ liệu sẽ hiển thị khi chiến sĩ gửi đề nghị.</span></div> : <LeaveTable items={items} commander={user?.role === "COMMANDER"} onOpen={setSelected}/>)}
    </section>
    {selected && <LeaveDetail item={selected} commander={user?.role === "COMMANDER"} onClose={() => { setSelected(null); window.history.replaceState({}, "", "/leave-requests"); }} onUpdated={updated}/>}
    {showPrint && <SchedulePreview onClose={() => setShowPrint(false)} onDownload={() => window.print()}><LeavePrintTable items={items} from={from} to={to}/></SchedulePreview>}
  </OperationsShell>;
}

function SoldierRequestForm({ onCreated }: { onCreated: (item: LeaveRequest) => void }) {
  const [reason, setReason] = useState("");
  const [departure, setDeparture] = useState("");
  const [returnAt, setReturnAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault(); setError("");
    if (new Date(returnAt).getTime() <= new Date(departure).getTime()) { setError("Thời gian về phải sau thời gian đi."); return; }
    setBusy(true);
    try {
      const item = await api.leaveRequests.create({ reason: reason.trim(), departureAt: toVietnamOffset(departure), returnAt: toVietnamOffset(returnAt) });
      onCreated(item); setReason(""); setDeparture(""); setReturnAt("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể gửi đơn."); }
    finally { setBusy(false); }
  }
  return <section className="leave-card leave-form-card"><header className="leave-section-head"><div><span>ĐỀ NGHỊ MỚI</span><h2>Thông tin xin về tranh thủ</h2></div></header>
    <form onSubmit={submit} className="leave-form">
      <label className="leave-reason"><span>Lý do <b>*</b></span><textarea required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Nêu rõ lý do xin về tranh thủ..."/></label>
      <label><span>Thời gian đi <b>*</b></span><input required type="datetime-local" value={departure} onChange={(event) => setDeparture(event.target.value)}/></label>
      <label><span>Thời gian về <b>*</b></span><input required type="datetime-local" value={returnAt} onChange={(event) => setReturnAt(event.target.value)}/></label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="leave-form-actions"><small>Đơn sau khi gửi sẽ ở trạng thái chờ Chỉ huy xét duyệt.</small><button className="btn btn-primary" disabled={busy} type="submit">{busy ? "Đang gửi..." : "Gửi đề nghị"}</button></div>
    </form>
  </section>;
}

function LeaveTable({ items, commander, onOpen }: { items: LeaveRequest[]; commander: boolean; onOpen: (item: LeaveRequest) => void }) {
  return <div className="leave-table-wrap"><table className="leave-table"><thead><tr><th>STT</th>{commander && <th>Chiến sĩ</th>}<th>Lý do</th><th>Thời gian đi</th><th>Thời gian về</th><th>Trạng thái</th><th/></tr></thead><tbody>{items.map((item, index) => <tr key={item.id}><td>{index + 1}</td>{commander && <td><strong>{item.soldier.fullName}</strong><small>{item.soldier.rankOrPosition}</small></td>}<td className="leave-reason-cell">{item.reason}</td><td>{formatDateTime(item.departureAt)}</td><td>{formatDateTime(item.returnAt)}</td><td><StatusBadge status={item.status}/></td><td><button type="button" className="leave-detail-button" onClick={() => onOpen(item)}>Chi tiết</button></td></tr>)}</tbody></table></div>;
}

function LeaveDetail({ item, commander, onClose, onUpdated }: { item: LeaveRequest; commander: boolean; onClose: () => void; onUpdated: (item: LeaveRequest, message: string) => void }) {
  const [mode, setMode] = useState<"" | "REJECTED">("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { confirm, confirmation } = useInAppConfirm();
  async function decide(status: "APPROVED" | "REJECTED") {
    if (status === "REJECTED" && !reason.trim()) { setError("Vui lòng nhập lý do không duyệt."); return; }
    if (status === "APPROVED" && !(await confirm({ title: "Duyệt đơn tranh thủ", message: `Xác nhận duyệt đơn của đồng chí ${item.soldier.fullName}?`, confirmLabel: "Duyệt đơn" }))) return;
    setBusy(true); setError("");
    try { const result = await api.leaveRequests.decide(item.id, status, reason.trim()); onUpdated(result, status === "APPROVED" ? "Đã duyệt đơn." : "Đã ghi nhận không duyệt đơn."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể xử lý đơn."); }
    finally { setBusy(false); }
  }
  return <div className="modal-layer"><button className="modal-backdrop" disabled={busy} onClick={onClose} aria-label="Đóng"/><section className="leave-detail" role="dialog" aria-modal="true"><header><div><span>ĐƠN XIN VỀ TRANH THỦ</span><h2>{item.soldier.fullName}</h2></div><button type="button" disabled={busy} onClick={onClose}>×</button></header><StatusBadge status={item.status}/><dl><div><dt>Ngày gửi</dt><dd>{formatDateTime(item.createdAt)}</dd></div><div><dt>Thời gian đi</dt><dd>{formatDateTime(item.departureAt)}</dd></div><div><dt>Thời gian về</dt><dd>{formatDateTime(item.returnAt)}</dd></div><div className="wide"><dt>Lý do</dt><dd>{item.reason}</dd></div>{item.reviewedBy && <div><dt>Người xử lý</dt><dd>{item.reviewedBy.fullName}</dd></div>}{item.reviewedAt && <div><dt>Thời gian xử lý</dt><dd>{formatDateTime(item.reviewedAt)}</dd></div>}{item.decisionReason && <div className="wide"><dt>Ý kiến / lý do không duyệt</dt><dd>{item.decisionReason}</dd></div>}</dl>
    {commander && item.status === "PENDING" && <div className="leave-decision">{mode === "REJECTED" && <label><span>Lý do không duyệt <b>*</b></span><textarea autoFocus required value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder="Nhập lý do để chiến sĩ biết..."/></label>}{error && <p className="field-error">{error}</p>}<div><button className="btn btn-secondary" disabled={busy} onClick={onClose}>Đóng</button>{mode !== "REJECTED" ? <button className="btn btn-danger" disabled={busy} onClick={() => setMode("REJECTED")}>Không duyệt</button> : <button className="btn btn-danger" disabled={busy} onClick={() => void decide("REJECTED")}>{busy ? "Đang lưu..." : "Xác nhận không duyệt"}</button>}<button className="btn btn-primary" disabled={busy} onClick={() => void decide("APPROVED")}>{busy ? "Đang xử lý..." : "Duyệt đơn"}</button></div></div>}
    </section>{confirmation}</div>;
}

function LeavePrintTable({ items, from, to }: { items: LeaveRequest[]; from: string; to: string }) {
  items = items.filter((item) => item.status === "APPROVED");
  return <div className="leave-print"><header><div><strong>BAN CHQS PHƯỜNG BẮC CAM RANH</strong><span>TRUNG ĐỘI DÂN QUÂN THƯỜNG TRỰC</span></div><div><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><span>Độc lập - Tự do - Hạnh phúc</span></div></header><h1>DANH SÁCH CHIẾN SĨ XIN VỀ TRANH THỦ</h1>{(from || to) && <p>Thời gian lọc: {from ? formatDate(from) : "..."} đến {to ? formatDate(to) : "..."}</p>}<table><thead><tr><th>STT</th><th>Họ và tên</th><th>Lý do</th><th>Ngày</th><th>Thời gian đi</th><th>Thời gian về</th><th>Kết quả / ý kiến</th></tr></thead><tbody>{items.map((item, index) => <tr key={item.id}><td>{index + 1}</td><td>{item.soldier.fullName}</td><td>{item.reason}</td><td>{formatDateOnly(item.departureAt)}</td><td>{formatPrintTime(item.departureAt)}</td><td>{formatPrintTime(item.returnAt)}</td><td>{STATUS_LABEL[item.status]}{item.decisionReason ? ` – ${item.decisionReason}` : ""}</td></tr>)}</tbody></table><footer><div/><div><span>CHỈ HUY</span><small>(Ký, ghi rõ họ tên)</small></div></footer></div>;
}

function StatusBadge({ status }: { status: LeaveRequestStatus }) { return <span className={`leave-status leave-status-${status.toLowerCase()}`}>{STATUS_LABEL[status]}</span>; }
function toVietnamOffset(value: string) { return `${value.length === 16 ? `${value}:00` : value}+07:00`; }
const formatDateTime = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
const formatDateOnly = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
const formatPrintTime = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const formatDate = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(`${value}T12:00:00+07:00`));
