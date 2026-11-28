/**
 * The demo-day film narrated in the presenter's own voice (owner, 2026-11-28: "put my voice on the
 * script, all the way to the finished recording"). Two steps:
 *
 * - `npm run demo-day -- voice <sample> [--redo key.i,…]`: the presenter's sample becomes a
 *   reference WAV, and every talk.ts line is voiced from it, sentence by sentence, by
 *   voice_lines.py (Chatterbox, local CPU) in parallel processes, each sentence checked by speech
 *   recognition. Out: runtime/demo-day/voice/lines/ (manifest.json, one WAV per beat).
 * - `npm run demo-day -- voice-film <film dir>`: the built film (build.ts) again with each beat's
 *   line placed where the beat starts. A line longer than its beat holds the beat's last frame
 *   until the line and a breath are done, so no line runs into the next beat or over film sound
 *   the talk stays quiet for; on a deck page the silence after a line is cut short. Labels move
 *   with both. Out, in the film folder:
 *   gapline-demo-day-voiced.mp4 and gapline-demo-day-voiced_check.md.
 *
 * The sample and the generated voice stay in runtime/ (gitignored) and on this machine.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join, resolve } from "node:path";
import {
  ffmpeg,
  integratedLoudness,
  joinClips,
  soundSeconds,
  streamSeconds,
  toFrame,
  type Loudness,
} from "./film-media";
import { assLabels, sentences, type Label } from "./film-text";
import { FPS, SAMPLE_RATE } from "./screen";
import { BEAT_GAP_SECONDS, TALK } from "./talk";

const VOICE = resolve("runtime/demo-day/voice");
const PYTHON = join(VOICE, ".venv/bin/python");
const SCRIPT = resolve("scripts/demo-day/voice_lines.py");
const LINES = join(VOICE, "lines");
const REFERENCE = join(VOICE, "reference.wav");
/** Chatterbox's reference rate (S3GEN_SR). */
const REFERENCE_RATE = 24_000;
/** Silence at the sample's edges quieter than this is cut. */
const SAMPLE_EDGE_DB = -45;
/** Processes voicing at once; each takes ~6.9 GB RAM (measured 2026-11-28). */
const VOICE_SHARDS = 3;
/** The voice starts this long after its beat, once the beat's action has begun. */
const VOICE_LEAD_SECONDS = 0.15;
/**
 * On a deck page the silence after a line is cut down to the breath plus this much: a still with
 * nothing said reads as dead air. App beats keep their length (the screen is moving).
 */
const SLIDE_REST_SECONDS = 0.5;
/** A sentence whose recognized words differ from the script by more than this is listed. */
const MAX_SENTENCE_WER = 0.1;
/**
 * Chatterbox's classifier-free guidance weight. Its authors suggest about 0.3 when the reference
 * speaker talks fast; see the debug log in MODULE.md for what was measured.
 */
const VOICE_CFG_WEIGHT = 0.5;
/**
 * Chatterbox garbles a sentence this short on its own ("Too long." came out "Snag-a-long!",
 * 2026-11-28), so it is voiced together with its neighbour in the beat.
 */
const MIN_VOICED_WORDS = 3;
const TARGET_LUFS = -16;
const MAX_FILM_SECONDS = 600;
const FILM = "gapline-demo-day-voiced";
// prettier-ignore
const FINAL_VIDEO = ["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p"];

/**
 * How the voice should say what the script writes: the script stays as printed, the voice reads
 * names and numbers the way the presenter says them.
 */
const SPOKEN: [RegExp, string][] = [
  // Said as one word it came out "Gappon", "Gappan" or "Gappling" in 3 of 9 sentences (2026-11-28).
  [/\bGapline\b/g, "Gap line"],
  [/\bFFmpeg\b/g, "F F M peg"],
  [/\bWebVTT\b/g, "Web V T T"],
  [/\bWAV\b/g, "wave"],
  [/\b3\.8\b/g, "three point eight"],
  [/\bChirp 3\b/g, "Chirp three"],
];

const spoken = (text: string) =>
  SPOKEN.reduce((said, [written, form]) => said.replace(written, form), text);

/** A beat's text in the pieces the voice says at once: its sentences, short ones joined. */
function voicedUnits(say: string): string[] {
  const units: string[] = [];
  let carry = "";
  for (const sentence of sentences(say)) {
    const text = carry ? `${carry} ${sentence}` : sentence;
    if (text.split(/\s+/).length < MIN_VOICED_WORDS) {
      carry = text;
      continue;
    }
    units.push(text);
    carry = "";
  }
  // A short last sentence joins the one before it; a beat of one short sentence stays as it is.
  if (carry && units.length) units[units.length - 1] += ` ${carry}`;
  else if (carry) units.push(carry);
  return units;
}

/** What the voice says for a beat, as voice_lines.py was given it. */
const spokenText = (say: string) =>
  voicedUnits(say)
    .map((unit) => spoken(unit))
    .join(" ");

const beatKey = (chapter: string, index: number) => `${chapter}-${index}`;

interface VoiceLine {
  text: string;
  file: string;
  seconds: number;
  sentences: { text: string; seed: number; seconds: number; heard: string; wer: number }[];
}
interface VoiceManifest {
  sample: string;
  sample_sha256: string;
  lines: Record<string, VoiceLine>;
}
interface BuiltTimeline {
  film: string;
  duration: number;
  talkEnd: number;
  beats: { chapter: string; index: number; at: number }[];
  pieces: string[];
  labels: Label[];
}

function runPython(args: string[]): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(PYTHON, ["-W", "ignore", SCRIPT, ...args], { stdio: "inherit" });
    child.on("error", fail);
    child.on("exit", (code) =>
      code === 0 ? done() : fail(new Error(`voice_lines.py ${args[0]} exited ${code}`)),
    );
  });
}

export async function voiceTalk(argv: string[]): Promise<void> {
  const sample = argv[0];
  if (!sample || !existsSync(sample)) throw new Error("Usage: voice <sample audio> [--redo k.i,…]");
  if (!existsSync(PYTHON))
    throw new Error(`No voice environment at ${PYTHON}: see scripts/demo-day/MODULE.md (Run)`);
  const redoAt = argv.indexOf("--redo");
  const redo = redoAt >= 0 ? argv[redoAt + 1] : "";
  mkdirSync(LINES, { recursive: true });
  // Mono at Chatterbox's rate, with the silence before the first and after the last word cut.
  const edge = `silenceremove=start_periods=1:start_threshold=${SAMPLE_EDGE_DB}dB`;
  ffmpeg(
    // prettier-ignore
    ["-i", resolve(sample), "-vn", "-af", `${edge},areverse,${edge},areverse`,
      "-ac", "1", "-ar", String(REFERENCE_RATE), "-c:a", "pcm_s16le", REFERENCE],
    `Preparing the voice sample ${sample}`,
  );
  const reference = soundSeconds(REFERENCE);
  const sha = createHash("sha256").update(readFileSync(REFERENCE)).digest("hex");
  const lines = TALK.flatMap((c) =>
    c.beats.flatMap((b, i) =>
      b.say
        ? [
            {
              key: beatKey(c.id, i),
              sentences: voicedUnits(b.say).map((unit) => spoken(unit)),
              // Speech recognition writes "$15" and "WebVTT": scored against both forms.
              written: voicedUnits(b.say),
            },
          ]
        : [],
    ),
  );
  const spec = join(VOICE, "lines.json");
  const threads = Math.max(1, Math.floor(cpus().length / VOICE_SHARDS));
  writeFileSync(
    spec,
    JSON.stringify({
      sample: REFERENCE,
      sample_sha256: sha,
      cfg_weight: VOICE_CFG_WEIGHT,
      threads_per_shard: threads,
      lines,
    }),
  );
  console.log(
    `reference ${reference.toFixed(1)} s; ${lines.length} lines; ${VOICE_SHARDS} processes × ${threads} threads`,
  );
  await Promise.all(
    Array.from({ length: VOICE_SHARDS }, (_, i) =>
      runPython(["generate", spec, LINES, `${i}/${VOICE_SHARDS}`, redo]),
    ),
  );
  await runPython(["assemble", spec, LINES]);
  const manifest = JSON.parse(readFileSync(join(LINES, "manifest.json"), "utf8")) as VoiceManifest;
  const all = Object.entries(manifest.lines).flatMap(([key, l]) =>
    l.sentences.map((s, i) => ({ name: `${key}.${i}`, ...s })),
  );
  const speech = Object.values(manifest.lines).reduce((n, l) => n + l.seconds, 0);
  console.log(`voiced ${all.length} sentences, ${speech.toFixed(1)} s of speech`);
  for (const s of all.filter((s) => s.wer > MAX_SENTENCE_WER))
    console.log(`  check ${s.name} (WER ${s.wer}): said "${s.text}" / heard "${s.heard}"`);
}

/** A change in a beat's length, made at its end (the next beat's start, clean-film time). */
interface Fit {
  at: number;
  /** Positive: the beat's last frame is held this long. Negative: a deck still is cut short. */
  seconds: number;
}

/** Voiced-film time of a clean-film time: every fit at or before it moves it. */
const retime = (t: number, fits: Fit[]) =>
  t + fits.filter((f) => f.at <= t).reduce((s, f) => s + f.seconds, 0);

export async function voiceFilm(argv: string[]): Promise<void> {
  const dir = argv[0];
  if (!dir) throw new Error("Usage: voice-film <film dir>");
  const timeline = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")) as BuiltTimeline;
  if (!timeline.pieces) throw new Error(`${dir}: timeline.json predates voice-film; build again`);
  const manifest = JSON.parse(readFileSync(join(LINES, "manifest.json"), "utf8")) as VoiceManifest;

  // Each spoken beat's line, and how its beat's length changes to fit it.
  const fits: Fit[] = [];
  const placed: { key: string; line: VoiceLine; at: number; slotEnd: number }[] = [];
  for (const [i, b] of timeline.beats.entries()) {
    const say = TALK.find((c) => c.id === b.chapter)!.beats[b.index].say;
    if (!say) continue;
    const key = beatKey(b.chapter, b.index);
    const line = manifest.lines[key];
    if (!line || line.text !== spokenText(say))
      throw new Error(`${key} is not voiced for the current talk: run npm run demo-day -- voice`);
    const slotEnd = timeline.beats[i + 1]?.at ?? timeline.talkEnd;
    const spare = slotEnd - b.at - (VOICE_LEAD_SECONDS + line.seconds + BEAT_GAP_SECONDS);
    const slide = TALK.find((c) => c.id === b.chapter)!.screen.kind === "slide";
    if (spare < 0) fits.push({ at: slotEnd, seconds: Math.ceil(-spare * FPS) / FPS });
    else if (slide && spare > SLIDE_REST_SECONDS)
      fits.push({ at: slotEnd, seconds: -Math.floor((spare - SLIDE_REST_SECONDS) * FPS) / FPS });
    placed.push({ key, line, at: b.at, slotEnd });
  }

  const work = join(dir, "work");
  const joined = join(work, "joined.mkv");
  if (!existsSync(joined)) joinClips(timeline.pieces, joined);
  const filmSound = integratedLoudness(joined);
  const voiceSound = voiceLoudness(placed.map((p) => p.line.file));
  // One gain for every line, so the voice sits as loud as the film's own sound before the final
  // loudness pass; the lines keep their natural differences.
  const gain = filmSound - voiceSound;

  // Slices of the joined film between fits; each ends on its fit: its last frame held, or its
  // still cut short.
  const cuts = [0, ...fits.map((f) => f.at), timeline.duration];
  const slices = cuts.slice(0, -1).map((from, k) => {
    const fit = fits[k]?.seconds ?? 0;
    const length = toFrame(cuts[k + 1]) - toFrame(from);
    return { from: toFrame(from), length: length + Math.min(fit, 0), hold: Math.max(fit, 0) };
  });
  const inputs = [
    ...slices.flatMap((s) => ["-ss", s.from.toFixed(4), "-i", joined]),
    ...placed.flatMap((p) => ["-i", p.line.file]),
  ];
  const sliceGraph = slices
    .map((s, k) => {
      const all = (s.length + s.hold).toFixed(4);
      return (
        `[${k}:v]trim=duration=${s.length.toFixed(4)},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=${s.hold.toFixed(4)}[v${k}];` +
        `[${k}:a]atrim=duration=${s.length.toFixed(4)},asetpts=PTS-STARTPTS,apad=whole_dur=${all},atrim=end=${all}[a${k}];`
      );
    })
    .join("");
  const concat = `${slices.map((_, k) => `[v${k}][a${k}]`).join("")}concat=n=${slices.length}:v=1:a=1[jv][ja];`;
  const voices = placed
    .map((p, m) => {
      const delay = Math.round((retime(p.at, fits) + VOICE_LEAD_SECONDS) * 1000);
      return `[${slices.length + m}:a]aresample=${SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${gain.toFixed(2)}dB,adelay=${delay}:all=1[t${m}];`;
    })
    .join("");
  const mix = `[ja]${placed.map((_, m) => `[t${m}]`).join("")}amix=inputs=${placed.length + 1}:duration=first:normalize=0[mix]`;
  const graph = sliceGraph + concat + voices + mix;

  const { stderr } = ffmpeg(
    // prettier-ignore
    [...inputs, "-filter_complex", `${graph};[jv]nullsink;[mix]loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:print_format=json[m]`,
      "-map", "[m]", "-f", "null", "-"],
    "Measuring the voiced film's loudness",
  );
  const loud = JSON.parse(
    stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1),
  ) as Loudness;
  const norm =
    `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:measured_I=${loud.input_i}:measured_TP=${loud.input_tp}` +
    `:measured_LRA=${loud.input_lra}:measured_thresh=${loud.input_thresh}:offset=${loud.target_offset}:linear=true,aresample=${SAMPLE_RATE}`;
  const ass = join(work, "labels-voiced.ass");
  writeFileSync(
    ass,
    assLabels(
      timeline.labels.map((l) => ({
        ...l,
        at: retime(l.at, fits),
        until: l.until === undefined ? undefined : retime(l.until, fits),
      })),
    ),
  );
  const mp4 = join(dir, `${FILM}.mp4`);
  ffmpeg(
    // prettier-ignore
    [...inputs, "-filter_complex", `${graph};[jv]ass=${ass}[v];[mix]${norm}[m]`,
      "-map", "[v]", "-map", "[m]", ...FINAL_VIDEO, "-c:a", "aac", "-b:a", "192k",
      "-movflags", "+faststart", mp4],
    "Encoding the voiced film",
  );
  writeCheck(dir, mp4, timeline, fits, placed, manifest, gain);
}

/** Integrated loudness of the lines played one after another. */
function voiceLoudness(files: string[]): number {
  const { stderr } = ffmpeg(
    // prettier-ignore
    [...files.flatMap((f) => ["-i", f]), "-filter_complex",
      `${files.map((_, i) => `[${i}:a]`).join("")}concat=n=${files.length}:v=0:a=1,ebur128[a]`,
      "-map", "[a]", "-f", "null", "-"],
    "Measuring the voice's loudness",
  );
  const i = /I:\s+(-?[\d.]+) LUFS/.exec(stderr.slice(stderr.lastIndexOf("Summary:")));
  if (!i) throw new Error("No integrated loudness for the voice lines");
  return Number(i[1]);
}

function writeCheck(
  dir: string,
  mp4: string,
  timeline: BuiltTimeline,
  fits: Fit[],
  placed: { key: string; line: VoiceLine; at: number; slotEnd: number }[],
  manifest: VoiceManifest,
  gain: number,
): void {
  const final = streamSeconds(mp4);
  const lufs = integratedLoudness(mp4);
  const holds = fits.filter((f) => f.seconds > 0);
  const trims = fits.filter((f) => f.seconds < 0);
  const sum = (list: Fit[]) => list.reduce((s, f) => s + f.seconds, 0);
  const expected = timeline.duration + sum(fits);
  // In the voiced film, every line must end before its beat's slot (moved by the fits) does.
  const overruns = placed.filter(
    (p) =>
      retime(p.at, fits) + VOICE_LEAD_SECONDS + p.line.seconds > retime(p.slotEnd, fits) + 1 / FPS,
  );
  const talkLines = TALK.flatMap((c) => c.beats.filter((b) => b.say)).length;
  const sentencesAll = Object.entries(manifest.lines).flatMap(([key, l]) =>
    l.sentences.map((s, i) => ({ name: `${key}.${i}`, ...s })),
  );
  const flagged = sentencesAll.filter((s) => s.wer > MAX_SENTENCE_WER);
  const largest = holds.reduce((m, h) => Math.max(m, h.seconds), 0);
  const ends = placed.map((p) => retime(p.slotEnd, fits) - retime(p.at, fits));
  const silences = placed.map((p, i) => ends[i] - VOICE_LEAD_SECONDS - p.line.seconds);
  const longest = Math.max(...silences);
  const longestKey = placed[silences.indexOf(longest)].key;
  const check = [
    `# ${FILM}.mp4 — check (${new Date().toISOString().slice(0, 10)})`,
    "",
    `- [${placed.length === talkLines ? "x" : " "}] 대사: ${placed.length}/${talkLines}줄 배치 (문장 ${sentencesAll.length}개, 샘플 ${manifest.sample_sha256.slice(0, 12)})`,
    `- [${final.video <= MAX_FILM_SECONDS ? "x" : " "}] 길이: ${final.video.toFixed(1)} s (상한 ${MAX_FILM_SECONDS} s; 원본 ${timeline.duration.toFixed(1)} s + 멈춤 ${sum(holds).toFixed(1)} s − 슬라이드 단축 ${(-sum(trims)).toFixed(1)} s = ${expected.toFixed(1)} s), 소리 ${final.audio.toFixed(1)} s`,
    `- [${Math.abs(final.video - expected) <= 0.1 ? "x" : " "}] 멈춤·단축 반영: 기대 길이와 차이 ${(final.video - expected).toFixed(2)} s`,
    `- [${overruns.length === 0 ? "x" : " "}] 겹침: 다음 박자를 넘는 대사 ${overruns.length}줄${overruns.length ? ` (${overruns.map((o) => o.key).join(", ")})` : ""}`,
    `- [x] 멈춤(대사가 박자보다 김): ${holds.length}곳, 합계 ${sum(holds).toFixed(1)} s, 최대 ${largest.toFixed(1)} s; 슬라이드 단축: ${trims.length}곳, 합계 ${(-sum(trims)).toFixed(1)} s`,
    `- [x] 대사 뒤 침묵: 최장 ${longest.toFixed(1)} s (${longestKey}), 합계 ${silences.reduce((a, b) => a + b, 0).toFixed(1)} s`,
    `- [${Math.abs(lufs - TARGET_LUFS) <= 1 ? "x" : " "}] 라우드니스: ${lufs.toFixed(1)} LUFS (목표 ${TARGET_LUFS}), 목소리 보정 ${gain.toFixed(1)} dB`,
    `- [${flagged.length === 0 ? "x" : " "}] 음성 인식 대조: WER ${MAX_SENTENCE_WER} 초과 ${flagged.length}/${sentencesAll.length}문장`,
    ...flagged.map((s) => `  - ${s.name} (WER ${s.wer}): 대본 "${s.text}" / 인식 "${s.heard}"`),
    "",
  ].join("\n");
  writeFileSync(join(dir, `${FILM}_check.md`), check);
  console.log(check);
  console.log(`voiced film: ${mp4}`);
}
