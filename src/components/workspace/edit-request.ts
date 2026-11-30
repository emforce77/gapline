import type { EditSaved } from "@/lib/api-contract";
import { isTransientStatus } from "@/lib/client/run-stream";
import type { RunListing } from "@/lib/store/projects";
import type { EditFailureBody } from "./edit-errors";

/**
 * The edit route's code for a request that is still being made. A retry of it must reuse its id;
 * any other answer ends the attempt, and the next press is a new request with a new id.
 */
export const STILL_RUNNING = "running";

export type EditRequestBody =
  | { cueId: string; text: string; start: number; requestId: string }
  | { action: "add"; missingIndex: number; text: string; start: number; requestId: string }
  | { cueId: string; action: "remove"; requestId: string };

/**
 * "busy": the platform in front of the app answered without the app's JSON (Cloud Run's 429 "Rate
 * exceeded.", a gateway's 502 page), so whether the edit was made is not known. Like no answer, it
 * keeps the request's id: asking again never makes a second edit. Older servers send no `runs`.
 */
export type EditAnswer =
  | { kind: "saved"; runId: string; runs?: RunListing[] }
  | { kind: "refused"; status: number; body: EditFailureBody | null }
  | { kind: "offline" }
  | { kind: "busy"; status: number };

/** The answer body as JSON, or null when it is not JSON (a proxy's HTML error page, for example). */
async function readJson(
  response: Response,
): Promise<(EditFailureBody & Partial<EditSaved<RunListing>>) | null> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    console.error(`edit: HTTP ${response.status} sent no JSON`, error);
    return null;
  }
}

/** POSTs one edit of a finished result; the original result is never changed. */
export async function postEdit(
  projectId: string,
  runId: string,
  body: EditRequestBody,
): Promise<EditAnswer> {
  let response: Response;
  try {
    response = await fetch(`/api/projects/${projectId}/runs/${runId}/edits`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (e) {
    console.error("edit: no answer from Gapline", e);
    return { kind: "offline" };
  }
  const result = await readJson(response);
  if (result === null && isTransientStatus(response.status)) {
    console.warn(
      `edit: HTTP ${response.status} without the app's answer; the same request may work`,
    );
    return { kind: "busy", status: response.status };
  }
  if (!response.ok || typeof result?.runId !== "string") {
    console.warn(`edit refused: HTTP ${response.status} ${result?.error ?? "no code"}`);
    return { kind: "refused", status: response.status, body: result };
  }
  return { kind: "saved", runId: result.runId, runs: result.runs };
}
