/**
 * Records the demo-day film's app chapters from the live service, in real time, picture and
 * sound: `npm run demo-day -- record [--fresh] [--only id,id] [--dry]`.
 *
 * Consecutive app chapters of talk.ts form one take; slide chapters are added by build.ts. Each
 * beat's action runs as the beat starts, and the beat lasts as long as its planned speech (or the
 * film sound it leaves room for), or longer when the app takes longer. Every take starts with the
 * sync marker and writes a log of wall-clock times next to it.
 *
 * Spending: Generate on the upload and the two edit submissions are the only paid requests. The
 * owner's cap for this film is US$1.50 (2026-11-28); a full take spent about US$0.29 (run 0.281,
 * saved edit 0.009, measured 2026-11-28), so the
 * recorder refuses to start more than MAX_PAID_CALLS paid requests in one invocation. `--dry`
 * aborts every paid request to test the flow for free.
 *
 * The browser profile lives in runtime/demo-day/profile so the upload stays owned across runs
 * (the app ties uploads to its owner cookie): record the result chapters again without uploading
 * and generating again. `--fresh` starts from a new profile, a new visitor.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Page } from "playwright-core";
import { ACTS, BASE, openUploadResult, type ActState, type WaitMark } from "./acts";
import { installCursor } from "./cursor";
import { playMarker } from "./marker";
import { openScreen } from "./screen";
import { BEAT_GAP_SECONDS, TALK, speechSeconds, type Chapter } from "./talk";

const ROOT = resolve("runtime/demo-day");
const PROFILE = join(ROOT, "profile");
const STATE_FILE = join(ROOT, "state.json");
const MAX_PAID_CALLS = 4;

export interface BeatLog {
  chapter: string;
  index: number;
  act?: string;
  say?: string;
  listen?: number;
  start: number;
  actEnd: number;
  end: number;
}

export interface TakeLog {
  file: string;
  chapters: string[];
  /** Wall-clock ms at which the marker's flash was due on screen. */
  flashWall: number;
  beats: BeatLog[];
  waits: WaitMark[];
  state: ActState;
  recordedAt: string;
  dry: boolean;
  error?: string;
}

function parseArgs(argv: string[]) {
  const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1].split(",") : null;
  return { fresh: argv.includes("--fresh"), dry: argv.includes("--dry"), only };
}

/** Consecutive app chapters, in talk order: one take each. */
export function takes(chapters: Chapter[], only: string[] | null): Chapter[][] {
  const groups: Chapter[][] = [];
  let current: Chapter[] = [];
  for (const chapter of chapters) {
    const wanted = chapter.screen.kind === "app" && (!only || only.includes(chapter.id));
    if (wanted) current.push(chapter);
    else if (current.length) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length) groups.push(current);
  return groups;
}

function loadState(fresh: boolean): ActState {
  if (fresh || !existsSync(STATE_FILE)) return { paidCalls: 0 };
  const saved = JSON.parse(readFileSync(STATE_FILE, "utf8")) as ActState;
  return { ...saved, paidCalls: 0 };
}

async function preflight(page: Page): Promise<void> {
  const status = await page.request.get(BASE + "/api/live-status");
  const body = (await status.json()) as { canStart: boolean; reason: string | null };
  if (!body.canStart) throw new Error(`The live service cannot start a run: ${body.reason}`);
}

/** Aborts every request that could spend: a run, an edit or a removal. */
async function blockPaid(page: Page): Promise<void> {
  await page.route(/\/api\/projects\/[^/]+\/runs(\/[^/]+\/(edits|remove).*)?$/, (route) =>
    route.request().method() === "GET" ? route.continue() : route.abort(),
  );
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, Math.max(0, ms)));

async function recordTake(
  page: Page,
  group: Chapter[],
  dir: string,
  state: ActState,
  dry: boolean,
  record: (file: string) => Promise<{ stop(): Promise<void> }>,
): Promise<TakeLog> {
  const file = join(dir, `${group[0].id}.mkv`);
  const log: TakeLog = {
    file,
    chapters: group.map((c) => c.id),
    flashWall: 0,
    beats: [],
    waits: [],
    state,
    recordedAt: new Date().toISOString(),
    dry,
  };
  // Where the take opens: the hook starts on the landing page, already loaded.
  if (group[0].id === "hook" || group[0].id === "upload") await page.goto(BASE + "/");
  // A take on the upload's result (a re-take may start after the run) opens it first.
  if (["result", "review", "edit", "downloads"].includes(group[0].id)) {
    if (!state.uploadUrl) throw new Error("No upload yet: record the upload chapter first");
    console.log("waiting for the live run to finish before the result take…");
    await openUploadResult(page, state.uploadUrl, []);
    console.log(`the live run's result is on screen at ${new Date().toISOString()}`);
  }
  const take = await record(file);
  try {
    log.flashWall = await playMarker(page);
    await sleep(400);
    for (const chapter of group) {
      for (const [index, beat] of chapter.beats.entries()) {
        const start = Date.now();
        const planned = Math.max(beat.say ? speechSeconds(beat.say) : 0, beat.listen ?? 0);
        console.log(`${chapter.id}#${index} ${beat.act ?? "-"} (${planned.toFixed(1)} s)`);
        if (beat.act) {
          if (state.paidCalls > MAX_PAID_CALLS) throw new Error("Paid request cap reached");
          await ACTS[beat.act](page, state, log.waits);
        }
        const actEnd = Date.now();
        await sleep(start + (planned + BEAT_GAP_SECONDS) * 1000 - Date.now());
        log.beats.push({
          chapter: chapter.id,
          index,
          act: beat.act,
          say: beat.say,
          listen: beat.listen,
          start,
          actEnd,
          end: Date.now(),
        });
      }
    }
    await sleep(800);
  } catch (error) {
    log.error = error instanceof Error ? error.message : String(error);
    await page.screenshot({ path: join(dir, `${group[0].id}-error.png`) }).catch(() => undefined);
    throw error;
  } finally {
    await take.stop();
    writeFileSync(join(dir, `${group[0].id}.json`), JSON.stringify(log, null, 2) + "\n");
  }
  return log;
}

export async function recordFilm(argv: string[]): Promise<void> {
  const { fresh, dry, only } = parseArgs(argv);
  if (fresh) rmSync(PROFILE, { recursive: true, force: true });
  mkdirSync(PROFILE, { recursive: true });
  const state = loadState(fresh);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  const dir = join(ROOT, "rec", `${stamp}${dry ? "-dry" : ""}`);
  mkdirSync(dir, { recursive: true });
  const screen = await openScreen(PROFILE);
  try {
    await installCursor(screen.context);
    const page = screen.context.pages()[0] ?? (await screen.context.newPage());
    if (dry) await blockPaid(page);
    await preflight(page);
    for (const group of takes(TALK, only)) {
      await recordTake(page, group, dir, state, dry, screen.record);
      if (!dry) writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
    }
    console.log(`recorded into ${dir}; paid requests this run: ${state.paidCalls}`);
  } finally {
    await screen.close();
  }
}
