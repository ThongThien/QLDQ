"use client";

import { useEffect, useRef, useState } from "react";
import { WRITE_PROGRESS_EVENT } from "./api-client";
import { WriteProgressBar } from "./schedule-modules/shared";

export function WriteProgressMonitor() {
  const pending = useRef(0);
  const showTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);
  const visibleSince = useRef(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onProgress = (event: Event) => {
      const delta = Number((event as CustomEvent<number>).detail) || 0;
      pending.current = Math.max(0, pending.current + delta);
      if (pending.current > 0) {
        if (hideTimer.current) window.clearTimeout(hideTimer.current);
        if (!visible && !showTimer.current) {
          showTimer.current = window.setTimeout(() => {
            showTimer.current = null;
            if (pending.current > 0) {
              visibleSince.current = Date.now();
              setVisible(true);
            }
          }, 120);
        }
        return;
      }
      if (showTimer.current) {
        window.clearTimeout(showTimer.current);
        showTimer.current = null;
      }
      if (visible) {
        const delay = Math.max(0, 320 - (Date.now() - visibleSince.current));
        hideTimer.current = window.setTimeout(() => setVisible(false), delay);
      }
    };
    window.addEventListener(WRITE_PROGRESS_EVENT, onProgress);
    return () => {
      window.removeEventListener(WRITE_PROGRESS_EVENT, onProgress);
      if (showTimer.current) window.clearTimeout(showTimer.current);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [visible]);

  return visible ? <WriteProgressBar/> : null;
}
