/**
 * The presenter steps through the talk instead of keeping pace with one film (owner, 2026-12-01):
 * a page per chapter, each app chapter its own clip that holds its last frame until the next key.
 * Clips are cut from the presentation film, so labels, fast-forwards and sound are the film's.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { END_CARD, deckStill } from "./build";
import { capturedFps, ffmpeg, streamSeconds } from "./film-media";
import { FPS } from "./screen";
import { TALK } from "./talk";

const OUT = "slideshow";
const PAGE = "gapline-demo-day.html";
const FULL_FILM = "gapline-demo-day-full-film.mp4";
/** The folder as one file: Orca downloads files, not folders (owner, 2026-12-01). */
const ZIP = "gapline-demo-day-slideshow.zip";

export const slideshowPage = (filmDir: string) => join(filmDir, OUT, PAGE);
const COVER_PAGE = 1;
/** A chapter boundary falls between frames; ending half a frame early keeps the next chapter out. */
const CUT_MARGIN_SECONDS = 0.5 / FPS;
const MAX_CLIP_DRIFT_SECONDS = 1 / FPS;
// prettier-ignore
const CLIP_ENCODE = ["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"];

interface FilmTimeline {
  film: string;
  duration: number;
  talkEnd: number;
  chapters: { id: string; at: number }[];
}

interface Page {
  label: string;
  kind: "image" | "video";
  /** Path inside the slideshow folder. */
  src: string;
  expected?: number;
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
  const pages: Page[] = [{ label: "Cover", kind: "image", src: still(COVER_PAGE) }];
  for (const [i, chapter] of TALK.entries()) {
    const start = timeline.chapters.find((c) => c.id === chapter.id)?.at;
    if (start === undefined) throw new Error(`${chapter.id} is not in ${dir}/timeline.json`);
    const end = timeline.chapters[i + 1]?.at ?? timeline.talkEnd;
    const label = `${i + 1}/${TALK.length} · ${chapter.title}`;
    if (chapter.screen.kind === "slide") {
      pages.push({ label, kind: "image", src: still(chapter.screen.page) });
      continue;
    }
    const src = `media/${String(i + 1).padStart(2, "0")}-${chapter.id}.mp4`;
    const expected = end - start - CUT_MARGIN_SECONDS;
    ffmpeg(
      // prettier-ignore
      ["-ss", start.toFixed(4), "-i", timeline.film, "-t", expected.toFixed(4), ...CLIP_ENCODE, join(out, src)],
      `Cutting ${chapter.id}`,
    );
    pages.push({ label, kind: "video", src, expected });
  }
  pages.push({ label: "Thank you", kind: "image", src: still(END_CARD.page) });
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
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Gapline · Demo Day</title>
<link rel="icon" href="data:,">
<style>
:root { --stage: #000; --ink: #f4f1ea; --muted: rgba(244, 241, 234, 0.6); --panel: rgba(12, 12, 14, 0.92); --accent: #f1b54b; }
html, body { margin: 0; height: 100%; background: var(--stage); overflow: hidden; }
body { color: var(--ink); font: 20px/1.5 "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif; }
body.idle, body.idle * { cursor: none; }
.slide { position: fixed; inset: 0; display: none; }
.slide.on { display: block; }
.slide > img, .slide > video { display: block; width: 100%; height: 100%; object-fit: contain; background: var(--stage); }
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
<div class="progress"></div>
<aside class="help" hidden>
<h2></h2>
<dl>
<dt>→ · PageDown · Enter</dt><dd>영상이면 재생, 재생 중이거나 끝났으면 다음 장 (클리커 '다음')</dd>
<dt>↓</dt><dd>재생하지 않고 다음 장</dd>
<dt>← · ↑ · PageUp</dt><dd>이전 장 (영상은 멈춘 자리 그대로)</dd>
<dt>Space · K</dt><dd>영상 멈춤 · 재생</dd>
<dt>R</dt><dd>지금 영상을 처음으로</dd>
<dt>F · F5</dt><dd>전체 화면</dd>
<dt>Home · End</dt><dd>처음 · 끝</dd>
<dt>H · ?</dt><dd>이 도움말</dd>
</dl>
</aside>
<script>
"use strict";
const slides = [...document.querySelectorAll(".slide")];
const progress = document.querySelector(".progress");
const help = document.querySelector(".help");
let at = 0;

const videoOf = (i) => slides[i].querySelector("video");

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
  const video = videoOf(at);
  if (video && video.paused && !video.ended) video.play();
  else show(at + 1);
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

function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
}

// e.code, not e.key: a Korean input mode turns F, K, R and H into 한글 letters.
const KEYS = {
  ArrowRight: forward, PageDown: forward, Enter: forward, NumpadEnter: forward,
  ArrowDown: () => show(at + 1),
  ArrowLeft: () => show(at - 1), ArrowUp: () => show(at - 1), PageUp: () => show(at - 1),
  Space: toggle, KeyK: toggle,
  KeyR: rewind,
  KeyF: fullscreen, F5: fullscreen,
  Home: () => show(0), End: () => show(slides.length - 1),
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

(function draw() {
  const video = videoOf(at);
  const started = video && video.currentTime > 0;
  progress.classList.toggle("on", Boolean(started));
  if (started) progress.style.transform = "scaleX(" + video.currentTime / video.duration + ")";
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
  const check = [
    `# ${OUT}/${PAGE} — check (${new Date().toISOString().slice(0, 10)})`,
    "",
    `- [${pages.length === TALK.length + 2 ? "x" : " "}] 장: ${pages.length} (표지 + 챕터 ${TALK.length} + 끝), 영상 ${clips.length}개, 슬라이드 ${pages.length - clips.length}장`,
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
