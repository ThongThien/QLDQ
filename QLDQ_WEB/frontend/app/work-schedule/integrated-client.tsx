"use client";

import { useCallback, useEffect, useState } from "react";
import {
  api,
  ApiError,
  type AuthUser,
  type WorkItem,
  type WorkItemInput,
  type WorkSchedule,
} from "../api-client";
import {
  CreateScheduleConfirmModal,
  InlineLoadingIndicator,
  ModuleToast,
  OperationsShell,
  PdfPreviewButton,
  PublishConfirmModal,
  SchedulePreview,
  ScheduleStatusBadge,
  WeekStartModal,
  formatModuleDate,
  isMondayDate,
  printPdfFile,
  useInAppConfirm,
} from "../schedule-modules/shared";
import {
  WeeklyWorkReport,
  reportFilename,
} from "../schedule-modules/print-templates";
import { confirmWorkAssignmentConflicts } from "../assignment-conflicts";
import { useVisibilityPolling } from "../use-visibility-polling";
import { useRouter } from "next/navigation";

const service = api.schedules("work-schedules");
const emptyItem = (date: string, id = -Date.now()): WorkItem => ({
  id,
  scheduleId: 0,
  workDate: date,
  period: "MORNING",
  startTime: "07:00:00",
  endTime: "09:00:00",
  allDay: false,
  content: "",
  leader: null,
  participantsDescription: null,
  location: null,
  preparation: null,
  dutyLeader: null,
  note: null,
  sortOrder: 0,
  occurrenceStatus: "UPCOMING",
  assignedSoldiers: [],
  createdAt: "",
  updatedAt: "",
});
const datesOfWeek = (start: string) =>
  Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${start}T12:00:00+07:00`);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });

export default function IntegratedWorkScheduleClient() {
  const router = useRouter();
  const [items, setItems] = useState<WorkSchedule[]>([]);
  const [personalItems, setPersonalItems] = useState<WorkSchedule[]>([]);
  const [draft, setDraft] = useState<WorkSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setLoadProgress] = useState(5);
  const [loadMessage, setLoadMessage] = useState(
    "Đang kiểm tra phiên đăng nhập...",
  );
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [createConfirm, setCreateConfirm] = useState<"save" | "publish" | null>(
    null,
  );
  const [weekCreateOpen, setWeekCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printSchedule, setPrintSchedule] = useState<WorkSchedule | null>(null);
  const [businessWeek, setBusinessWeek] = useState({ from: "", to: "" });
  const [businessClock, setBusinessClock] = useState({
    value: "",
    simulationEnabled: false,
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const isCommander = user?.role === "COMMANDER";
  const { confirm, confirmation } = useInAppConfirm();

  function handleError(cause: unknown, fallback: string) {
    if (cause instanceof ApiError && cause.status === 401) router.replace("/");
    else setError(cause instanceof Error ? cause.message : fallback);
  }

  const load = useCallback(
    async (background = false, knownUser?: AuthUser) => {
      if (!background) {
        setLoading(true);
        setError("");
        setLoadProgress(8);
        setLoadMessage("Đang xác thực tài khoản...");
      }
      try {
        const me = knownUser ?? (await api.auth.me());
        setUser(me);
        if (!background) {
          setLoadProgress(25);
          setLoadMessage("Đang tải lịch công tác tuần...");
        }
        let completed = 0;
        const tracked = <T,>(promise: Promise<T>) =>
          promise.finally(() => {
            completed += 1;
            if (!background) setLoadProgress(25 + completed * 25);
          });
        const [page, mine, summary] = await Promise.all([
          tracked(service.list(false)),
          tracked(
            me.role === "SOLDIER" ? service.list(true) : Promise.resolve(null),
          ),
          tracked(api.dashboard()),
        ]);
        setItems(page.content);
        setPersonalItems(mine?.content ?? []);
        setBusinessWeek({
          from: summary.weekStartDate,
          to: summary.weekEndDate,
        });
        setBusinessClock({
          value: summary.businessTime,
          simulationEnabled: summary.simulationEnabled,
        });
        const linkedItemId = Number(
          new URLSearchParams(window.location.search).get("item"),
        );
        const linkedSchedule = linkedItemId
          ? page.content.find((schedule) =>
              schedule.items.some((item) => item.id === linkedItemId),
            )
          : null;
        if (linkedSchedule) {
          setDraft(linkedSchedule);
          window.history.replaceState({}, "", window.location.pathname);
        }
        if (!background) {
          setLoadProgress(100);
          setLoadMessage("Đã tải xong dữ liệu.");
        }
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401)
          router.replace("/");
        else if (!background)
          setError(
            cause instanceof Error
              ? cause.message
              : "Không thể tải lịch công tác.",
          );
      } finally {
        if (!background) setLoading(false);
      }
    },
    [router],
  );
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);
  useVisibilityPolling(
    () => (user ? load(true, user) : undefined),
    !loading && Boolean(user),
  );
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  function create(from: unknown) {
    if (typeof from !== "string") {
      setWeekCreateOpen(true);
      return;
    }
    if (!isMondayDate(from)) {
      setError("Ngày bắt đầu tuần phải là Thứ Hai.");
      return;
    }
    setWeekCreateOpen(false);
    setDraft({
      id: 0,
      scheduleType: "WEEKLY_WORK",
      title: "Lịch công tác tuần",
      weekStartDate: from,
      weekEndDate: datesOfWeek(from)[6],
      weekLabel: "",
      scopeArea: null,
      generalNote: "",
      status: "DRAFT",
      createdBy: {
        id: 0,
        username: "",
        fullName: "",
        rankOrPosition: null,
        active: true,
      },
      items: [],
      createdAt: "",
      updatedAt: "",
    });
  }

  async function persist(publish = false) {
    if (!draft || saving) return;
    if (!draft.title.trim()) {
      setError("Tiêu đề lịch không được để trống.");
      return;
    }
    if (!isMondayDate(draft.weekStartDate)) {
      setError("Ngày bắt đầu tuần phải là Thứ Hai.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (
        !(await confirmWorkAssignmentConflicts(draft.items, (message) =>
          confirm({
            title: "Cảnh báo trùng lịch",
            message,
            confirmLabel: "Vẫn lưu lịch",
            danger: true,
          }),
        ))
      )
        return;
      const header = {
        title: draft.title,
        weekStartDate: draft.weekStartDate,
        scopeArea: draft.scopeArea,
        generalNote: draft.generalNote ?? "",
        status: draft.status,
      };
      let saved = draft.id
        ? await service.update(draft.id, header)
        : await service.create(header);
      const original = draft.id
        ? (items.find((item) => item.id === draft.id)?.items ?? [])
        : [];
      for (const removed of original.filter(
        (item) => !draft.items.some((candidate) => candidate.id === item.id),
      ))
        await service.removeItem(saved.id, removed.id);
      for (const [index, item] of draft.items.entries()) {
        const body = toItemInput(item, index);
        if (item.id > 0) await service.updateItem(saved.id, item.id, body);
        else await service.addItem(saved.id, body);
      }
      saved = await service.get(saved.id);
      if (publish && saved.status === "DRAFT")
        saved = await service.publish(saved.id);
      setDraft(null);
      setPublishConfirm(false);
      setCreateConfirm(null);
      setToast(
        publish ? "Đã công bố lịch công tác tuần" : "Đã lưu lịch công tác tuần",
      );
      await load(true, user ?? undefined);
    } catch (cause) {
      handleError(cause, "Không thể lưu lịch công tác.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(schedule: WorkSchedule) {
    if (
      saving ||
      !(await confirm({
        title: "Xóa lịch công tác",
        message: `Xóa lịch “${schedule.title}”?${schedule.status === "PUBLISHED" ? " Lịch đã công bố sẽ bị gỡ khỏi hệ thống." : ""}`,
        confirmLabel: "Xóa lịch",
        danger: true,
      }))
    )
      return;
    setSaving(true);
    try {
      await service.remove(schedule.id);
      setDraft(null);
      setToast("Đã xóa lịch công tác");
      await load(true, user ?? undefined);
    } catch (cause) {
      handleError(cause, "Không thể xóa lịch.");
    } finally {
      setSaving(false);
    }
  }

  function exportPdf(schedule: WorkSchedule) {
    setPrintSchedule(schedule);
  }

  async function logout() {
    try {
      await api.auth.logout();
    } finally {
      router.replace("/");
    }
  }

  return (
    <OperationsShell
      active="work"
      title="Lịch công tác tuần"
      subtitle={
        isCommander
          ? "Lập, kiểm tra và công bố kế hoạch công tác của Trung đội Dân quân thường trực."
          : "Theo dõi lịch chung của đơn vị và nhiệm vụ được phân công."
      }
      businessTime={businessClock.value}
      simulationEnabled={businessClock.simulationEnabled}
      onTimeChanged={() => void load(true)}
      user={user}
      onLogout={() => void logout()}
    >
      {loading && <InlineLoadingIndicator message={loadMessage} />}
      {error && (
        <div className="module-notification">
          <span>!</span>
          <div>
            <strong>Không thể thực hiện</strong>
            <p>{error}</p>
          </div>
        </div>
      )}
      {!loading && !draft && (
        <>
          <div className="module-actions-bar">
            <div>
              <strong>
                {isCommander ? "Danh sách lịch công tác" : "Nhiệm vụ cá nhân"}
              </strong>
              <span>
                {isCommander
                  ? "Dữ liệu lịch công tác tuần của đơn vị"
                  : "Các nhiệm vụ được phân công trực tiếp cho đồng chí"}
              </span>
            </div>
            {isCommander && (
              <button className="btn btn-primary" onClick={create}>
                + Tạo lịch công tác tuần
              </button>
            )}
          </div>
          {!isCommander && (
            <ScheduleCollection
              className="personal-schedule-section"
              title="Lịch của tôi"
              empty="Đồng chí chưa được phân công nhiệm vụ công tác tuần."
              schedules={personalItems}
              commander={false}
              onOpen={setDraft}
              onPreview={exportPdf}
            />
          )}
          {!isCommander && (
            <div className="module-section-heading">
              <span>KẾ HOẠCH CHUNG</span>
              <h2>Lịch công tác của đơn vị</h2>
              <p>Nội dung chung đã được Chỉ huy công bố.</p>
            </div>
          )}
          <ScheduleCollection
            title={isCommander ? "Lịch công tác tuần" : "Lịch đơn vị"}
            empty={
              isCommander
                ? "Tạo lịch mới để bắt đầu phân công nhiệm vụ tuần."
                : "Đơn vị chưa công bố lịch công tác tuần."
            }
            schedules={items}
            commander={Boolean(isCommander)}
            onOpen={setDraft}
            onPreview={exportPdf}
            onPublish={(schedule) => {
              setDraft(schedule);
              setPublishConfirm(true);
            }}
            onRemove={(schedule) => void remove(schedule)}
          />
        </>
      )}
      {draft && draft.id > 0 && isCommander && (
        <div className="editor-delete-action">
          <button
            className="btn btn-danger"
            disabled={saving}
            onClick={() => void remove(draft)}
          >
            Xóa lịch
          </button>
        </div>
      )}
      {draft && (
        <WorkEditor
          schedule={draft}
          readOnly={!isCommander}
          onChange={setDraft}
          onBack={() => setDraft(null)}
          onSave={() => (draft.id ? void persist() : setCreateConfirm("save"))}
          onPublish={() =>
            draft.id ? setPublishConfirm(true) : setCreateConfirm("publish")
          }
        />
      )}
      {weekCreateOpen && (
        <WeekStartModal
          title="Tạo lịch công tác tuần"
          initialDate={businessWeek.from}
          onCancel={() => setWeekCreateOpen(false)}
          onConfirm={create}
        />
      )}
      {publishConfirm && draft && (
        <PublishConfirmModal
          title={`Công bố ${draft.title}?`}
          busy={saving}
          onCancel={() => setPublishConfirm(false)}
          onConfirm={() => void persist(true)}
        />
      )}
      {createConfirm && draft && (
        <CreateScheduleConfirmModal
          title={draft.title}
          weekStartDate={draft.weekStartDate}
          weekEndDate={draft.weekEndDate}
          itemCount={draft.items.length}
          busy={saving}
          error={error}
          onCancel={() => {
            setCreateConfirm(null);
            setError("");
          }}
          onPreview={() => setPrintSchedule(draft)}
          onConfirm={() => void persist(createConfirm === "publish")}
          confirmLabel={
            createConfirm === "publish" ? "Tạo và công bố" : "Tạo bản nháp"
          }
        />
      )}
      {toast && <ModuleToast>{toast}</ModuleToast>}
      {printSchedule && (
        <SchedulePreview
          orientation="landscape"
          onClose={() => setPrintSchedule(null)}
          onDownload={() =>
            printPdfFile(
              reportFilename(
                "lich-cong-tac-tuan",
                printSchedule.weekStartDate,
                printSchedule.weekEndDate,
              ),
            )
          }
        >
          <WeeklyWorkReport schedule={printSchedule} />
        </SchedulePreview>
      )}
      {confirmation}
    </OperationsShell>
  );
}

function ScheduleCollection({
  schedules,
  commander,
  title,
  empty,
  className = "",
  onOpen,
  onPreview,
  onPublish,
  onRemove,
}: {
  schedules: WorkSchedule[];
  commander: boolean;
  title: string;
  empty: string;
  className?: string;
  onOpen: (schedule: WorkSchedule) => void;
  onPreview: (schedule: WorkSchedule) => void;
  onPublish?: (schedule: WorkSchedule) => void;
  onRemove?: (schedule: WorkSchedule) => void;
}) {
  return (
    <section className={`module-list-panel schedule-collection ${className}`}>
      <header className="schedule-collection-head">
        <strong>{title}</strong>
        <span>
          {schedules.reduce(
            (total, schedule) => total + schedule.items.length,
            0,
          )}{" "}
          nhiệm vụ
        </span>
      </header>
      {schedules.length ? (
        <div className="module-list-scroll">
          <table className="module-list-table">
            <thead>
              <tr>
                <th>Tuần</th>
                <th>Khoảng ngày</th>
                <th>Trạng thái</th>
                <th>Người tạo</th>
                <th>Cập nhật</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((schedule) => (
                <tr key={schedule.id}>
                  <td>
                    <strong>{schedule.title}</strong>
                    <small>{schedule.items.length} công việc</small>
                  </td>
                  <td>
                    {formatModuleDate(schedule.weekStartDate)} –{" "}
                    {formatModuleDate(schedule.weekEndDate)}
                  </td>
                  <td>
                    <ScheduleStatusBadge status={schedule.status} />
                  </td>
                  <td>{schedule.createdBy.fullName}</td>
                  <td>
                    {new Date(schedule.updatedAt).toLocaleDateString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh",
                    })}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button onClick={() => onOpen(schedule)}>
                        {commander ? "Xem / Chỉnh sửa" : "Xem nhiệm vụ"}
                      </button>
                      <PdfPreviewButton onClick={() => onPreview(schedule)} />
                      {commander && schedule.status === "DRAFT" && (
                        <>
                          <button
                            className="primary-link"
                            onClick={() => onPublish?.(schedule)}
                          >
                            Công bố
                          </button>
                          <button
                            className="danger-link"
                            onClick={() => onRemove?.(schedule)}
                          >
                            Xóa
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="module-empty">
          <span>▦</span>
          <h3>Chưa có dữ liệu</h3>
          <p>{empty}</p>
        </div>
      )}
    </section>
  );
}

function WorkEditor({
  schedule,
  readOnly,
  onChange,
  onBack,
  onSave,
  onPublish,
}: {
  schedule: WorkSchedule;
  readOnly: boolean;
  onChange: (value: WorkSchedule) => void;
  onBack: () => void;
  onSave: () => void;
  onPublish: () => void;
}) {
  const dates = datesOfWeek(schedule.weekStartDate);
  if (readOnly)
    return (
      <>
        <div className="module-editor-toolbar">
          <button className="back-link" onClick={onBack}>
            ← Danh sách lịch
          </button>
        </div>
        <section className="general-info-panel">
          <div className="section-heading">
            <span>01</span>
            <div>
              <h2>{schedule.title}</h2>
              <p>
                {formatModuleDate(schedule.weekStartDate)} –{" "}
                {formatModuleDate(schedule.weekEndDate)}
              </p>
            </div>
          </div>
          {schedule.generalNote && <p>{schedule.generalNote}</p>}
        </section>
        <section className="module-list-panel">
          <div className="module-list-scroll">
            <table className="module-list-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Thời gian</th>
                  <th>Nội dung</th>
                  <th>Địa điểm</th>
                  <th>Phân công</th>
                </tr>
              </thead>
              <tbody>
                {schedule.items.map((item) => (
                  <tr key={item.id}>
                    <td>{formatModuleDate(item.workDate)}</td>
                    <td>
                      {item.allDay
                        ? "Cả ngày"
                        : `${item.startTime?.slice(0, 5)} – ${item.endTime?.slice(0, 5)}`}
                    </td>
                    <td>
                      <strong>{item.content}</strong>
                      <small>
                        {item.leader ? `Chủ trì: ${item.leader}` : ""}
                      </small>
                    </td>
                    <td>{item.location || "—"}</td>
                    <td>
                      {item.assignedSoldiers
                        .map((soldier) => soldier.fullName)
                        .join(", ") ||
                        item.participantsDescription ||
                        "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  const updateItem = (id: number, patch: Partial<WorkItem>) =>
    onChange({
      ...schedule,
      items: schedule.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    });
  return (
    <>
      <div className="module-editor-toolbar">
        <button className="back-link" onClick={onBack}>
          ← Danh sách lịch
        </button>
        <div>
          <button className="btn btn-secondary" onClick={onSave}>
            Lưu nháp
          </button>
          {schedule.status === "DRAFT" && (
            <button className="btn btn-primary" onClick={onPublish}>
              Công bố lịch
            </button>
          )}
        </div>
      </div>
      <section className="general-info-panel">
        <div className="section-heading">
          <span>01</span>
          <div>
            <h2>Thông tin chung</h2>
            <p>Thông tin nhận diện lịch công tác tuần</p>
          </div>
        </div>
        <div className="general-info-grid">
          <label className="wide">
            <span>Tiêu đề</span>
            <input
              value={schedule.title}
              onChange={(event) =>
                onChange({ ...schedule, title: event.target.value })
              }
            />
          </label>
          <label>
            <span>Ngày bắt đầu</span>
            <input
              type="date"
              value={schedule.weekStartDate}
              onChange={(event) => {
                const from = event.target.value;
                onChange({
                  ...schedule,
                  weekStartDate: from,
                  weekEndDate: datesOfWeek(from)[6],
                });
              }}
            />
          </label>
          <label>
            <span>Phạm vi</span>
            <input
              value={schedule.scopeArea ?? ""}
              onChange={(event) =>
                onChange({ ...schedule, scopeArea: event.target.value })
              }
            />
          </label>
          <label className="wide">
            <span>Ghi chú chung</span>
            <textarea
              rows={2}
              value={schedule.generalNote ?? ""}
              onChange={(event) =>
                onChange({ ...schedule, generalNote: event.target.value })
              }
            />
          </label>
        </div>
      </section>
      <div className="day-sections">
        {dates.map((date) => {
          const dayItems = schedule.items.filter(
            (item) => item.workDate === date,
          );
          return (
            <section className="day-section" key={date}>
              <div className="day-section-head">
                <div>
                  <strong>{formatModuleDate(date)}</strong>
                  <span>{dayItems.length} công việc</span>
                </div>
                <button
                  className="btn btn-outline"
                  onClick={() =>
                    onChange({
                      ...schedule,
                      items: [...schedule.items, emptyItem(date)],
                    })
                  }
                >
                  + Thêm công việc
                </button>
              </div>
              {dayItems.map((item, index) => (
                <article className="work-item-row" key={item.id}>
                  <div className="work-item-number">
                    {String(index + 1).padStart(2, "0")}
                  </div>
                  <div className="work-item-fields work-item-fields-complete">
                    <label>
                      <span>Buổi</span>
                      <select
                        value={item.period}
                        onChange={(event) =>
                          updateItem(item.id, {
                            period: event.target.value as WorkItem["period"],
                          })
                        }
                      >
                        <option value="MORNING">Sáng</option>
                        <option value="AFTERNOON">Chiều</option>
                        <option value="EVENING">Tối</option>
                        <option value="ALL_DAY">Cả ngày</option>
                      </select>
                    </label>
                    <label>
                      <span>Bắt đầu</span>
                      <input
                        type="time"
                        value={item.startTime?.slice(0, 5) ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, {
                            startTime: event.target.value || null,
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>Kết thúc</span>
                      <input
                        type="time"
                        value={item.endTime?.slice(0, 5) ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, {
                            endTime: event.target.value || null,
                          })
                        }
                      />
                    </label>
                    <label className="content-field">
                      <span>Nội dung</span>
                      <textarea
                        rows={2}
                        value={item.content}
                        onChange={(event) =>
                          updateItem(item.id, { content: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      <span>Chủ trì</span>
                      <input
                        value={item.leader ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, { leader: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      <span>Thành phần</span>
                      <input
                        value={item.participantsDescription ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, {
                            participantsDescription: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>Địa điểm</span>
                      <input
                        value={item.location ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, { location: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      <span>Chuẩn bị</span>
                      <input
                        value={item.preparation ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, {
                            preparation: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      <span>Trực / phụ trách</span>
                      <input
                        value={item.dutyLeader ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, {
                            dutyLeader: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="content-field">
                      <span>Ghi chú</span>
                      <textarea
                        rows={2}
                        value={item.note ?? ""}
                        onChange={(event) =>
                          updateItem(item.id, { note: event.target.value })
                        }
                      />
                    </label>
                  </div>
                  <div className="work-item-actions">
                    <button
                      className="danger"
                      onClick={() =>
                        onChange({
                          ...schedule,
                          items: schedule.items.filter(
                            (candidate) => candidate.id !== item.id,
                          ),
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

function toItemInput(item: WorkItem, sortOrder: number): WorkItemInput {
  const allDay = item.period === "ALL_DAY" || item.allDay;
  return {
    workDate: item.workDate,
    period: item.period,
    startTime: allDay ? null : (item.startTime?.slice(0, 5) ?? null),
    endTime: allDay ? null : (item.endTime?.slice(0, 5) ?? null),
    allDay,
    content: item.content,
    leader: item.leader,
    participantsDescription: item.participantsDescription,
    location: item.location,
    preparation: item.preparation,
    dutyLeader: item.dutyLeader,
    note: item.note,
    sortOrder,
    soldierIds: [],
  };
}
