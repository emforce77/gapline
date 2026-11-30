import type { Cue, DraftCue, Gap, MissingItem } from "./schemas";

export const MIN_ROOM_SECONDS = 1.0;

/**
 * Air kept between one line's end and the next line's start in the same gap. Two lines that met with
 * 0.01 s between them were heard as one run-on sentence (Sintel, QA round 3); every other adjacent
 * pair in that run had at least 0.3 s.
 */
export const LINE_SPACING_SECONDS = 0.3;

/**
 * Never before the line's own start, so a line added less than LINE_SPACING_SECONDS after another
 * leaves it no room rather than a negative one.
 */
export function roomEndBefore(
  start: number,
  nextStart: number | undefined,
  gapEnd: number,
): number {
  if (nextStart === undefined) return gapEnd;
  return Math.min(Math.max(nextStart - LINE_SPACING_SECONDS, start), gapEnd);
}

/**
 * A line's room ends LINE_SPACING_SECONDS before the next line in its gap starts, so the writer's
 * word budget, the fit test and the reviewer all count the same room.
 */
export function placeCues(drafts: DraftCue[], gaps: Gap[]): { placed: Cue[]; dropped: Cue[] } {
  const placed: Cue[] = [];
  const dropped: Cue[] = [];
  const byGap = new Map<string, DraftCue[]>();
  let n = 0;
  for (const draft of drafts) {
    const gap = gaps.find((g) => g.id === draft.gapId && draft.at >= g.start && draft.at < g.end);
    if (!gap || !Number.isFinite(draft.at) || !draft.text.trim()) {
      dropped.push({
        id: `L${++n}`,
        gapId: draft.gapId,
        start: draft.at,
        windowEnd: draft.at,
        versions: [{ text: draft.text, by: "write", model: "" }],
        status: "dropped",
        droppedReason: "invalid_placement",
      });
      continue;
    }
    byGap.set(gap.id, [...(byGap.get(gap.id) ?? []), { ...draft, gapId: gap.id }]);
  }
  for (const gap of gaps) {
    const lines = (byGap.get(gap.id) ?? []).sort((a, b) => a.at - b.at);
    lines.forEach((line, i) => {
      const start = line.at;
      const windowEnd = roomEndBefore(start, lines[i + 1]?.at, gap.end);
      const cue: Cue = {
        id: `L${++n}`,
        gapId: gap.id,
        start,
        windowEnd,
        versions: [{ text: line.text.trim(), by: "write", model: "" }],
        status: "pending",
      };
      if (windowEnd - start < MIN_ROOM_SECONDS) {
        cue.status = "dropped";
        cue.droppedReason = "no_room";
        dropped.push(cue);
      } else placed.push(cue);
    });
  }
  return { placed, dropped };
}

/**
 * Room near `at` that moves or cuts no voiced line. It starts earlier than `at` when `at` is within
 * a second of the room's end (a moment at the end of a silence), never before the line in front.
 */
export function freeRoom(
  at: number,
  gap: Gap,
  voiced: { start: number; end: number }[],
): { start: number; end: number } | null {
  const inGap = voiced
    .filter((l) => l.start >= gap.start && l.start < gap.end)
    .sort((a, b) => a.start - b.start);
  const before = inGap.filter((l) => l.start <= at).at(-1);
  const after = inGap.find((l) => l.start > at);
  const earliest = Math.max(gap.start, before ? before.end + LINE_SPACING_SECONDS : gap.start);
  const end = after ? after.start - LINE_SPACING_SECONDS : gap.end;
  const start = Math.max(earliest, Math.min(at, end - MIN_ROOM_SECONDS));
  return end - start >= MIN_ROOM_SECONDS ? { start, end } : null;
}

/**
 * How far a moment the final check found may lie outside the silence it names and still get a line
 * there. Of 31 such moments in the QA runs of 2026-10-03, 21 sat within 2.93 s of their silence and
 * the next was 6.13 s away; a line 9 s from what it describes would describe the wrong picture.
 */
export const MAX_MOMENT_DISTANCE_SECONDS = 3;

/** A refusal identifies the reason shown beside this omission. */
export function roomForMoment(
  item: { gapId: string; at: number },
  gaps: Gap[],
  voiced: { start: number; end: number }[],
): { start: number; end: number } | "unknownGap" | "tooFar" | "noRoom" {
  const gap = gaps.find((g) => g.id === item.gapId);
  if (!gap) return "unknownGap";
  const at = Math.min(Math.max(item.at, gap.start), gap.end);
  if (Math.abs(at - item.at) > MAX_MOMENT_DISTANCE_SECONDS) return "tooFar";
  return freeRoom(at, gap, voiced) ?? "noRoom";
}

/** Start bounds for an existing line. Removed and dropped peers no longer use any time. */
export function lineEditBounds(cue: Cue, cues: Cue[], gap: Gap) {
  const peers = cues
    .filter((c) => (c.status === "fits" || c.id === cue.id) && c.gapId === gap.id)
    .sort((a, b) => a.start - b.start);
  const index = peers.findIndex((c) => c.id === cue.id);
  const previous = peers[index - 1];
  return {
    min: Math.max(
      gap.start,
      previous ? previous.start + (previous.seconds ?? Infinity) : gap.start,
    ),
    max: Math.min(gap.end, peers[index + 1]?.start ?? gap.end),
  };
}

/** A proposed human line in the free room of one recorded omission. IDs stay unique even after removals. */
export function missingLineSlot(item: MissingItem, cues: Cue[], gaps: Gap[]) {
  const room = roomForMoment(
    item,
    gaps,
    cues
      .filter((c) => c.status === "fits")
      .map((c) => ({ start: c.start, end: c.start + (c.seconds ?? Infinity) })),
  );
  if (typeof room === "string") return room;
  const lastId = cues.reduce((last, c) => Math.max(last, Number(c.id.slice(1))), 0);
  return { id: `L${lastId + 1}`, gapId: item.gapId, start: room.start, windowEnd: room.end };
}

export function latest(cue: Cue) {
  return cue.versions[cue.versions.length - 1];
}

/**
 * Every earlier version was rejected, too long, or is the one that stands now, so going back to one
 * counts as no rewrite (reason "unchanged").
 */
export function triedBefore(cue: Cue, text: string): boolean {
  return cue.versions.some((v) => sameWords(v.text, text));
}

/**
 * A rewrite request's fix, followed by the line's earlier wordings that failed and why: the writer
 * sees only the current text otherwise, and offered rejected or too-long wordings again (QA,
 * 2026-10-03: 9 lines went back to an earlier wording, some 2–4 times).
 */
export function withFailedWordings(cue: Cue, fix: string): string {
  const room = cue.windowEnd - cue.start;
  const current = latest(cue).text;
  const failed: string[] = [];
  for (const v of cue.versions) {
    const why =
      v.review?.pass === false
        ? v.review.violations.map((x) => `${x.rule}: ${x.reason}`).join("; ")
        : v.voice && v.voice.seconds > room
          ? `spoken in ${v.voice.seconds.toFixed(1)} s, room ${room.toFixed(1)} s`
          : null;
    if (!why || sameWords(v.text, current) || failed.some((f) => f.startsWith(`"${v.text}"`)))
      continue;
    failed.push(`"${v.text}" (${why})`);
  }
  if (failed.length === 0) return fix;
  return `${fix}\n  already tried and failed, do not offer again: ${failed.join("; ")}`;
}

export function sameWords(a: string, b: string): boolean {
  return (
    a.normalize("NFKC").replace(/\s+/g, " ").trim() ===
    b.normalize("NFKC").replace(/\s+/g, " ").trim()
  );
}
