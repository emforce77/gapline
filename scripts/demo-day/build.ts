/**
 * Builds the demo-day film, the backup and rehearsal copy of the ten-minute live demo:
 * `npm run demo-day -- build <rec dir> [<rec dir> …]` (each app chapter comes from the latest
 * take that finished it, so one chapter can be recorded again on its own).
 *
 * In: the takes record.ts wrote (picture, sound and a wall-clock log per beat), the deck pages in
 * runtime/demo-day/slides, and talk.ts. Out, in runtime/demo-day/film/<stamp>/:
 * - gapline-demo-day.mp4, the film the presenter plays and talks over: app takes and slide stills
 *   in talk order, with the app's own sound only (no voice) and small chapter labels;
 * - gapline-demo-day-rehearsal.mp4, the same with the presenter's English line and its Korean
 *   meaning on screen, for memorizing; gapline-demo-day.en.srt / .ko.srt as files;
 * - timeline.json, where each chapter and beat starts in the film (script-doc.ts prints it);
 * - gapline-demo-day_check.md, the measured length, sync, loudness and cuts.
 *
 * Sync: each take starts with the marker (marker.ts). The sound is moved so the beep lands on the
 * flash, measured per take, and the wall-clock log is placed on the picture by the flash.
 * Waits the live service took are fast-forwarded, not cut, so the film stays one continuous run:
 * each wait plays at the speed that fits its beat's planned speech, labelled with that speed.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { WaitMark } from "./acts";
import {
  beepSeconds,
  capturedFps,
  ffmpeg,
  flashSeconds,
  integratedLoudness,
  joinGraph,
  measureLoudness,
  segmentClip,
  segmentSeconds,
  stillClip,
  streamSeconds,
  syncTake,
  toFrame,
  type Segment,
} from "./film-media";
import type { BeatLog, TakeLog } from "./record";
import { BEAT_GAP_SECONDS, TALK, speechSeconds, type Chapter } from "./talk";
import { assLabels, assRehearsal, srt, type Cue, type Label } from "./film-text";

const ROOT = resolve("runtime/demo-day");
const SLIDES = join(ROOT, "slides");
const FILM = "gapline-demo-day";
const LIVE_HOST = "scene-ad-117546381357.asia-northeast3.run.app";
/** A wait is fast-forwarded only when it is this long or longer. */
const FAST_MIN_SECONDS = 4;
/** A fast-forwarded wait lasts at least this long in the film, so the speed-up can be seen. */
const FAST_SHORTEST_SECONDS = 2;
/** Below this speed a wait plays as recorded: "1.3× fast-forward" reads as a mistake. */
const FAST_LOWEST_SPEED = 2;
/** The lowest capture rate that still reads as smooth motion (the grid is 30 fps). */
const MIN_CAPTURED_FPS = 27;
const END_CARD = { page: 16, seconds: 3 };
const TARGET_LUFS = -16;
// prettier-ignore
const FINAL_VIDEO = ["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p"];
const MAX_FILM_SECONDS = 600;
/** A piece's picture and sound may differ by this much at most. */
const MAX_PIECE_DRIFT_SECONDS = 0.1;
/** Sync after correction should be within a frame. */
const MAX_RESIDUAL_SECONDS = 1 / 30;

interface FastForward extends Segment {
  what: string;
}
interface TakePlan {
  log: TakeLog;
  synced: string;
  shift: number;
  residual: number;
  /** The piece in take time, in order: as recorded and fast-forwarded stretches. */
  segments: Segment[];
  fast: FastForward[];
  /** Take picture time (s) of a wall-clock time (ms). */
  at: (wall: number) => number;
}

/**
 * Which take shows each app chapter: the latest one (in argument order) that logged every beat of
 * it. A take that stopped with an error still gives the chapters it finished, so one chapter can be
 * recorded again on its own (`record --only <id>`).
 */
function chapterTakes(dirs: string[]): Map<string, TakeLog> {
  const found = new Map<string, TakeLog>();
  for (const dir of dirs) {
    for (const name of readdirSync(dir)
      .filter((n) => n.endsWith(".json"))
      .sort()) {
      const log = JSON.parse(readFileSync(join(dir, name), "utf8")) as TakeLog;
      if (log.dry) throw new Error(`${dir}/${name} is a dry take`);
      for (const id of log.chapters) {
        const planned = TALK.find((c) => c.id === id)!.beats.length;
        if (log.beats.filter((b) => b.chapter === id).length === planned) found.set(id, log);
      }
    }
  }
  const missing = TALK.filter((c) => c.screen.kind === "app" && !found.has(c.id));
  if (missing.length) throw new Error(`No complete take for ${missing.map((c) => c.id)}`);
  return found;
}

/**
 * Each long wait inside the piece's beats, at the speed that brings its beat back to the beat's
 * planned length (its speech or film sound, and a breath), and never shorter than
 * FAST_SHORTEST_SECONDS.
 */
function fastForwardsOf(
  log: TakeLog,
  beats: BeatLog[],
  at: (wall: number) => number,
): FastForward[] {
  const fast: FastForward[] = [];
  for (const wait of log.waits as WaitMark[]) {
    const beat = beats.find((b) => b.start <= wait.from && wait.from < b.end);
    if (!beat) continue; // a wait in a beat this piece does not use
    const from = toFrame(at(wait.from));
    const to = toFrame(at(wait.to));
    const length = to - from;
    if (length < FAST_MIN_SECONDS) continue;
    const planned =
      Math.max(beat.say ? speechSeconds(beat.say) : 0, beat.listen ?? 0) + BEAT_GAP_SECONDS;
    const outside = (beat.end - beat.start) / 1000 - length;
    const target = Math.max(FAST_SHORTEST_SECONDS, planned - outside);
    if (length / target < FAST_LOWEST_SPEED) continue;
    fast.push({ from, to, speed: length / target, what: wait.what });
  }
  return fast;
}

/** Syncs a take and plans the piece that shows `beats` (consecutive beats of it). */
function planTake(log: TakeLog, beats: BeatLog[], work: string, name: string): TakePlan {
  const flash = flashSeconds(log.file);
  const shift = flash - beepSeconds(log.file);
  const synced = join(work, `${name}-synced.mkv`);
  syncTake(log.file, shift, synced);
  const residual = flashSeconds(synced) - beepSeconds(synced);
  if (Math.abs(residual) > MAX_RESIDUAL_SECONDS)
    throw new Error(`${synced} is still ${residual.toFixed(3)} s out of sync`);
  const at = (wall: number) => flash + (wall - log.flashWall) / 1000;
  const fast = fastForwardsOf(log, beats, at);
  const segments: Segment[] = [];
  let from = toFrame(at(beats[0].start));
  for (const f of fast) {
    segments.push({ from, to: f.from, speed: 1 }, { from: f.from, to: f.to, speed: f.speed });
    from = f.to;
  }
  segments.push({ from, to: toFrame(at(beats.at(-1)!.end)), speed: 1 });
  return { log, synced, shift, residual, segments, fast, at };
}

/** Film time of a take time, given where the take's piece starts in the film. */
function filmTimeOf(plan: TakePlan, filmStart: number, t: number): number {
  let film = filmStart;
  for (const s of plan.segments) {
    if (t < s.from) return film;
    if (t <= s.to) return film + (t - s.from) / s.speed;
    film += segmentSeconds(s);
  }
  return film;
}

const plannedSeconds = (c: Chapter) =>
  c.beats.map((b) => Math.max(b.say ? speechSeconds(b.say) : 0, b.listen ?? 0) + BEAT_GAP_SECONDS);

export async function buildFilm(dirs: string[]): Promise<void> {
  if (dirs.length === 0) throw new Error("Name the recording directories to build from");
  const logs = chapterTakes(dirs.map((d) => resolve(d)));
  const placed = new Set<string>();
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  const out = join(ROOT, "film", stamp);
  const work = join(out, "work");
  mkdirSync(work, { recursive: true });

  const pieces: string[] = [];
  const cues: Cue[] = [];
  const labels: Label[] = [];
  const timeline = {
    chapters: [] as { id: string; at: number }[],
    beats: [] as { chapter: string; index: number; at: number }[],
  };
  const report: string[] = [];
  let film = 0;
  let lowestFps = Infinity;
  const chapterLabel = (c: Chapter, at: number) => {
    const n = TALK.indexOf(c) + 1;
    const live = c.screen.kind === "app" ? `\\N{\\fs22}Live service · ${LIVE_HOST}` : "";
    labels.push({ at, text: `${n}/${TALK.length} · ${c.title}${live}` });
    timeline.chapters.push({ id: c.id, at });
  };

  for (const chapter of TALK) {
    if (chapter.screen.kind === "slide") {
      const durations = plannedSeconds(chapter);
      const seconds = durations.reduce((s, d) => s + d, 0);
      const file = join(work, `${chapter.id}.mkv`);
      const page = String(chapter.screen.page).padStart(2, "0");
      stillClip(join(SLIDES, `deck-${page}-${page}.png`), seconds, file);
      pieces.push(file);
      chapterLabel(chapter, film);
      let t = film;
      for (const [index, beat] of chapter.beats.entries()) {
        timeline.beats.push({ chapter: chapter.id, index, at: t });
        if (beat.say)
          cues.push({ from: t, to: t + durations[index] - 0.15, en: beat.say, ko: beat.ko ?? "" });
        t += durations[index];
      }
      film += seconds;
      continue;
    }
    const log = logs.get(chapter.id)!;
    // Consecutive app chapters shown by the same take form one piece.
    const run = [chapter];
    for (let i = TALK.indexOf(chapter) + 1; i < TALK.length; i++) {
      const next = TALK[i];
      if (next.screen.kind !== "app" || logs.get(next.id) !== log) break;
      run.push(next);
    }
    if (placed.has(chapter.id)) continue;
    run.forEach((c) => placed.add(c.id));
    const ids = run.map((c) => c.id);
    const beats = log.beats.filter((b) => ids.includes(b.chapter));
    const plan = planTake(log, beats, work, chapter.id);
    let length = 0;
    for (const [i, segment] of plan.segments.entries()) {
      if (segment.to - segment.from < 1 / 30) continue;
      const file = join(work, `${chapter.id}-${String(i).padStart(2, "0")}.mkv`);
      segmentClip(plan.synced, segment, file);
      const own = streamSeconds(file);
      if (Math.abs(own.video - own.audio) > MAX_PIECE_DRIFT_SECONDS)
        throw new Error(`${file}: picture ${own.video} s but sound ${own.audio} s`);
      const planned = segmentSeconds(segment);
      if (Math.abs(own.video - planned) > MAX_PIECE_DRIFT_SECONDS)
        throw new Error(`${file}: ${own.video} s, planned ${planned} s`);
      pieces.push(file);
      length += own.video;
    }
    for (const c of run) {
      const own = beats.filter((b) => b.chapter === c.id);
      chapterLabel(c, filmTimeOf(plan, film, plan.at(own[0].start)));
      for (const b of own) {
        const from = filmTimeOf(plan, film, plan.at(b.start));
        const to = filmTimeOf(plan, film, plan.at(b.end));
        timeline.beats.push({ chapter: c.id, index: b.index, at: from });
        const beat = c.beats[b.index];
        if (beat.say) cues.push({ from, to: to - 0.15, en: beat.say, ko: beat.ko ?? "" });
      }
    }
    for (const f of plan.fast) {
      const speed = f.speed >= 10 ? Math.round(f.speed) : Math.round(f.speed * 10) / 10;
      labels.push({
        at: filmTimeOf(plan, film, f.from),
        until: filmTimeOf(plan, film, f.to),
        text: `▶▶ ${speed}× fast-forward · ${f.what}`,
        style: "Fast",
      });
    }
    const fps = capturedFps(log.file);
    lowestFps = Math.min(lowestFps, fps);
    const clock = (seconds: number) =>
      `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
    report.push(
      `| ${ids.join(" + ")} (${basename(dirname(log.file))}) | ${fps.toFixed(1)} | ${(plan.shift * 1000).toFixed(0)} ms | ${(plan.residual * 1000).toFixed(0)} ms | ` +
        `${length.toFixed(2)} s | ${plan.fast.map((f) => `${clock(f.to - f.from)} → ${clock(segmentSeconds(f))} (${f.speed.toFixed(1)}×, ${f.what})`).join(", ") || "—"} |`,
    );
    film += length;
  }
  const talkEnd = film;
  const end = join(work, "end-card.mkv");
  const endPage = String(END_CARD.page).padStart(2, "0");
  stillClip(join(SLIDES, `deck-${endPage}-${endPage}.png`), END_CARD.seconds, end);
  pieces.push(end);
  film += END_CARD.seconds;

  const enSrt = join(out, `${FILM}.en.srt`);
  const koSrt = join(out, `${FILM}.ko.srt`);
  const ass = join(work, "labels.ass");
  writeFileSync(enSrt, srt(cues, "en"));
  writeFileSync(koSrt, srt(cues, "ko"));
  writeFileSync(ass, assLabels(labels));

  const loud = measureLoudness(pieces, TARGET_LUFS);
  const mp4 = join(out, `${FILM}.mp4`);
  const n = pieces.length;
  const norm =
    `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:measured_I=${loud.input_i}:measured_TP=${loud.input_tp}` +
    `:measured_LRA=${loud.input_lra}:measured_thresh=${loud.input_thresh}:offset=${loud.target_offset}:linear=true,aresample=48000`;
  ffmpeg(
    // prettier-ignore
    [...pieces.flatMap((p) => ["-i", p]), "-filter_complex",
      `${joinGraph(n)};[jv]ass=${ass}[v];[ja]${norm}[a]`,
      "-map", "[v]", "-map", "[a]", ...FINAL_VIDEO, "-c:a", "aac", "-b:a", "192k",
      "-movflags", "+faststart", mp4],
    "Encoding the film",
  );
  // The film has no subtitle track: MP4 turns the first one on, and the presenter talks over it. The rehearsal copy carries the words on screen, English with the Korean below.
  const rehearsal = join(out, `${FILM}-rehearsal.mp4`);
  const rehearsalAss = join(work, "rehearsal.ass");
  writeFileSync(rehearsalAss, assRehearsal(cues));
  ffmpeg(
    // prettier-ignore
    ["-i", mp4, "-vf", `ass=${rehearsalAss}`, ...FINAL_VIDEO, "-c:a", "copy",
      "-movflags", "+faststart", rehearsal],
    "Encoding the rehearsal copy",
  );

  const final = streamSeconds(mp4);
  const lufs = integratedLoudness(mp4);
  writeFileSync(
    join(out, "timeline.json"),
    // pieces, labels and talkEnd let film-voice.ts rebuild the film with the voice in it.
    JSON.stringify(
      { film: mp4, duration: final.video, talkEnd, ...timeline, pieces, labels },
      null,
      2,
    ) + "\n",
  );
  const check = [
    `# ${FILM}.mp4 — check (${new Date().toISOString().slice(0, 10)})`,
    "",
    `- [${final.video <= MAX_FILM_SECONDS ? "x" : " "}] 길이: ${final.video.toFixed(1)} s (상한 ${MAX_FILM_SECONDS} s), 소리 ${final.audio.toFixed(1)} s`,
    `- [${Math.abs(lufs - TARGET_LUFS) <= 1 ? "x" : " "}] 라우드니스: ${lufs.toFixed(1)} LUFS (목표 ${TARGET_LUFS})`,
    `- [x] 글자: 발표본은 챕터 라벨 ${timeline.chapters.length}개·빨리감기 라벨 ${labels.length - timeline.chapters.length}개만, 연습본(${FILM}-rehearsal.mp4)에 영어·한국어 자막 각 ${cues.length}개, SRT 2개`,
    `- [${lowestFps >= MIN_CAPTURED_FPS ? "x" : " "}] 캡처 fps: 테이크 최저 ${lowestFps.toFixed(1)} (기준 ${MIN_CAPTURED_FPS})`,
    `- 입력 테이크: ${[...new Set([...logs.values()].map((l) => l.file))].join(", ")}`,
    "",
    "| 테이크 | 캡처 fps | 소리 보정 | 보정 후 잔차 | 영상 길이 | 빨리감기 (실제 → 영상) |",
    "|---|---|---|---|---|---|",
    ...report,
    "",
  ].join("\n");
  writeFileSync(join(out, `${FILM}_check.md`), check);
  console.log(check);
  console.log(`film: ${mp4}\nrehearsal: ${rehearsal}`);
}
