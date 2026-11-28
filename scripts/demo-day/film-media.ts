/**
 * The FFmpeg steps of the demo-day film build (build.ts decides what goes where): finding each
 * take's sync marker, correcting the take's sound by the measured offset, writing a stretch of a
 * take as recorded or fast-forwarded, turning a deck page into a still clip, and measuring and
 * setting loudness.
 *
 * Every intermediate is 1920x1080 at 30 fps with 48 kHz stereo PCM, so the final pass can join
 * them with the concat filter.
 */
import { spawnSync } from "node:child_process";
import { FPS, SAMPLE_RATE, SCREEN } from "./screen";

const FF = process.env.FFMPEG_PATH ?? "ffmpeg";
/** The marker is found in the first seconds of a take; it plays right after the take starts. */
const MARKER_SEARCH_SECONDS = 20;
/** Luma (0–255) of the marker's white frame and of the black frame before it. */
const FLASH_MIN_LUMA = 180;
const BLACK_MAX_LUMA = 40;
/**
 * The beep is the first sound of a take (each take opens on a silent page). It arrives at about
 * -27 dBFS after Chrome and the capture sink (measured 2026-11-28), so a 5 ms window above -40 dBFS
 * marks its onset.
 */
const BEEP_MIN_RMS = 0.01 * 32768;
const BEEP_WINDOW_SECONDS = 0.005;
const INTERMEDIATE_VIDEO = [
  "-c:v",
  "libx264",
  "-preset",
  "veryfast",
  "-crf",
  "16",
  "-pix_fmt",
  "yuv420p",
];
const INTERMEDIATE_AUDIO = ["-c:a", "pcm_s16le", "-ar", String(SAMPLE_RATE), "-ac", "2"];

function ffmpeg(args: string[], what: string): { stdout: string; stderr: string } {
  const run = spawnSync(FF, ["-hide_banner", "-nostdin", "-y", ...args], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  if (run.status !== 0) throw new Error(`${what} failed:\n${run.stderr.slice(-3000)}`);
  return { stdout: run.stdout, stderr: run.stderr };
}

/** Seconds into the file's picture at which the marker's white frame appears. */
export function flashSeconds(file: string): number {
  const { stdout } = ffmpeg(
    // prettier-ignore
    ["-t", String(MARKER_SEARCH_SECONDS), "-i", file, "-an", "-vf",
      "scale=64:36,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"],
    `Finding the flash in ${file}`,
  );
  const frames: { t: number; luma: number }[] = [];
  let t = NaN;
  for (const line of stdout.split("\n")) {
    const time = /pts_time:([\d.]+)/.exec(line);
    if (time) t = Number(time[1]);
    const luma = /YAVG=([\d.]+)/.exec(line);
    if (luma) frames.push({ t, luma: Number(luma[1]) });
  }
  for (let i = 1; i < frames.length; i++)
    if (frames[i].luma > FLASH_MIN_LUMA && frames[i - 1].luma < BLACK_MAX_LUMA) return frames[i].t;
  throw new Error(`No sync flash in the first ${MARKER_SEARCH_SECONDS} s of ${file}`);
}

/** Seconds into the file's sound at which the marker's beep starts. */
export function beepSeconds(file: string): number {
  const run = spawnSync(
    FF,
    // prettier-ignore
    ["-hide_banner", "-nostdin", "-t", String(MARKER_SEARCH_SECONDS), "-i", file, "-vn",
      "-af", "aresample=async=1:first_pts=0", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "s16le", "-"],
    { maxBuffer: 1 << 28 },
  );
  if (run.status !== 0) throw new Error(`Reading the sound of ${file} failed`);
  const pcm = new Int16Array(run.stdout.buffer, run.stdout.byteOffset, run.stdout.length >> 1);
  const window = Math.round(SAMPLE_RATE * BEEP_WINDOW_SECONDS);
  for (let i = 0; i + window <= pcm.length; i += window) {
    let sum = 0;
    for (let j = i; j < i + window; j++) sum += pcm[j] * pcm[j];
    if (Math.sqrt(sum / window) > BEEP_MIN_RMS) return i / SAMPLE_RATE;
  }
  throw new Error(`No sync beep in the first ${MARKER_SEARCH_SECONDS} s of ${file}`);
}

/**
 * Writes the take with its sound moved by `shiftSeconds` (positive: later), picture untouched,
 * so the beep lands on the flash.
 */
export function syncTake(file: string, shiftSeconds: number, out: string): void {
  const shift =
    shiftSeconds >= 0
      ? `adelay=${Math.round(shiftSeconds * 1000)}:all=1`
      : `atrim=start=${(-shiftSeconds).toFixed(4)},asetpts=PTS-STARTPTS`;
  ffmpeg(
    // prettier-ignore
    ["-i", file, "-filter_complex", `[0:a]aresample=async=1:first_pts=0,${shift}[a]`,
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", ...INTERMEDIATE_AUDIO, out],
    `Syncing ${file}`,
  );
}

/** Snaps a time to the picture's frame grid, so a cut removes whole frames. */
export const toFrame = (seconds: number) => Math.round(seconds * FPS) / FPS;

/** A stretch of a take: shown as recorded (speed 1) or fast-forwarded (speed > 1). */
export interface Segment {
  from: number;
  to: number;
  speed: number;
}

/** Seconds a segment lasts in the film. */
export const segmentSeconds = (s: Segment) => toFrame((s.to - s.from) / s.speed);

/**
 * Writes one segment of `file`. At speed 1 it keeps the take's sound; fast-forwarded, the sound is
 * silence (sped-up app sound is noise, and the presenter talks over it).
 */
export function segmentClip(file: string, segment: Segment, out: string): void {
  const length = segmentSeconds(segment);
  const span = (segment.to - segment.from).toFixed(4);
  const d = length.toFixed(4);
  // The capture drops frames under load (18–30 fps measured 2026-11-28) but keeps real timestamps:
  // fps= puts frames on a steady 30 fps grid; after a speed-up it picks every n-th one.
  const picture = `[0:v]fps=${FPS},trim=duration=${span},setpts=(PTS-STARTPTS)/${segment.speed},fps=${FPS},trim=duration=${d}[v]`;
  // The sound can end a moment before the picture (the capture stops it first): pad with silence
  // to exactly the segment's length so the next piece starts in sync. (An open-ended apad with
  // -shortest never finished here, 2026-11-28.)
  const sound =
    segment.speed === 1
      ? `[0:a]aresample=async=1:first_pts=0,atrim=duration=${d},asetpts=PTS-STARTPTS,apad=whole_dur=${d},atrim=end=${d}[a]`
      : `aevalsrc=0|0:s=${SAMPLE_RATE}:d=${d}[a]`;
  ffmpeg(
    // prettier-ignore
    ["-ss", segment.from.toFixed(4), "-i", file, "-filter_complex", `${picture};${sound}`,
      "-map", "[v]", "-map", "[a]", "-fps_mode", "cfr", "-r", String(FPS),
      ...INTERMEDIATE_VIDEO, ...INTERMEDIATE_AUDIO, out],
    `Cutting ${file} at ${segment.from.toFixed(1)} s`,
  );
}

/** Writes a still clip of a deck page with silence. */
export function stillClip(image: string, seconds: number, out: string): void {
  const d = seconds.toFixed(3);
  ffmpeg(
    // prettier-ignore
    ["-loop", "1", "-framerate", String(FPS), "-t", d, "-i", image,
      "-f", "lavfi", "-t", d, "-i", `anullsrc=r=${SAMPLE_RATE}:cl=stereo`,
      "-vf", `scale=${SCREEN.width}:${SCREEN.height}:force_original_aspect_ratio=decrease,pad=${SCREEN.width}:${SCREEN.height}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p`,
      "-r", String(FPS), ...INTERMEDIATE_VIDEO, ...INTERMEDIATE_AUDIO, "-shortest", out],
    `Making a still of ${image}`,
  );
}

/** Seconds of one stream of the file, as decoded (`-an` for the picture, `-vn` for the sound). */
function decodedSeconds(file: string, only: "-an" | "-vn"): number {
  const { stderr } = ffmpeg(["-i", file, only, "-f", "null", "-"], `Measuring ${file}`);
  const last = [...stderr.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
  if (!last) throw new Error(`No duration for ${file}`);
  return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
}

/** Frames the capture actually wrote per second of picture (the take is variable rate). */
export function capturedFps(file: string): number {
  const { stderr } = ffmpeg(["-i", file, "-an", "-f", "null", "-"], `Counting frames of ${file}`);
  const frames = [...stderr.matchAll(/frame=\s*(\d+)/g)].at(-1);
  if (!frames) throw new Error(`No frame count for ${file}`);
  return Number(frames[1]) / decodedSeconds(file, "-an");
}

/** Seconds of a sound-only file, as decoded. */
export const soundSeconds = (file: string) => decodedSeconds(file, "-vn");

/** Seconds of the file's picture and sound streams, as decoded. */
export function streamSeconds(file: string): { video: number; audio: number } {
  return { video: decodedSeconds(file, "-an"), audio: decodedSeconds(file, "-vn") };
}

export interface Loudness {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

/** The concat filter over every piece's picture and sound. */
export function joinGraph(count: number): string {
  // Square pixels everywhere: a scaled deck page otherwise carries a near-1 aspect concat refuses.
  const square = Array.from({ length: count }, (_, i) => `[${i}:v]setsar=1[s${i}];`).join("");
  const pads = Array.from({ length: count }, (_, i) => `[s${i}][${i}:a]`).join("");
  return `${square}${pads}concat=n=${count}:v=1:a=1[jv][ja]`;
}

/** Joins pieces into one intermediate file of the same format (film-voice.ts cuts it again). */
export function joinClips(pieces: string[], out: string): void {
  ffmpeg(
    // prettier-ignore
    [...pieces.flatMap((p) => ["-i", p]), "-filter_complex", joinGraph(pieces.length),
      "-map", "[jv]", "-map", "[ja]", ...INTERMEDIATE_VIDEO, ...INTERMEDIATE_AUDIO, out],
    `Joining ${pieces.length} pieces`,
  );
}

/** First loudnorm pass over the joined sound only. */
export function measureLoudness(pieces: string[], lufs: number): Loudness {
  const inputs = pieces.flatMap((p) => ["-i", p]);
  const pads = pieces.map((_, i) => `[${i}:a]`).join("");
  const { stderr } = ffmpeg(
    // prettier-ignore
    [...inputs, "-filter_complex",
      `${pads}concat=n=${pieces.length}:v=0:a=1,loudnorm=I=${lufs}:TP=-1.5:LRA=11:print_format=json[a]`,
      "-map", "[a]", "-f", "null", "-"],
    "Measuring loudness",
  );
  const json = stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1);
  return JSON.parse(json) as Loudness;
}

/** Integrated loudness (LUFS) of a finished file. */
export function integratedLoudness(file: string): number {
  const { stderr } = ffmpeg(
    ["-i", file, "-vn", "-af", "ebur128", "-f", "null", "-"],
    `Measuring ${file}`,
  );
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  const i = /I:\s+(-?[\d.]+) LUFS/.exec(summary);
  if (!i) throw new Error(`No integrated loudness for ${file}`);
  return Number(i[1]);
}

export { ffmpeg };
