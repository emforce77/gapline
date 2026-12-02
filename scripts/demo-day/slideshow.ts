/**
 * The presenter steps through the talk instead of keeping pace with one film (owner, 2026-12-01):
 * a page per chapter, each app chapter its own clip that holds its last frame until the next key.
 * Clips are cut from the presentation film, so labels, fast-forwards and sound are the film's.
 * Captions carry the spoken line for listeners whose first language is not English, and double as
 * the presenter's prompt (owner, 2026-12-02): on a clip they follow the film's beat times, on a
 * slide each → shows the next line.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { END_CARD, deckStill } from "./build";
import { capturedFps, ffmpeg, streamSeconds } from "./film-media";
import { cueParts, sentences } from "./film-text";
import { FPS } from "./screen";
import { TALK } from "./talk";

const OUT = "slideshow";
const PAGE = "gapline-demo-day.html";
const FULL_FILM = "gapline-demo-day-full-film.mp4";
/** The folder as one file: Orca downloads files, not folders (owner, 2026-12-01). */
const ZIP = "gapline-demo-day-slideshow.zip";

export const slideshowPage = (filmDir: string) => join(filmDir, OUT, PAGE);
/** A chapter boundary falls between frames; ending half a frame early keeps the next chapter out. */
const CUT_MARGIN_SECONDS = 0.5 / FPS;
const MAX_CLIP_DRIFT_SECONDS = 1 / FPS;
/** build.ts ends each subtitle this long before the next beat. */
const CUE_GAP_SECONDS = 0.15;
/** About two caption lines at the page's caption size. */
const MAX_CAPTION_WORDS = 24;
// prettier-ignore
const CLIP_ENCODE = ["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"];

interface FilmTimeline {
  film: string;
  duration: number;
  talkEnd: number;
  chapters: { id: string; at: number }[];
  beats: { chapter: string; index: number; at: number }[];
}

interface Caption {
  /** Clip seconds. */
  from: number;
  to: number;
  text: string;
}

interface Page {
  label: string;
  kind: "image" | "video";
  /** Path inside the slideshow folder. */
  src: string;
  expected?: number;
  /** A slide's lines, one per → (empty for the end card). */
  steps: string[];
  /** A clip's lines at their times in the clip. */
  cues: Caption[];
}

export async function buildSlideshow(argv: string[]): Promise<void> {
  const dir = argv[0];
  if (!dir) throw new Error("Usage: slideshow <film dir>");
  const timeline = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")) as FilmTimeline;
  const out = join(dir, OUT);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "media"), { recursive: true });

  const still = (page: number): string => {
    const src = `media/deck-${String(page).padStart(2, "0")}.png`;
    copyFileSync(deckStill(page), join(out, src));
    return src;
  };
  const pages: Page[] = [];
  for (const [i, chapter] of TALK.entries()) {
    if (timeline.chapters[i]?.id !== chapter.id)
      throw new Error(`${dir}/timeline.json is from an older talk.ts: rebuild the film`);
    const start = timeline.chapters[i].at;
    const end = timeline.chapters[i + 1]?.at ?? timeline.talkEnd;
    const label = `${i + 1}/${TALK.length} · ${chapter.title}`;
    if (chapter.screen.kind === "slide") {
      const steps = chapter.beats.flatMap((b) => (b.say ? [b.say] : []));
      pages.push({ label, kind: "image", src: still(chapter.screen.page), steps, cues: [] });
      continue;
    }
    const beatAt = (index: number) =>
      timeline.beats.find((b) => b.chapter === chapter.id && b.index === index)?.at;
    const cues = chapter.beats.flatMap((beat, index) => {
      const at = beatAt(index);
      if (at === undefined) throw new Error(`${chapter.id} beat ${index} is not in the timeline`);
      if (!beat.say) return [];
      const to = (beatAt(index + 1) ?? end) - CUE_GAP_SECONDS;
      return cueParts({ from: at - start, to: to - start, en: beat.say, ko: "" }, "en");
    });
    const src = `media/${String(i + 1).padStart(2, "0")}-${chapter.id}.mp4`;
    const expected = end - start - CUT_MARGIN_SECONDS;
    ffmpeg(
      // prettier-ignore
      ["-ss", start.toFixed(4), "-i", timeline.film, "-t", expected.toFixed(4), ...CLIP_ENCODE, join(out, src)],
      `Cutting ${chapter.id}`,
    );
    pages.push({ label, kind: "video", src, expected, steps: [], cues });
  }
  pages.push({ label: "Thank you", kind: "image", src: still(END_CARD.page), steps: [], cues: [] });
  copyFileSync(timeline.film, join(out, FULL_FILM));
  writeFileSync(slideshowPage(dir), slideshowHtml(pages));
  rmSync(join(dir, ZIP), { force: true });
  const zipped = spawnSync("zip", ["-r", "-q", "-X", ZIP, OUT], { cwd: dir, encoding: "utf8" });
  if (zipped.status !== 0) throw new Error(`Zipping ${out} failed: ${zipped.stderr}`);
  writeSlideshowCheck(dir, out, timeline, pages);
}

function slideshowHtml(pages: Page[]): string {
  const sections = pages
    .map((p, i) => {
      const label = `${String(i + 1).padStart(2, "0")} ${p.label}`;
      const media =
        p.kind === "video"
          ? `<video src="${p.src}" preload="auto" playsinline></video><p class="error" hidden></p>`
          : `<img src="${p.src}" alt="${p.label}">`;
      return `<section class="slide" data-label="${label}" data-title="${p.label}">${media}</section>`;
    })
    .join("\n");
  const captions = JSON.stringify(pages.map((p) => ({ steps: p.steps, cues: p.cues })));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Gapline · Demo Day</title>
<link rel="icon" href="data:,">
<style>
:root { --stage: #000; --ink: #f4f1ea; --muted: rgba(244, 241, 234, 0.6); --panel: rgba(12, 12, 14, 0.92); --accent: #f1b54b;
  --cap: clamp(16px, 2.2vw, 56px); --band: calc(var(--cap) * 3.5); }
body.nocap { --band: 0px; }
html, body { margin: 0; height: 100%; background: var(--stage); overflow: hidden; }
body { color: var(--ink); font: 20px/1.5 "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif; }
body.idle, body.idle * { cursor: none; }
.slide { position: fixed; inset: 0 0 var(--band) 0; display: none; }
.slide.on { display: block; }
.slide > img, .slide > video { display: block; width: 100%; height: 100%; object-fit: contain; background: var(--stage); }
.caption { position: fixed; left: 0; right: 0; bottom: 0; height: var(--band); display: flex; align-items: center; justify-content: center; }
.caption p { margin: 0; max-width: 92vw; font: 500 var(--cap)/1.3 system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  text-align: center; text-wrap: balance; }
body.nocap .caption { display: none; }
.error { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); margin: 0; max-width: 34em;
  padding: 1.2em 1.5em; background: var(--panel); border: 1px solid var(--accent); border-radius: 6px; text-wrap: pretty; }
.progress { position: fixed; left: 0; bottom: 0; height: 3px; width: 100%; transform-origin: left; transform: scaleX(0);
  background: var(--accent); opacity: 0; transition: opacity 0.3s; }
.progress.on { opacity: 0.6; }
.help { position: fixed; top: 24px; left: 24px; margin: 0; padding: 20px 26px; background: var(--panel); border-radius: 6px; }
.help h2 { margin: 0 0 12px; font-size: 20px; font-weight: 600; color: var(--accent); }
.help dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 22px; margin: 0; }
.help dt { color: var(--muted); }
.help dd { margin: 0; }
</style>
</head>
<body>
${sections}
<div class="caption"><p></p></div>
<div class="progress"></div>
<aside class="help" hidden>
<h2></h2>
<dl>
<dt>→ · PageDown · Enter</dt><dd>슬라이드는 다음 자막, 마지막 자막이면 다음 장 · 영상은 재생, 재생 중이거나 끝났으면 다음 장 (클리커 '다음')</dd>
<dt>↓</dt><dd>재생하지 않고 다음 장</dd>
<dt>← · ↑ · PageUp</dt><dd>이전 자막 · 이전 장 (영상은 멈춘 자리 그대로)</dd>
<dt>Space · K</dt><dd>영상 멈춤 · 재생</dd>
<dt>R</dt><dd>지금 영상을 처음으로</dd>
<dt>C</dt><dd>자막 끄기 · 켜기</dd>
<dt>F · F5</dt><dd>전체 화면</dd>
<dt>Home · End</dt><dd>처음(영상·자막 모두 처음부터) · 끝</dd>
<dt>H · ?</dt><dd>이 도움말</dd>
</dl>
</aside>
<script>
"use strict";
const CAPTIONS = ${captions.replace(/</g, "\\u003c")};
const slides = [...document.querySelectorAll(".slide")];
const progress = document.querySelector(".progress");
const help = document.querySelector(".help");
const caption = document.querySelector(".caption p");
const step = slides.map(() => 0);
let at = 0;

const videoOf = (i) => slides[i].querySelector("video");
const captionsOn = () => !document.body.classList.contains("nocap");
const moreSteps = () => captionsOn() && step[at] < CAPTIONS[at].steps.length - 1;

function show(i) {
  const next = Math.max(0, Math.min(slides.length - 1, i));
  videoOf(at)?.pause();
  slides[at].classList.remove("on");
  at = next;
  slides[at].classList.add("on");
  help.querySelector("h2").textContent = slides[at].dataset.title;
  history.replaceState(null, "", "#" + (at + 1));
}

function forward() {
  if (moreSteps()) return void step[at]++;
  const video = videoOf(at);
  if (video && video.paused && !video.ended) video.play();
  else show(at + 1);
}

function back() {
  if (captionsOn() && step[at] > 0) return void step[at]--;
  show(at - 1);
}

function toggle() {
  const video = videoOf(at);
  if (!video) return;
  if (video.paused || video.ended) video.play();
  else video.pause();
}

function rewind() {
  const video = videoOf(at);
  if (!video) return;
  video.pause();
  video.currentTime = 0;
}

// A rehearsal leaves every clip ended, and → on an ended clip moves on instead of playing it.
function restart() {
  for (const video of document.querySelectorAll("video")) {
    video.pause();
    video.currentTime = 0;
  }
  step.fill(0);
  show(0);
}

function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
}

// e.code, not e.key: a Korean input mode turns F, K, R and H into 한글 letters.
const KEYS = {
  ArrowRight: forward, PageDown: forward, Enter: forward, NumpadEnter: forward,
  ArrowDown: () => show(at + 1),
  ArrowLeft: back, ArrowUp: back, PageUp: back,
  Space: toggle, KeyK: toggle,
  KeyR: rewind,
  KeyC: () => document.body.classList.toggle("nocap"),
  KeyF: fullscreen, F5: fullscreen,
  Home: restart, End: () => show(slides.length - 1),
  KeyH: () => (help.hidden = !help.hidden), Slash: () => (help.hidden = !help.hidden),
};
addEventListener("keydown", (e) => {
  const act = KEYS[e.code];
  if (!act || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  act();
});

for (const video of document.querySelectorAll("video")) {
  video.addEventListener("error", () => {
    const note = video.nextElementSibling;
    note.textContent = video.getAttribute("src") + " 을(를) 재생할 수 없습니다. 같은 폴더의 ${FULL_FILM} 을 VLC로 여세요.";
    note.hidden = false;
  });
}

let idle;
addEventListener("mousemove", () => {
  document.body.classList.remove("idle");
  clearTimeout(idle);
  idle = setTimeout(() => document.body.classList.add("idle"), 1500);
});

function captionNow() {
  const page = CAPTIONS[at];
  if (page.steps.length) return page.steps[step[at]];
  const video = videoOf(at);
  if (!video) return "";
  const t = video.currentTime;
  return page.cues.find((c) => c.from <= t && t < c.to)?.text ?? "";
}

(function draw() {
  const video = videoOf(at);
  const started = video && video.currentTime > 0;
  progress.classList.toggle("on", Boolean(started));
  if (started) progress.style.transform = "scaleX(" + video.currentTime / video.duration + ")";
  const text = captionNow();
  if (caption.textContent !== text) caption.textContent = text;
  requestAnimationFrame(draw);
})();

const asked = Number(location.hash.slice(1));
slides[0].classList.add("on");
show(Number.isInteger(asked) && asked > 0 ? asked - 1 : 0);
</script>
</body>
</html>
`;
}

function writeSlideshowCheck(
  dir: string,
  out: string,
  timeline: FilmTimeline,
  pages: Page[],
): void {
  const clips = pages.filter((p) => p.kind === "video");
  const rows = clips.map((p) => {
    const file = join(out, p.src);
    const seconds = streamSeconds(file);
    const fps = capturedFps(file);
    const drift = seconds.video - p.expected!;
    const ok = Math.abs(drift) <= MAX_CLIP_DRIFT_SECONDS && Math.abs(fps - FPS) <= 0.1;
    return { p, seconds, fps, drift, ok };
  });
  const clipSeconds = rows.reduce((s, r) => s + r.seconds.video, 0);
  const appSeconds = TALK.filter((c) => c.screen.kind === "app").reduce((s, c) => {
    const i = timeline.chapters.findIndex((x) => x.id === c.id);
    return s + (timeline.chapters[i + 1]?.at ?? timeline.talkEnd) - timeline.chapters[i].at;
  }, 0);
  const appBeats = TALK.filter((c) => c.screen.kind === "app").flatMap((c) => c.beats);
  const spokenSentences = appBeats.reduce((n, b) => n + (b.say ? sentences(b.say).length : 0), 0);
  const cues = clips.flatMap((p) => p.cues);
  const steps = pages.flatMap((p) => p.steps);
  const slideLines = TALK.filter((c) => c.screen.kind === "slide").flatMap((c) =>
    c.beats.filter((b) => b.say),
  ).length;
  const longest = [...steps, ...cues.map((c) => c.text)].reduce(
    (best, text) => (text.split(/\s+/).length > best.split(/\s+/).length ? text : best),
    "",
  );
  const longestWords = longest.split(/\s+/).length;
  const cuesInClip = clips.every((p) => p.cues.every((c) => c.from >= 0 && c.to <= p.expected!));
  const check = [
    `# ${OUT}/${PAGE} — check (${new Date().toISOString().slice(0, 10)})`,
    "",
    `- [${pages.length === TALK.length + 1 ? "x" : " "}] 장: ${pages.length} (챕터 ${TALK.length} + 끝), 영상 ${clips.length}개, 슬라이드 ${pages.length - clips.length}장`,
    `- [${cues.length === spokenSentences && steps.length === slideLines ? "x" : " "}] 자막: 영상 ${cues.length}개 (앱 챕터 문장 ${spokenSentences}개), 슬라이드 ${steps.length}개 (슬라이드 대사 ${slideLines}개)`,
    `- [${cuesInClip ? "x" : " "}] 영상 자막 시각이 모두 그 장 영상 길이 안`,
    `- [${longestWords <= MAX_CAPTION_WORDS ? "x" : " "}] 가장 긴 자막 ${longestWords}단어 (두 줄 기준 ${MAX_CAPTION_WORDS}단어): “${longest}”`,
    `- [${rows.every((r) => r.ok) ? "x" : " "}] 영상 길이·화면: 각 챕터 길이와 차이 ${MAX_CLIP_DRIFT_SECONDS.toFixed(3)} s 이내, ${FPS} fps`,
    `- [${Math.abs(clipSeconds - appSeconds) <= rows.length * (MAX_CLIP_DRIFT_SECONDS + CUT_MARGIN_SECONDS) ? "x" : " "}] 합계: 영상 ${clipSeconds.toFixed(1)} s, 발표 영상의 앱 챕터 ${appSeconds.toFixed(1)} s`,
    `- 원본: ${relative(process.cwd(), timeline.film)} (${timeline.duration.toFixed(1)} s), 백업으로 같은 폴더에 ${FULL_FILM}`,
    `- 한 파일: ${ZIP} (${(statSync(join(dir, ZIP)).size / 1e6).toFixed(1)} MB), 풀면 ${OUT}/ 폴더 그대로`,
    "",
    "| 장 | 영상 | 길이 (기대) | 소리 | fps |",
    "|---|---|---|---|---|",
    ...rows.map(
      (r) =>
        `| ${r.p.label} | ${basename(r.p.src)} | ${r.seconds.video.toFixed(2)} s (${r.p.expected!.toFixed(2)}) | ${r.seconds.audio.toFixed(2)} s | ${r.fps.toFixed(1)} |`,
    ),
    "",
  ].join("\n");
  writeFileSync(join(dir, "gapline-demo-day-slideshow_check.md"), check);
  console.log(check);
  console.log(`slideshow: ${join(out, PAGE)}`);
}
