/**
 *   npm run demo -- <en|ko> [record|build|all]
 *
 * record drives Chrome at DEMO_BASE_URL and never starts a paid run or edit (blocked; the recording
 * fails). build fails when an excerpt is heard >40 ms off or the sound ends before the picture.
 */
import { join } from "node:path";
import type { Language } from "../../src/lib/pipeline/schemas";
import { OUT } from "./config";
import { buildStoryboard } from "./storyboard";

const STEPS = ["record", "build"] as const;
type Step = (typeof STEPS)[number];

async function main(): Promise<void> {
  const lang = process.argv[2] as Language;
  const step = (process.argv[3] ?? "all") as Step | "all";
  if (lang !== "ko" && lang !== "en") throw new Error("usage: make-demo <en|ko> [record|build]");
  if (step !== "all" && !STEPS.includes(step)) throw new Error(`unknown step ${step}`);
  const run = (s: Step) => step === "all" || step === s;
  const outDir = join(OUT, lang);
  const recDir = join(outDir, "rec");
  const scenes = buildStoryboard();
  const started = Date.now();

  if (run("record")) {
    const { recordApp } = await import("./record");
    await recordApp({ scenes, lang, outDir: recDir });
  }
  if (run("build")) {
    const { buildFilm } = await import("./build");
    const out = await buildFilm({ lang, scenes, recDir, outDir });
    console.log(`demo: ${out}`);
  }
  console.log(`demo ${lang} ${step}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
