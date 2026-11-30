/**
 * The voiced copy is what the presenter rehearses with (owner, 2026-12-01), so it keeps the
 * presentation film's timeline and the rehearsal copy's lines on screen: a line longer than its
 * beat delays the next line, never the film. The sample and voice stay in runtime/ (gitignored).
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join, resolve } from "node:path";
import {
  ffmpeg,
  integratedLoudness,
  soundSeconds,
  streamSeconds,
  type Loudness,
} from "./film-media";
import { sentences } from "./film-text";
import { SAMPLE_RATE } from "./screen";
import { BEAT_GAP_SECONDS, TALK, WORDS_PER_SECOND } from "./talk";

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
const FILM = "gapline-demo-day-voiced";
/** build.ts's copy with each line and its Korean meaning burned in. */
const REHEARSAL = "gapline-demo-day-rehearsal.mp4";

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

interface PlacedLine {
  key: string;
  line: VoiceLine;
  /** Film time the voice starts: its beat's start, or later when the line before ran long. */
  start: number;
  late: number;
  slotEnd: number;
  /** The line is still going when film sound the talk stays quiet for begins. */
  overSound: boolean;
}

export async function voiceFilm(argv: string[]): Promise<void> {
  const dir = argv[0];
  if (!dir) throw new Error("Usage: voice-film <film dir>");
  const timeline = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")) as BuiltTimeline;
  if (timeline.talkEnd === undefined)
    throw new Error(`${dir}: timeline.json predates voice-film; build again`);
  const rehearsal = join(dir, REHEARSAL);
  if (!existsSync(rehearsal)) throw new Error(`No ${REHEARSAL} in ${dir}: build the film first`);
  const manifest = JSON.parse(readFileSync(join(LINES, "manifest.json"), "utf8")) as VoiceManifest;
  const beatOf = (b: { chapter: string; index: number }) =>
    TALK.find((c) => c.id === b.chapter)!.beats[b.index];

  const placed: PlacedLine[] = [];
  let free = 0;
  for (const [i, b] of timeline.beats.entries()) {
    const say = beatOf(b).say;
    if (!say) continue;
    const key = beatKey(b.chapter, b.index);
    const line = manifest.lines[key];
    if (!line || line.text !== spokenText(say))
      throw new Error(`${key} is not voiced for the current talk: run npm run demo-day -- voice`);
    const next = timeline.beats[i + 1];
    const slotEnd = next?.at ?? timeline.talkEnd;
    // A line that barely fits gives up its lead-in rather than run into the next beat's sound.
    const onBeat = b.at + Math.min(VOICE_LEAD_SECONDS, Math.max(0, slotEnd - b.at - line.seconds));
    const start = Math.max(onBeat, free);
    free = start + line.seconds + BEAT_GAP_SECONDS;
    const overSound = start + line.seconds > slotEnd && Boolean(next && beatOf(next).listen);
    placed.push({ key, line, start, late: start - onBeat, slotEnd, overSound });
  }

  // One gain for every line, so the voice sits as loud as the film's own sound before the final
  // loudness pass; the lines keep their natural differences.
  const gain = integratedLoudness(rehearsal) - voiceLoudness(placed.map((p) => p.line.file));
  const inputs = ["-i", rehearsal, ...placed.flatMap((p) => ["-i", p.line.file])];
  const voices = placed
    .map(
      (p, m) =>
        `[${m + 1}:a]aresample=${SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${gain.toFixed(2)}dB,adelay=${Math.round(p.start * 1000)}:all=1[t${m}];`,
    )
    .join("");
  const graph = `${voices}[0:a]${placed.map((_, m) => `[t${m}]`).join("")}amix=inputs=${placed.length + 1}:duration=first:normalize=0[mix]`;

  const { stderr } = ffmpeg(
    // prettier-ignore
    [...inputs, "-filter_complex", `${graph};[mix]loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:print_format=json[m]`,
      "-map", "[m]", "-f", "null", "-"],
    "Measuring the voiced film's loudness",
  );
  const loud = JSON.parse(
    stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1),
  ) as Loudness;
  const norm =
    `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:measured_I=${loud.input_i}:measured_TP=${loud.input_tp}` +
    `:measured_LRA=${loud.input_lra}:measured_thresh=${loud.input_thresh}:offset=${loud.target_offset}:linear=true,aresample=${SAMPLE_RATE}`;
  const mp4 = join(dir, `${FILM}.mp4`);
  // The picture is the rehearsal copy's, copied as it is, so both copies stay frame for frame.
  ffmpeg(
    // prettier-ignore
    [...inputs, "-filter_complex", `${graph};[mix]${norm}[m]`,
      "-map", "0:v", "-map", "[m]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
      "-movflags", "+faststart", mp4],
    "Encoding the voiced film",
  );
  writeCheck(dir, mp4, timeline, placed, manifest, gain);
}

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
  placed: PlacedLine[],
  manifest: VoiceManifest,
  gain: number,
): void {
  const final = streamSeconds(mp4);
  const lufs = integratedLoudness(mp4);
  const said = TALK.flatMap((c) => c.beats.flatMap((b) => (b.say ? [b.say] : [])));
  const words = said.reduce((n, say) => n + say.trim().split(/\s+/).length, 0);
  const speech = placed.reduce((n, p) => n + p.line.seconds, 0);
  const sentencesAll = Object.entries(manifest.lines).flatMap(([key, l]) =>
    l.sentences.map((s, i) => ({ name: `${key}.${i}`, ...s })),
  );
  const flagged = sentencesAll.filter((s) => s.wer > MAX_SENTENCE_WER);
  const late = placed.filter((p) => p.late > 0);
  const overSound = placed.filter((p) => p.overSound);
  const silences = placed.map((p) => Math.max(0, p.slotEnd - p.start - p.line.seconds));
  const longest = Math.max(...silences);
  const drift = final.video - timeline.duration;
  const check = [
    `# ${FILM}.mp4 — check (${new Date().toISOString().slice(0, 10)})`,
    "",
    `- [${placed.length === said.length ? "x" : " "}] 대사: ${placed.length}/${said.length}줄 배치 (문장 ${sentencesAll.length}개, 샘플 ${manifest.sample_sha256.slice(0, 12)})`,
    `- [${Math.abs(drift) <= 0.1 ? "x" : " "}] 시간표: ${final.video.toFixed(1)} s, 발표 영상 ${timeline.duration.toFixed(1)} s와 차이 ${drift.toFixed(2)} s (화면은 연습본 ${REHEARSAL} 그대로), 소리 ${final.audio.toFixed(1)} s`,
    `- [x] 늦게 시작한 대사(앞 대사가 박자보다 김): ${late.length}줄${late.length ? `, 최대 ${Math.max(...late.map((p) => p.late)).toFixed(1)} s (${late.map((p) => p.key).join(", ")})` : ""}`,
    `- [${overSound.length === 0 ? "x" : " "}] 영상 소리와 겹침: ${overSound.length}줄${overSound.length ? ` (${overSound.map((p) => p.key).join(", ")})` : ""}`,
    `- [x] 말 속도: 목소리 ${(words / speech).toFixed(1)} 단어/초, 발표 영상의 박자는 ${WORDS_PER_SECOND} 단어/초 기준 (대사 뒤 침묵 최장 ${longest.toFixed(1)} s, 합계 ${silences.reduce((a, b) => a + b, 0).toFixed(1)} s)`,
    `- [${Math.abs(lufs - TARGET_LUFS) <= 1 ? "x" : " "}] 라우드니스: ${lufs.toFixed(1)} LUFS (목표 ${TARGET_LUFS}), 목소리 보정 ${gain.toFixed(1)} dB`,
    `- [${flagged.length === 0 ? "x" : " "}] 음성 인식 대조: WER ${MAX_SENTENCE_WER} 초과 ${flagged.length}/${sentencesAll.length}문장`,
    ...flagged.map((s) => `  - ${s.name} (WER ${s.wer}): 대본 "${s.text}" / 인식 "${s.heard}"`),
    "",
  ].join("\n");
  writeFileSync(join(dir, `${FILM}_check.md`), check);
  console.log(check);
  console.log(`voiced film: ${mp4}`);
}
