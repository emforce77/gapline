/**
 * The film's text: subtitles (SRT, one file per language, the presenter's words for rehearsal) and
 * the small burned-in labels (ASS: chapter names, and the speed of each fast-forwarded wait).
 *
 * A beat's sentences share its spoken time in proportion to their length, so a long beat reads as
 * a few short subtitles rather than one block.
 */
import { SCREEN } from "./screen";
import { WORDS_PER_SECOND } from "./talk";

export interface Cue {
  /** Film seconds. */
  from: number;
  to: number;
  en: string;
  ko: string;
}

export interface Label {
  at: number;
  /** Shown until this film time; LABEL_SECONDS after `at` when absent. */
  until?: number;
  text: string;
  /** "Fast" for a fast-forward, shown larger at the top centre; a chapter label otherwise. */
  style?: "Label" | "Fast";
}

const LABEL_SECONDS = 4;
/** A subtitle stays up at least this long, and the last one of a beat this long past its speech. */
const MIN_CUE_SECONDS = 1.2;
const HOLD_AFTER_SPEECH_SECONDS = 1.5;

export const sentences = (text: string) => text.split(/(?<=[.?!])\s+/).filter(Boolean);

function srtTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

function assTime(seconds: number): string {
  const cs = Math.max(0, Math.round(seconds * 100));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(cs / 360_000)}:${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

/** Splits one beat's text over its spoken time, by length (words in English, characters in Korean). */
function split(cue: Cue, lang: "en" | "ko"): { from: number; to: number; text: string }[] {
  const parts = sentences(cue[lang]);
  const speaking = Math.min(cue.to - cue.from, cue.en.split(/\s+/).length / WORDS_PER_SECOND);
  const weight = (s: string) => (lang === "en" ? s.split(/\s+/).length : s.length);
  const total = parts.reduce((n, p) => n + weight(p), 0);
  let t = cue.from;
  return parts.map((text, i) => {
    const last = i === parts.length - 1;
    const length = Math.max(MIN_CUE_SECONDS, (speaking * weight(text)) / total);
    const to = last
      ? Math.min(cue.to, Math.max(t + length, cue.from + speaking + HOLD_AFTER_SPEECH_SECONDS))
      : t + length;
    const piece = { from: t, to, text };
    t = to;
    return piece;
  });
}

export function srt(cues: Cue[], lang: "en" | "ko"): string {
  const pieces = cues.flatMap((c) => split(c, lang));
  return (
    pieces
      .map((p, i) => `${i + 1}\n${srtTime(p.from)} --> ${srtTime(p.to)}\n${p.text}\n`)
      .join("\n") + "\n"
  );
}

export function assLabels(labels: Label[]): string {
  const head = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${SCREEN.width}`,
    `PlayResY: ${SCREEN.height}`,
    "WrapStyle: 2",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    // Bottom right, white on a translucent dark box, out of the way of the app's header.
    "Style: Label,Pretendard,28,&H00FFFFFF,&H00FFFFFF,&H40000000,&H40000000,0,0,0,0,100,100,0,0,3,10,0,3,40,40,36,1",
    // Top centre, over the app's video (paused during a run), clear of the progress list.
    "Style: Fast,Pretendard,36,&H00FFFFFF,&H00FFFFFF,&H30000000,&H30000000,1,0,0,0,100,100,0,0,3,14,0,8,40,40,48,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const events = labels.map(
    (l) =>
      `Dialogue: 0,${assTime(l.at)},${assTime(l.until ?? l.at + LABEL_SECONDS)},${l.style ?? "Label"},,0,0,0,,${l.text}`,
  );
  return [...head, ...events, ""].join("\n");
}

/** The rehearsal copy's words: the English line, and its Korean meaning under it. */
export function assRehearsal(cues: Cue[]): string {
  const head = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${SCREEN.width}`,
    `PlayResY: ${SCREEN.height}`,
    "WrapStyle: 0",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    // Bottom centre on an opaque box, so the words read over any screen.
    "Style: En,Pretendard,44,&H00FFFFFF,&H00FFFFFF,&H20101010,&H20101010,1,0,0,0,100,100,0,0,3,14,0,2,160,160,118,1",
    "Style: Ko,Pretendard,34,&H00D8D8D8,&H00D8D8D8,&H20101010,&H20101010,0,0,0,0,100,100,0,0,3,12,0,2,160,160,48,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const events = (["en", "ko"] as const).flatMap((lang) =>
    cues
      .flatMap((c) => split(c, lang))
      .map(
        (p) =>
          `Dialogue: 0,${assTime(p.from)},${assTime(p.to)},${lang === "en" ? "En" : "Ko"},,0,0,0,,${p.text}`,
      ),
  );
  return [...head, ...events, ""].join("\n");
}
