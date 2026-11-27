import type { GuardWeekSignOff, WorkItem, WorkSchedule } from "../api-client";
import type { WeeklyRosterDay } from "../ui-data";
import { WEEKLY_SHIFT_TIMES } from "../ui-data";

const VIETNAM_ZONE = "Asia/Ho_Chi_Minh";

function dateValue(value: string) {
  return new Date(`${value}T12:00:00+07:00`);
}

function numericDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: VIETNAM_ZONE }).format(dateValue(value));
}

function shortNumericDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: VIETNAM_ZONE }).format(dateValue(value));
}

function weekday(value: string) {
  return ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"][dateValue(value).getUTCDay()];
}

function areaWeekday(value: string) {
  return ["CN", "Hai", "Ba", "Tư", "Năm", "Sáu", "Bảy"][dateValue(value).getUTCDay()];
}

function documentDate(value: string) {
  const date = dateValue(value);
  return `Bắc Cam Ranh, ngày ${String(date.getUTCDate()).padStart(2, "0")} tháng ${String(date.getUTCMonth() + 1).padStart(2, "0")} năm ${date.getUTCFullYear()}`;
}

function addDays(value: string, days: number) {
  const date = dateValue(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function timeRange(item: WorkItem) {
  if (item.allDay || item.period === "ALL_DAY") return "Cả ngày";
  return `${reportClock(item.startTime)}-${reportClock(item.endTime)}`;
}

function reportClock(value?: string | null) {
  return value?.slice(0, 5).replace(":", "h") ?? "--h--";
}

function workTimeLabel(item: WorkItem) {
  return item.allDay || item.period === "ALL_DAY" ? "- Cả ngày:" : `- ${reportClock(item.startTime)}:`;
}

function guardTimeLabel(value: string) {
  return value.replaceAll(":", "h").replace("–", "-");
}

function assignedNames(item?: WorkItem) {
  if (!item) return [];
  if (item.assignedSoldiers.length) return item.assignedSoldiers.map((soldier) => soldier.fullName);
  return (item.participantsDescription ?? "").split(",").map((name) => name.trim()).filter(Boolean);
}

const GUARD_NAME_ALIASES: Record<string, string> = {
  "Lê Hữu Đạt": "Đạt", "Dương Đại Phát": "Phát", "Nguyễn Quốc Anh": "Q.Anh", "Bùi Khánh Dũng": "Dũng",
  "Trần Đình Hoàng Nhật": "Nhật", "Nguyễn Hải Đăng": "Đăng", "Dương Thế Hoàng": "Hoàng", "Võ Thành Tâm": "T.Tâm",
  "Nguyễn Gia Hưng": "Hưng", "Thái Tấn Toàn": "Toàn", "Võ Ngọc Sơn": "Sơn", "Nguyễn Đức Huy": "Huy",
  "Phạm Hoàng Châu": "Châu", "Phan Văn Phước": "Phước", "Nguyễn Thông Thiên": "Thiên", "Nguyễn Ngọc Duy": "Duy(a2)",
  "Thái Minh Trọng": "Trọng", "Trần Ngọc Sang": "Sang", "Trịnh Ngọc Duy": "Duy(a1)",
};

const GUARD_GROUPS = [
  ["Nguyễn Hải Đăng", "Dương Thế Hoàng"], ["Võ Thành Tâm", "Nguyễn Gia Hưng"], ["Thái Tấn Toàn", "Võ Ngọc Sơn"],
  ["Nguyễn Đức Huy", "Phạm Hoàng Châu"], ["Phan Văn Phước", "Nguyễn Thông Thiên"], ["Nguyễn Ngọc Duy", "Thái Minh Trọng"],
  ["Trần Ngọc Sang", "Trịnh Ngọc Duy"], ["Lê Hữu Đạt", "Dương Đại Phát"], ["Nguyễn Quốc Anh", "Bùi Khánh Dũng"],
  ["Trần Đình Hoàng Nhật", "Nguyễn Hải Đăng"],
];

function guardAssignmentLabel(names: string[]) {
  if (!names.length) return "—";
  const groupIndex = GUARD_GROUPS.findIndex((group) => group.length === names.length && group.every((name) => names.includes(name)));
  const label = names.map((name) => GUARD_NAME_ALIASES[name] || name).join(", ");
  return groupIndex >= 0 ? `${groupIndex + 1}. ${label}` : label;
}

function AdministrativeHeader({ documentDateValue }: { documentDateValue: string }) {
  return <header className="report-letterhead">
    <div className="report-unit"><strong>BAN CHQS PHƯỜNG BẮC CAM RANH</strong><span>TRUNG ĐỘI DÂN QUÂN THƯỜNG TRỰC</span><i/></div>
    <div className="report-country"><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><span>Độc lập – Tự do – Hạnh phúc</span><i/><em>{documentDate(documentDateValue)}</em></div>
  </header>;
}

function Signature({ title, subtitle, name }: { title: string; subtitle?: string; name?: string | null }) {
  return <div className="report-signature"><strong>{title}</strong>{subtitle && <b>{subtitle}</b>}{name && <span>(Đã ký)</span>}<em>{name || ""}</em></div>;
}

export function WeeklyWorkReport({ schedule }: { schedule: WorkSchedule }) {
  const groups = Array.from(new Set(schedule.items.map((item) => item.workDate))).sort().map((date) => ({
    date,
    items: [...schedule.items.filter((item) => item.workDate === date)].sort((a, b) => a.sortOrder - b.sortOrder || (a.startTime ?? "").localeCompare(b.startTime ?? "")),
  }));
  return <section className="administrative-report work-report report-landscape">
    <AdministrativeHeader documentDateValue={schedule.createdAt?.slice(0, 10) || schedule.weekStartDate}/>
    <h1>{schedule.title.toUpperCase()}</h1>
    <p className="report-range">(Từ ngày {numericDate(schedule.weekStartDate)} – {numericDate(schedule.weekEndDate)})</p>
    <table className="work-report-table">
      <colgroup><col className="work-col-date"/><col className="work-col-content"/><col className="work-col-leader"/><col className="work-col-participants"/><col className="work-col-location"/><col className="work-col-preparation"/><col className="work-col-duty"/><col className="work-col-note"/></colgroup>
      <thead><tr><th>Thứ,<br/>ngày, tháng</th><th>Nội dung công việc</th><th>Chủ trì</th><th>Thành phần tham gia</th><th>Địa điểm</th><th>Công tác chuẩn bị</th><th>Trực CH,<br/>LĐ</th><th>Ghi chú</th></tr></thead>
      {groups.map((group) => {
        const dutyLeaders = [...new Set(group.items.map((item) => item.dutyLeader).filter(Boolean))];
        const commonDutyLeader = dutyLeaders.length === 1 ? dutyLeaders[0] : null;
        return <tbody key={group.date}>{group.items.map((item, index) => <tr key={item.id}>
          {index === 0 && <td rowSpan={group.items.length} className="report-date-cell"><strong>{weekday(group.date)}</strong><span>{shortNumericDate(group.date)}</span></td>}
          <td className="report-content-cell"><small>{workTimeLabel(item)}</small><strong>{item.content}</strong></td>
          <td>{item.leader || "—"}</td>
          <td>{item.participantsDescription || assignedNames(item).join(", ") || "—"}</td>
          <td>{item.location || "—"}</td>
          <td>{item.preparation || "—"}</td>
          {commonDutyLeader ? index === 0 && <td rowSpan={group.items.length}>{commonDutyLeader}</td> : <td>{item.dutyLeader || "—"}</td>}
          <td>{item.note || ""}</td>
        </tr>)}</tbody>;
      })}
    </table>
    {!groups.length && <p className="report-empty">Tuần được chọn chưa có nội dung công tác.</p>}
    <p className="report-note"><strong>Ghi chú:</strong> {schedule.generalNote || "Lịch công tác có thể thay đổi khi có nhiệm vụ đột xuất của Ban CHQS phường."}</p>
    <footer className="report-signatures report-signatures-right"><Signature title="TRUNG ĐỘI TRƯỞNG" subtitle="TRUNG ĐỘI DQTT" name={schedule.createdBy.fullName}/></footer>
  </section>;
}

export function GuardRosterReport({ roster, signOff }: { roster: WeeklyRosterDay[]; signOff: GuardWeekSignOff | null }) {
  const firstDate = roster[0]?.date ?? "";
  const lastDate = roster[6]?.date ?? firstDate;
  const signedDate = signOff?.signedAt?.slice(0, 10) || addDays(firstDate, -3);
  return <section className="administrative-report guard-report report-landscape">
    <AdministrativeHeader documentDateValue={signedDate}/>
    <h1>LỊCH GÁC CỔNG TỪ NGÀY {firstDate ? shortNumericDate(firstDate) : "—"} ĐẾN NGÀY {lastDate ? shortNumericDate(lastDate) : "—"}</h1>
    <table className="guard-report-table">
      <colgroup><col className="guard-col-time"/>{roster.map((day) => <col key={day.date}/>)}</colgroup>
      <thead><tr><th>THỨ<br/>GIỜ</th>{roster.map((day) => <th key={day.date}><strong>{weekday(day.date)}</strong><span>({shortNumericDate(day.date)})</span><small>{day.dutyOfficer ? `TBb: ${day.dutyOfficer}` : "TBb: —"}</small></th>)}</tr></thead>
      <tbody>{WEEKLY_SHIFT_TIMES.map((time, shiftIndex) => <tr key={time}><th>{guardTimeLabel(time)}</th>{roster.map((day) => {
        const names = day.assignments[shiftIndex]?.split(", ").filter(Boolean) ?? [];
        return <td key={`${day.date}-${time}`}><strong>{guardAssignmentLabel(names)}</strong></td>;
      })}</tr>)}</tbody>
    </table>
    <footer className="report-signatures report-signatures-right"><Signature title="TRUNG ĐỘI TRƯỞNG" subtitle="TRUNG ĐỘI DQTT" name={signOff?.signedBy?.fullName || "Huỳnh Hiếu Hân"}/></footer>
  </section>;
}

export function AreaMonitoringReport({ schedule }: { schedule: WorkSchedule }) {
  const dates = Array.from({ length: 7 }, (_, index) => addDays(schedule.weekStartDate, index));
  return <section className="administrative-report area-report report-portrait">
    <AdministrativeHeader documentDateValue={schedule.createdAt?.slice(0, 10) || schedule.weekStartDate}/>
    <h1>LỊCH THEO DÕI TÌNH HÌNH TRÊN ĐỊA BÀN</h1>
    <h2>{(schedule.scopeArea || "PHƯỜNG BẮC CAM RANH").toUpperCase()} CỦA bDQTT</h2>
    <p className="report-range">(Từ ngày {shortNumericDate(schedule.weekStartDate)} đến ngày {shortNumericDate(schedule.weekEndDate)})</p>
    <table className="area-report-table">
      <colgroup><col className="area-col-weekday"/><col className="area-col-date"/><col/><col/><col className="area-col-time"/><col className="area-col-time"/></colgroup>
      <thead><tr><th colSpan={2}>Thời gian</th><th rowSpan={2}>Buổi sáng</th><th rowSpan={2}>Buổi chiều</th><th colSpan={2}>Thời gian</th></tr><tr><th>Thứ</th><th>Ngày/tháng</th><th>Sáng</th><th>Chiều</th></tr></thead>
      {dates.map((date) => {
        const morning = schedule.items.find((item) => item.workDate === date && item.period === "MORNING");
        const afternoon = schedule.items.find((item) => item.workDate === date && item.period === "AFTERNOON");
        const morningNames = assignedNames(morning);
        const afternoonNames = assignedNames(afternoon);
        return <tbody key={date}>{[0, 1].map((personIndex) => <tr key={`${date}-${personIndex}`}>
          {personIndex === 0 && <><td rowSpan={2}><strong>{areaWeekday(date)}</strong></td><td rowSpan={2}>{numericDate(date)}</td></>}
          <td>{personIndex === 0 ? morningNames[0] || "—" : morningNames.slice(1).join(", ") || "—"}</td>
          <td>{personIndex === 0 ? afternoonNames[0] || "—" : afternoonNames.slice(1).join(", ") || "—"}</td>
          {personIndex === 0 && <><td rowSpan={2}>{morning ? timeRange(morning) : "—"}</td><td rowSpan={2}>{afternoon ? timeRange(afternoon) : "—"}</td></>}
        </tr>)}</tbody>;
      })}
    </table>
    <p className="report-note"><strong>Chú ý:</strong> {schedule.generalNote || "Chấp hành nghiêm quy định giao thông; nắm chắc tình hình, báo cáo ngay cấp trên khi có tình huống và ghi sổ sau khi hoàn thành nhiệm vụ."}</p>
    <footer className="report-signatures"><Signature title="TRUNG ĐỘI TRƯỞNG" subtitle="TRUNG ĐỘI DQTT" name={schedule.createdBy.fullName}/><Signature title="KT. CHỈ HUY TRƯỞNG" subtitle="PHÓ CHỈ HUY TRƯỞNG" name="Đại úy Đinh Tấn Hùng"/></footer>
  </section>;
}

export function reportFilename(prefix: string, from: string, to: string) {
  return `${prefix}_${from.replaceAll("-", "")}-${to.replaceAll("-", "")}.pdf`;
}
