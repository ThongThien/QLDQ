"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, AUTH_IDENTITY_CHANGED_EVENT, currentAuthUsername, type GuardWeekJob } from "./api-client";

const STORAGE_KEY_PREFIX = "qldq.guard-week-generation";
export const GUARD_GENERATION_COMPLETED = "qldq:guard-week-generation-completed";
const GUARD_GENERATION_STARTED = "qldq:guard-week-generation-started";

type StoredJob = Pick<GuardWeekJob, "jobId" | "weekStartDate" | "status" | "progress" | "message" | "error" | "result">;

function storageKey(username = currentAuthUsername()) {
  return `${STORAGE_KEY_PREFIX}:${username}`;
}

function readStoredJob(username = currentAuthUsername()): StoredJob | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(username));
    return raw ? JSON.parse(raw) as StoredJob : null;
  } catch {
    window.sessionStorage.removeItem(storageKey(username));
    return null;
  }
}

function storeJob(job: StoredJob) {
  window.sessionStorage.setItem(storageKey(), JSON.stringify(job));
}

function removeStoredJob(username = currentAuthUsername()) {
  window.sessionStorage.removeItem(storageKey(username));
}

export function hasActiveGuardGeneration() {
  const job = readStoredJob();
  return job?.status === "QUEUED" || job?.status === "RUNNING";
}

export function announceGuardGeneration(job: GuardWeekJob) {
  storeJob(job);
  window.dispatchEvent(new CustomEvent(GUARD_GENERATION_STARTED, { detail: job }));
}

export function GuardGenerationMonitor() {
  const router = useRouter();
  const [job, setJob] = useState<StoredJob | null>(null);
  const jobId = job?.jobId;
  const jobStatus = job?.status;

  useEffect(() => {
    const restore = () => {
      window.sessionStorage.removeItem(STORAGE_KEY_PREFIX);
      setJob(readStoredJob());
    };
    const identityChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ previousUsername: string | null; nextUsername: string | null }>).detail;
      if (detail.previousUsername && detail.previousUsername !== detail.nextUsername) removeStoredJob(detail.previousUsername);
      setJob(detail.nextUsername ? readStoredJob(detail.nextUsername) : null);
    };
    restore();
    window.addEventListener(GUARD_GENERATION_STARTED, restore);
    window.addEventListener(AUTH_IDENTITY_CHANGED_EVENT, identityChanged);
    return () => {
      window.removeEventListener(GUARD_GENERATION_STARTED, restore);
      window.removeEventListener(AUTH_IDENTITY_CHANGED_EVENT, identityChanged);
    };
  }, []);

  useEffect(() => {
    if (!jobId || (jobStatus !== "QUEUED" && jobStatus !== "RUNNING")) return;
    let disposed = false;
    let timer = 0;
    const poll = async () => {
      try {
        const next = await api.guards.generateWeekProgress(jobId);
        if (disposed) return;
        storeJob(next);
        setJob(next);
        if (next.status === "COMPLETED") {
          removeStoredJob();
          if (window.location.pathname !== "/") {
            const params = new URLSearchParams({
              view: "schedules",
              weekStart: next.weekStartDate,
              guardGenerated: "1",
            });
            router.push(`/?${params.toString()}`);
            return;
          }
          window.dispatchEvent(new CustomEvent(GUARD_GENERATION_COMPLETED, { detail: next }));
          timer = window.setTimeout(() => setJob(null), 4500);
        } else if (next.status === "FAILED") {
          removeStoredJob();
          timer = window.setTimeout(() => setJob(null), 8000);
        } else {
          timer = window.setTimeout(poll, 900);
        }
      } catch (cause) {
        if (disposed) return;
        if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
          removeStoredJob();
          setJob(null);
          return;
        }
        timer = window.setTimeout(poll, 2500);
      }
    };
    timer = window.setTimeout(poll, 250);
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [jobId, jobStatus, router]);

  if (!job) return null;
  const failed = job.status === "FAILED";
  const completed = job.status === "COMPLETED";
  return <aside className={`background-job-progress ${failed ? "failed" : completed ? "completed" : ""}`} role="status" aria-live="polite">
    <div><strong>{completed ? "Đã tạo xong lịch gác" : failed ? "Tạo lịch gác thất bại" : "Đang tạo lịch gác ở chế độ nền"}</strong><span>{job.progress}%</span></div>
    <progress max="100" value={job.progress}/>
    <p>{failed ? job.error || job.message : job.message}</p>
    {!failed && !completed && <small>Có thể tiếp tục chuyển menu và thực hiện công việc khác.</small>}
  </aside>;
}
