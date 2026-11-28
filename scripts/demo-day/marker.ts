/**
 * The sync marker each take starts with: a short video that is black, then white for
 * MARKER_FLASH_FRAMES frames with a 1 kHz beep starting on the same frame, then black again. It is
 * played over the current page by Chrome's own video pipeline, like the film clips that follow, so
 * the offset the build measures between the flash and the beep is the offset the capture added.
 *
 * The page's security policy allows `blob:` media, so the marker plays from a blob URL in a fixed
 * overlay and the page underneath keeps its state.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Page } from "playwright-core";
import { FPS, SAMPLE_RATE } from "./screen";

/** Where in the marker video the flash and the beep start. */
export const MARKER_AT_SECONDS = 1;
export const MARKER_FLASH_FRAMES = 3;
const MARKER_SECONDS = 2;
const MARKER_FILE = resolve("runtime/demo-day/marker/marker.mp4");

/** Writes marker.mp4 once; it is deterministic. */
function ensureMarker(): Buffer {
  if (!existsSync(MARKER_FILE)) {
    mkdirSync(resolve(MARKER_FILE, ".."), { recursive: true });
    const flashEnd = MARKER_AT_SECONDS + MARKER_FLASH_FRAMES / FPS;
    const beepEnd = MARKER_AT_SECONDS + 0.1;
    // prettier-ignore
    const args = [
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "lavfi", "-i", `color=c=black:s=640x360:r=${FPS}:d=${MARKER_SECONDS}`,
      "-f", "lavfi", "-i", `sine=frequency=1000:sample_rate=${SAMPLE_RATE}:duration=${MARKER_SECONDS}`,
      "-filter_complex",
      `[0:v]drawbox=x=0:y=0:w=iw:h=ih:color=white:t=fill:enable='between(t,${MARKER_AT_SECONDS},${flashEnd - 0.001})'[v];` +
        `[1:a]volume=enable='not(between(t,${MARKER_AT_SECONDS},${beepEnd}))':volume=0,volume=0.5[a]`,
      "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
      MARKER_FILE,
    ];
    const made = spawnSync(process.env.FFMPEG_PATH ?? "ffmpeg", args, { stdio: "inherit" });
    if (made.status !== 0) throw new Error("Could not build the sync marker video");
  }
  return readFileSync(join(MARKER_FILE));
}

/**
 * Plays the marker full screen over the current page and removes it. Returns the wall-clock time
 * (ms) at which the flash was due on screen, from the overlay video's own 'playing' event.
 */
export async function playMarker(page: Page): Promise<number> {
  const base64 = ensureMarker().toString("base64");
  return page.evaluate(
    async ([data, at]) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
      const video = document.createElement("video");
      Object.assign(video.style, {
        position: "fixed",
        inset: "0",
        width: "100vw",
        height: "100vh",
        objectFit: "fill",
        zIndex: "2147483646",
        background: "#000",
      });
      video.src = url;
      video.playsInline = true;
      document.documentElement.appendChild(video);
      await new Promise<void>((done) => {
        if (video.readyState >= 3) return done();
        video.addEventListener("canplaythrough", () => done(), { once: true });
      });
      const playing = new Promise<number>((done) =>
        video.addEventListener(
          "playing",
          () => done(Date.now() + (at - video.currentTime) * 1000),
          { once: true },
        ),
      );
      await video.play();
      const flashWall = await playing;
      await new Promise<void>((done) =>
        video.addEventListener("ended", () => done(), { once: true }),
      );
      video.remove();
      URL.revokeObjectURL(url);
      return flashWall;
    },
    [base64, MARKER_AT_SECONDS] as const,
  );
}
