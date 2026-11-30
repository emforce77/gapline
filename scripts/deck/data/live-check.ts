/**
 * Checks run against the live Cloud Run service on 22 Sep 2026 around one edited line. Checked
 * against the edit's own run record, not against the sample, which nobody edited.
 */
import { LIVE_CHECK } from "../paths";
import { LiveCheckSchema, readJsonFile } from "./schema";
import { agree, readRun, runDay } from "./runs";

const live = readJsonFile(LIVE_CHECK, LiveCheckSchema);
const edit = readRun(live.childRunId);
if (edit.parentRunId !== live.parentRunId)
  throw new Error(`the live check's edit ${live.childRunId} is not made from ${live.parentRunId}`);
if (edit.humanEdits?.length !== 1)
  throw new Error(`the live check's edit ${live.childRunId} should record exactly one line edit`);
agree("edit cost", live.childApiCost, edit.summary.costUsd);
agree("edit time", live.childWallSeconds, edit.summary.wallSeconds);
const lines = edit.cues.filter((c) => c.status === "fits").length;
if (live.unchangedWavFilesIdentical !== lines - 1)
  throw new Error("expected every other line's audio to be reused byte for byte");

const HTTP_NOT_FOUND = 404;

export const liveCheck = {
  service: live.service,
  revision: live.revision,
  day: runDay(live.childRunId),
  /** One edited line: API cost and seconds until the new track was mixed. */
  editCostUsd: live.childApiCost,
  editSeconds: live.childWallSeconds,
  reusedAudioFiles: live.unchangedWavFilesIdentical,
  idempotentRepeat: live.idempotentRepeat,
  privateRoutesDenied: live.privateUploadDeniedStatuses.filter((s) => s === HTTP_NOT_FOUND).length,
  privateRoutesChecked: live.privateUploadDeniedStatuses.length,
};
