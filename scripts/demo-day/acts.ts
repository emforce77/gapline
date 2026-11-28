/**
 * What each beat of the talk does on screen (`Act` in talk.ts), on the live service, the way a
 * presenter would: through the app's own buttons, timeline and editor. Only three acts can spend
 * money (Generate, and the two edit submissions); record.ts counts them against its cap.
 */
import type { Locator, Page } from "playwright-core";
import type { Act } from "./talk";
import { bringIntoView, clickOn, moveTo, pointAt } from "./cursor";

export const BASE = "https://scene-ad-117546381357.asia-northeast3.run.app";
export const SAMPLE_PATH = "/p/tos-opening";
/** The upload: Tears of Steel 3:31–3:56, cut by prepare-clip (record.ts). */
export const CLIP_FILE = "runtime/demo-day/clip/tears-of-steel-lab-25s.mp4";
/** Where the sample's rocket listen starts: a breath before Line 1 at 11.2 s. */
const ROCKET_FROM_SECONDS = 10.6;
/** The dome shot in the upload, where the producer's edit goes (clip seconds). */
const DOME = { from: 4, to: 12 } as const;

/** The producer's words for the dome shot: first too long for its silence, then one that fits. */
export const EDIT_LONG =
  "Inside a dome of glowing panels, the man in the red shirt throws his arms wide as the laboratory melts away into a sunlit street.";
export const EDIT_SHORT = "Inside a dome of light, a man in red spreads his arms.";

export interface ActState {
  /** The upload's workspace URL, once the upload has been answered. */
  uploadUrl?: string;
  /** Text of the edit's refusal, as shown. */
  refusal?: string;
  paidCalls: number;
}

/** Long waits inside an act, so the build can shorten them with a label. */
export interface WaitMark {
  from: number;
  to: number;
  what: string;
}

type ActFn = (page: Page, state: ActState, waits: WaitMark[]) => Promise<void>;

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

async function waitLong(what: string, waits: WaitMark[], run: () => Promise<unknown>) {
  const from = Date.now();
  await run();
  const to = Date.now();
  if (to - from > 3000) waits.push({ from, to, what });
}

/** Clicks the seek bar at `seconds` and then sets the exact time (the bar is a native range). */
async function seekTo(page: Page, seconds: number): Promise<void> {
  const slider = page.getByRole("slider", { name: "Playback position" });
  await bringIntoView(slider);
  const box = (await slider.boundingBox())!;
  const duration = await page.evaluate(() => document.querySelector("video")!.duration);
  const x = box.x + 8 + ((box.width - 16) * seconds) / duration;
  await moveTo(page, x, box.y + box.height / 2);
  await page.mouse.click(x, box.y + box.height / 2);
  await page.evaluate((s) => {
    document.querySelector("video")!.currentTime = s;
  }, seconds);
  await page.waitForTimeout(300);
}

/** Starts of the narration lines on the timeline, from their accessible labels. */
async function lineStarts(page: Page): Promise<{ label: string; start: number }[]> {
  const labels = await page
    .locator('[aria-label^="Line "]')
    .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""));
  return labels
    .map((label) => {
      const m = /^Line \d+, (\d+):(\d+(?:\.\d+)?),/.exec(label);
      return m ? { label, start: Number(m[1]) * 60 + Number(m[2]) } : null;
    })
    .filter((v): v is { label: string; start: number } => v !== null);
}

async function editorField(page: Page): Promise<Locator> {
  const field = page.locator("form.cue-editor textarea").first();
  await field.waitFor({ state: "visible" });
  return field;
}

async function typeInto(field: Locator, text: string): Promise<void> {
  await clickOn(field, 0.3);
  await field.press("ControlOrMeta+a");
  await field.press("Backspace");
  await field.pressSequentially(text, { delay: 28 });
}

/**
 * Opens the upload and waits for its result. A reloaded page only names a run that is still going
 * ("Follow it"); following it streams the stages and shows the result when it ends.
 */
export async function openUploadResult(page: Page, url: string, waits: WaitMark[]): Promise<void> {
  await page.goto(url);
  const voiced = page.getByText(/^lines? voiced$/).first();
  const follow = button(page, "Follow it");
  await Promise.race([voiced.waitFor({ timeout: 60_000 }), follow.waitFor({ timeout: 60_000 })]);
  if (await follow.isVisible()) await clickOn(follow);
  await waitLong("the run finishing", waits, () => voiced.waitFor({ timeout: 900_000 }));
}

export const ACTS: Record<Act, ActFn> = {
  async home(page) {
    if (!page.url().startsWith(BASE + "/") || new URL(page.url()).pathname !== "/")
      await page.goto(BASE + "/");
    await button(page, "Play original").waitFor();
    await moveTo(page, 640, 300);
  },
  async hidePicture(page) {
    await clickOn(page.getByText("Hide picture", { exact: true }));
  },
  async playOriginal(page) {
    await clickOn(button(page, "Play original"));
  },
  async playDescribed(page) {
    await clickOn(button(page, "Play described"));
  },
  async showPicture(page) {
    await clickOn(page.getByText("Hide picture", { exact: true }));
  },
  async openUpload(page) {
    await clickOn(page.getByRole("link", { name: "Try your own clip" }).first());
    await page.waitForTimeout(900);
  },
  async chooseClip(page, state, waits) {
    const choose = button(page, "Choose a video");
    await pointAt(choose);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), choose.click()]);
    await chooser.setFiles(CLIP_FILE);
    await waitLong("the upload being prepared", waits, () =>
      page.waitForURL(/\/p\/u-[a-f0-9]+/, { timeout: 180_000 }),
    );
    await button(page, "Generate").waitFor({ timeout: 60_000 });
    state.uploadUrl = page.url();
  },
  async generate(page, state) {
    const english = page.getByRole("group", { name: "Narration" }).getByRole("button", {
      name: "English",
    });
    if ((await english.getAttribute("aria-pressed")) !== "true") await clickOn(english);
    state.paidCalls += 1;
    await clickOn(button(page, "Generate"));
  },
  async watchStages(page) {
    const stages = page.locator("ol.stages");
    await stages.waitFor({ timeout: 30_000 });
    await pointAt(stages.locator("li").first(), 0.85);
    await page.waitForTimeout(4000);
    await pointAt(stages.locator("li").nth(2), 0.85);
  },
  async openSample(page) {
    await page.goto(BASE + SAMPLE_PATH);
    await button(page, "Play with description").waitFor();
    await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
    await moveTo(page, 420, 250);
  },
  async eyesClosed(page) {
    await clickOn(button(page, "Eyes closed"));
  },
  async playRocket(page) {
    await seekTo(page, ROCKET_FROM_SECONDS);
    await clickOn(button(page, "Play with description"));
  },
  async eyesOpen(page) {
    await page.evaluate(() => document.querySelector("video")!.pause());
    await clickOn(button(page, "Eyes open"));
  },
  async pointTimeline(page) {
    // The rows themselves (picture strip, dialogue, narration lane): the labels are aria-hidden.
    const rows = [".tl-picture", ".tl-track:not(.tl-picture):not(.tl-narration)", ".tl-narration"];
    for (const row of rows) {
      await pointAt(page.locator(row).first(), 0.35);
      await page.waitForTimeout(3600);
    }
  },
  async selectLine2(page) {
    await clickOn(page.locator('[aria-label^="Line 2,"]').first());
    await page.getByText("How this line was made").waitFor();
  },
  async showRejection(page) {
    const rule = page.locator(".ws-inspector").getByText("Reveals too early").first();
    await rule.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "start" }));
    await page.waitForTimeout(800);
    await pointAt(rule, 0.3);
    await page.waitForTimeout(5000);
    await pointAt(
      page
        .locator(".ws-inspector")
        .getByText(/^Korea's broadcast/)
        .first(),
      0.3,
    );
  },
  async showFit(page) {
    const meter = page
      .locator(".ws-inspector")
      .getByText(/^Spoken /)
      .first();
    await meter.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
    await page.waitForTimeout(800);
    await pointAt(meter, 0.5);
  },
  async openScreening(page) {
    await page.goto(BASE + "/screening");
    await page.locator("video").first().waitFor();
    await moveTo(page, 900, 250);
  },
  async playLaunch(page) {
    const video = page.locator("video").first();
    await pointAt(video, 0.5);
    await video.evaluate((v: HTMLVideoElement) => v.play());
  },
  async openLiveRun(page, state, waits) {
    if (!state.uploadUrl) throw new Error("No upload URL: record the upload chapter first");
    await openUploadResult(page, state.uploadUrl, waits);
    await moveTo(page, 420, 250);
  },
  async pointStats(page) {
    const tiles = [/^lines? voiced$/, /^fit their silence$/, /^narration over recognized speech$/];
    for (const tile of tiles) {
      await pointAt(page.getByText(tile).first(), 0.5);
      await page.waitForTimeout(1800);
    }
  },
  async playLive(page) {
    const starts = await lineStarts(page);
    if (starts.length === 0) throw new Error("The upload's result has no line to play");
    await seekTo(page, Math.max(0, starts[0].start - 1.2));
    await clickOn(button(page, "Play with description"));
  },
  async pointFinalCheck(page) {
    await page.evaluate(() => document.querySelector("video")!.pause());
    const heading = page
      .getByRole("heading", { name: /^(Final check|Only part of this clip|No description)/ })
      .first();
    await heading.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "start" }));
    await page.waitForTimeout(800);
    await pointAt(heading, 0.2);
  },
  async selectEditLine(page) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await page.waitForTimeout(600);
    const starts = await lineStarts(page);
    const inDome = starts.find((s) => s.start >= DOME.from && s.start <= DOME.to);
    if (!inDome) throw new Error(`No line in the dome shot: ${starts.map((s) => s.label)}`);
    await clickOn(page.locator(`[aria-label="${inDome.label}"]`));
    await page.getByText("How this line was made").waitFor();
    const open = page.locator(".ws-inspector summary", { hasText: "Edit this line" });
    await clickOn(open, 0.3);
    await editorField(page);
  },
  async typeLong(page) {
    await typeInto(await editorField(page), EDIT_LONG);
  },
  async saveLong(page, state, waits) {
    state.paidCalls += 1;
    await clickOn(button(page, "Review and re-voice"));
    await waitLong("the long line being voiced", waits, () =>
      page
        .getByText(/Spoken, these words/)
        .first()
        .waitFor({ timeout: 180_000 }),
    );
  },
  async pointRefusal(page, state) {
    const refusal = page.getByText(/Spoken, these words/).first();
    state.refusal = await refusal.innerText();
    await pointAt(refusal, 0.4);
  },
  async typeShort(page) {
    await typeInto(await editorField(page), EDIT_SHORT);
  },
  async saveShort(page, state) {
    state.paidCalls += 1;
    await clickOn(button(page, "Review and re-voice"));
  },
  async waitSaved(page, _state, waits) {
    await waitLong("the edit being voiced and reviewed", waits, async () => {
      const saved = page.getByText("Saved as a new result.").first();
      const rejected = page.getByText(/The reviewer rejected these words/).first();
      await Promise.race([
        saved.waitFor({ timeout: 300_000 }),
        rejected.waitFor({ timeout: 300_000 }).then(() => {
          throw new Error("The reviewer rejected the producer's line");
        }),
      ]);
    });
    await pointAt(page.getByText("Saved as a new result.").first(), 0.3);
  },
  async playEdit(page) {
    const play = button(page, "Play from here");
    await clickOn(play);
  },
  async pointDownloads(page) {
    await page.evaluate(() => document.querySelector("video")?.pause());
    // A selected line hides the run's panel, Downloads included.
    const back = button(page, "Back to the run");
    if (await back.isVisible()) await clickOn(back);
    const heading = page.getByRole("heading", { name: "Downloads" });
    await bringIntoView(heading);
    await pointAt(heading, 0.2);
    const links = [
      "Described film (MP4)",
      "Narration stem (WAV)",
      "Text track (WebVTT)",
      "Script and review log (JSON)",
      "Line review report (TXT)",
    ];
    const pauses = [3200, 3600, 2200, 2200, 1000];
    for (const [i, name] of links.entries()) {
      await pointAt(page.getByRole("link", { name }), 0.15);
      await page.waitForTimeout(pauses[i]);
    }
  },
};
