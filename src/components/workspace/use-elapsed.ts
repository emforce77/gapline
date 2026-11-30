"use client";

import { useEffect, useState } from "react";

const TICK_MS = 1_000;

/** An edit or a removal takes minutes; a counter that moves says the request is still alive. */
export function useElapsedSeconds(running: boolean): number {
  const [since, setSince] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!running) {
      setSince(null);
      return;
    }
    const start = Date.now();
    setSince(start);
    setNow(start);
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [running]);
  return since === null ? 0 : Math.floor((now - since) / TICK_MS);
}

/**
 * One blocking POST, so its step is told from timing measured 2026-10-03 (43 edits of the sample):
 * voicing 1–3 s, review median 42 s / p90 84 s, mix about 5 s. Refusals for running long came 3.8 s
 * after the click for 4.7 s of words and 5.9 s for 9.0 s, so "reviewing" shows only from 7 s
 * (saying "voicing" into the review costs less than a review and then a voicing refusal).
 */
const VOICED_WITHIN_SECONDS = 7;
const LONG_REVIEW_SECONDS = 90;

/** What a removal (no voicing) is most likely doing after `elapsed` seconds. */
export function reviewStep(elapsed: number): "reviewing" | "long" {
  return elapsed < LONG_REVIEW_SECONDS ? "reviewing" : "long";
}

/** What an edit that re-voices its line is most likely doing after `elapsed` seconds. */
export function editStep(elapsed: number): "voicing" | "reviewing" | "long" {
  return elapsed < VOICED_WITHIN_SECONDS ? "voicing" : reviewStep(elapsed);
}
