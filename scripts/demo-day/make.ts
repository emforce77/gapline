/**
 * Demo-day film and script: `npm run demo-day -- <step>`.
 *
 * - `record [--fresh] [--only id,id] [--dry]`: the app chapters from the live service (record.ts)
 * - `build <rec dir> [<rec dir> …]`: the film, its subtitles, timeline and check note (build.ts)
 * - `script [--timeline <film dir>/timeline.json]`: docs/DEMO-DAY.md from talk.ts (script-doc.ts)
 */
import { recordFilm } from "./record";

async function main(): Promise<void> {
  const [step, ...rest] = process.argv.slice(2);
  if (step === "record") return recordFilm(rest);
  if (step === "build") return (await import("./build")).buildFilm(rest);
  if (step === "script") return (await import("./script-doc")).writeScript(rest);
  throw new Error("Usage: npm run demo-day -- record|build|script [options]");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
