/**
 * A real screen with real sound for the demo-day recording: a virtual X display (Xvfb), a private
 * PulseAudio null sink, a headed Chrome in kiosk mode on that display playing into the sink, and an
 * FFmpeg capture of both (x11grab for the picture, `parec` piped in for the sound).
 *
 * Nothing is composited afterwards: what the video shows and plays is what the browser did. The two
 * capture clocks start a few tens of milliseconds apart, so every take begins with a sync marker
 * (`marker.ts`) whose flash and beep `build.ts` finds in the picture and the sound.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { rmSync } from "node:fs";
import { chromium, type BrowserContext } from "playwright-core";

/** Picture size of the virtual display and the film. */
export const SCREEN = { width: 1920, height: 1080 } as const;
/** Chrome renders at 1.5×, so the app sees a 1280×720 CSS viewport: text stays legible in 1080p. */
export const DEVICE_SCALE = 1.5;
export const FPS = 30;
export const SAMPLE_RATE = 48_000;
/** A display number the machine's other sessions do not use (checked against /tmp/.X11-unix). */
const DISPLAY = ":731";
const SINK = "gapline_demo_day";
const CHROME = "/usr/bin/google-chrome";

export interface Screen {
  /** The kiosk window's context; `context.pages()[0]` is the kiosk window. */
  context: BrowserContext;
  /** Starts capturing to `file` (Matroska, lossless PCM sound); resolves once FFmpeg runs. */
  record(file: string): Promise<Take>;
  close(): Promise<void>;
}

export interface Take {
  /** Wall-clock ms when the capture was asked to start (both processes spawned). */
  startedAt: number;
  stop(): Promise<void>;
}

function ffmpegPath(): string {
  const path = process.env.FFMPEG_PATH;
  if (!path) throw new Error("FFMPEG_PATH is not set (.env.local)");
  return path;
}

function waitForX(display: string): Promise<void> {
  const socket = `/tmp/.X11-unix/X${display.slice(1)}`;
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 10_000;
    const poll = () => {
      if (existsSync(socket)) return resolve();
      if (Date.now() > deadline) return reject(new Error(`Xvfb did not start on ${display}`));
      setTimeout(poll, 100);
    };
    poll();
  });
}

function loadSink(): string {
  const loaded = spawnSync("pactl", [
    "load-module",
    "module-null-sink",
    `sink_name=${SINK}`,
    `rate=${SAMPLE_RATE}`,
    "channels=2",
    `sink_properties=device.description=${SINK}`,
  ]);
  if (loaded.status !== 0) throw new Error(`pactl load-module failed: ${loaded.stderr}`);
  return loaded.stdout.toString().trim();
}

/**
 * Opens the display, the sink and Chrome with the profile in `profile` (its cookies are the app's
 * visitor identity). `locale` sets the browser language the app reads.
 */
export async function openScreen(profile: string, locale = "en-US"): Promise<Screen> {
  if (existsSync(`/tmp/.X11-unix/X${DISPLAY.slice(1)}`))
    throw new Error(`Display ${DISPLAY} is already in use`);
  const xvfb = spawn(
    "Xvfb",
    [DISPLAY, "-screen", "0", `${SCREEN.width}x${SCREEN.height}x24`, "-nolisten", "tcp"],
    { stdio: "ignore" },
  );
  await waitForX(DISPLAY);
  const sinkModule = loadSink();
  // A persistent context's first window is the one Chrome opened with --kiosk; pages a normal
  // context creates open in new, windowed windows. Window sizes are in device-independent pixels.
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME,
    headless: false,
    viewport: null,
    locale,
    acceptDownloads: true,
    // Playwright mutes Chrome by default; the recording needs the sound.
    ignoreDefaultArgs: ["--mute-audio", "--enable-automation"],
    args: [
      "--kiosk",
      "--window-position=0,0",
      `--window-size=${SCREEN.width / DEVICE_SCALE},${SCREEN.height / DEVICE_SCALE}`,
      `--force-device-scale-factor=${DEVICE_SCALE}`,
      "--autoplay-policy=no-user-gesture-required",
      "--disable-features=Translate,MediaRouter",
      "--no-first-run",
      "--hide-scrollbars",
      `--lang=${locale}`,
    ],
    env: { ...process.env, DISPLAY, PULSE_SINK: SINK },
  });
  return {
    context,
    record: (file) => startTake(file),
    async close() {
      await context.close();
      spawnSync("pactl", ["unload-module", sinkModule]);
      xvfb.kill("SIGTERM");
    },
  };
}

function startTake(file: string): Promise<Take> {
  const ffmpeg = ffmpegPath();
  // Raw PCM needs no probing; FFmpeg's default 5 s of analysis held back every frame until it
  // finished (the first probe's picture jumped from 0 to 5.63 s, 2026-11-28).
  // The sound comes through a FIFO so FFmpeg's stdin stays free for "q", its clean stop: a signal
  // made it abandon the file's trailer (measured on the first probe, 2026-11-28).
  const fifo = `${file}.pcm.fifo`;
  rmSync(fifo, { force: true });
  const made = spawnSync("mkfifo", [fifo]);
  if (made.status !== 0) throw new Error(`mkfifo ${fifo} failed`);
  // prettier-ignore
  const args = [
    "-hide_banner", "-loglevel", "error", "-y",
    "-thread_queue_size", "1024", "-f", "x11grab", "-framerate", String(FPS), "-draw_mouse", "0",
    "-video_size", `${SCREEN.width}x${SCREEN.height}`, "-i", `${DISPLAY}.0`,
    "-thread_queue_size", "1024", "-probesize", "32", "-analyzeduration", "0", "-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", "2", "-i", fifo,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p",
    "-c:a", "pcm_s16le", "-f", "matroska", file,
  ];
  const capture: ChildProcess = spawn(ffmpeg, args, { stdio: ["pipe", "inherit", "inherit"] });
  const parec = spawn(
    "parec",
    [
      "-d",
      `${SINK}.monitor`,
      "--format=s16le",
      `--rate=${SAMPLE_RATE}`,
      "--channels=2",
      "--raw",
      fifo,
    ],
    { stdio: ["ignore", "inherit", "inherit"] },
  );
  const startedAt = Date.now();
  const exited = new Promise<number | null>((resolve) => capture.on("exit", resolve));
  return new Promise((resolve, reject) => {
    capture.on("error", reject);
    // x11grab opens within a few hundred ms; the marker that follows is what the build aligns on.
    setTimeout(() => {
      if (capture.exitCode !== null) return reject(new Error(`FFmpeg exited ${capture.exitCode}`));
      resolve({
        startedAt,
        async stop() {
          capture.stdin!.write("q");
          const code = await exited;
          parec.kill("SIGTERM");
          rmSync(fifo, { force: true });
          if (code !== 0) throw new Error(`FFmpeg capture of ${file} exited ${code}`);
        },
      });
    }, 1500);
  });
}
