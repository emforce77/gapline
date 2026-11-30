import type { StageId } from "@/lib/pipeline/events";
import { STAGES, type RunView } from "@/lib/pipeline/reduce";

/**
 * A live run lists every stage: which it will go through is not known yet. Older runs predate some
 * stages (re-listen, final check), and a "Waiting" row that vanishes at the end reads as a hang.
 */
export function listedStages(view: RunView, trace: RunView | null): StageId[] {
  const over =
    view.summary !== null ||
    view.error !== null ||
    STAGES.some((stage) => view.stages[stage].state === "lost");
  const through = over ? view : trace;
  if (!through) return STAGES;
  return STAGES.filter((stage) => through.stages[stage].state !== "waiting");
}
