"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/client";

/**
 * `ownFailure`: the stopped run's own reason, the only case a retry of it answers. `lostRunId` and
 * `reload` (the shown result did not load) belong, like it, to the result on screen and go with it;
 * the rest (a refused start, a link to a run that is not here) stay until the viewer acts.
 */
export interface Alert {
  message: string;
  ownFailure: boolean;
  lostRunId?: string;
  reload?: boolean;
}

/**
 * Where the run panel stacks below the player (phone, tablet), a new message out of view is
 * scrolled to once the page has its layout back (`settled`). Focus stays: role="alert" says it.
 */
export function RunAlert({
  alert,
  onRetry,
  onCheckAgain,
  onReload,
  settled,
}: {
  alert: Alert;
  settled: boolean;
  onRetry: (() => void) | null;
  onCheckAgain: (runId: string) => void;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !settled) return;
    const { top, bottom } = el.getBoundingClientRect();
    if (bottom < 0 || top > window.innerHeight) el.scrollIntoView({ block: "center" });
  }, [alert.message, settled]);
  const lost = alert.lostRunId;
  return (
    <div className="ws-error run-error" ref={box}>
      <p role="alert">
        <span aria-hidden="true">⚠ </span>
        {alert.message}
      </p>
      {onRetry ? (
        <button type="button" className="button small" onClick={onRetry}>
          <span aria-hidden="true">↻</span> {t.live.retry}
        </button>
      ) : null}
      {lost ? (
        <button type="button" className="button small" onClick={() => onCheckAgain(lost)}>
          <span aria-hidden="true">↻</span> {t.live.checkAgain}
        </button>
      ) : null}
      {alert.reload ? (
        <button type="button" className="button small" onClick={onReload}>
          <span aria-hidden="true">↻</span> {t.live.retry}
        </button>
      ) : null}
    </div>
  );
}
