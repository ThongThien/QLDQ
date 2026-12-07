"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type AuthUser } from "../api-client";
import { InlineLoadingIndicator, OperationsShell, formatModuleDate } from "../schedule-modules/shared";

const ANCHOR_MONDAY = "2026-11-16";
const SQUADS = ["A1", "A2", "A3"] as const;
const AREAS = ["Bếp", "Nhà trung đội", "Ban chỉ huy"] as const;

const shiftDate = (date: string, days: number) => {
  const value = new Date(`${date}T12:00:00+07:00`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const weekDistance = (monday: string) => Math.round((Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${ANCHOR_MONDAY}T00:00:00Z`)) / 604_800_000);
const positiveModulo = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;

export default function DutyRosterClient() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [weekStart, setWeekStart] = useState(ANCHOR_MONDAY);
  const [businessTime, setBusinessTime] = useState("");
  const [simulationEnabled, setSimulationEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [, setLoadProgress] = useState(5);
  const [loadMessage, setLoadMessage] = useState("Đang kiểm tra phiên đăng nhập...");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError(""); setLoadProgress(10); setLoadMessage("Đang tải lịch trực tuần...");
    try {
      let completed = 0;
      const tracked = <T,>(promise: Promise<T>) => promise.finally(() => { completed += 1; setLoadProgress(10 + completed * 42); });
      const [me, dashboard] = await Promise.all([tracked(api.auth.me(true)), tracked(api.dashboard())]);
      setUser(me); setWeekStart(dashboard.weekStartDate);
      setBusinessTime(dashboard.businessTime); setSimulationEnabled(dashboard.simulationEnabled);
      setLoadProgress(100); setLoadMessage("Đã tải xong lịch trực.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/");
      else setError(cause instanceof Error ? cause.message : "Không thể tải lịch trực tuần.");
    } finally { setLoading(false); }
  }, [router]);

  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  const offset = weekDistance(weekStart);
  const assignments = SQUADS.map((squad, index) => ({ squad, area: AREAS[positiveModulo(index + offset, AREAS.length)] }));

  async function logout() {
    try { await api.auth.logout(); } finally { router.replace("/"); }
  }

  return <OperationsShell active="duty" title="Lịch trực tuần" subtitle="Phân công ba tiểu đội luân phiên phụ trách các khu vực trong đơn vị." businessTime={businessTime} simulationEnabled={simulationEnabled} onTimeChanged={() => void load()} user={user} onLogout={() => void logout()} showWeekSelector={false}>
    <section className="duty-roster-toolbar">
      <div><span>Tuần đang xem</span><strong>{formatModuleDate(weekStart)} – {formatModuleDate(shiftDate(weekStart, 6))}</strong></div>
      <div><button className="btn btn-outline" onClick={() => setWeekStart((value) => shiftDate(value, -7))}>‹ Tuần trước</button><button className="btn btn-outline" onClick={() => setWeekStart((value) => shiftDate(value, 7))}>Tuần sau ›</button></div>
    </section>
    {loading && <InlineLoadingIndicator message={loadMessage}/>}
    {error && <div className="panel data-state error">{error} <button className="text-button" onClick={() => void load()}>Thử lại</button></div>}
    {!loading && !error && <>
      <section className="duty-roster-grid">
        {assignments.map((item, index) => <article className={user?.squad?.code === item.squad ? "current-squad" : ""} key={item.squad}><span>TIỂU ĐỘI {index + 1}</span><h2>{item.squad}</h2><div><small>Khu vực phụ trách</small><strong>{item.area}</strong></div><p>Thực hiện nhiệm vụ trực và duy trì nền nếp tại khu vực trong toàn tuần.</p>{user?.squad?.code === item.squad && <b className="current-squad-label">Tiểu đội của đồng chí</b>}</article>)}
      </section>
      <section className="duty-roster-note"><strong>Nguyên tắc xoay vòng</strong><p>Mỗi tuần, A1 → A2 → A3 lần lượt chuyển sang khu vực kế tiếp theo thứ tự Bếp → Nhà trung đội → Ban chỉ huy. Sau ba tuần, chu kỳ bắt đầu lại.</p></section>
    </>}
  </OperationsShell>;
}
