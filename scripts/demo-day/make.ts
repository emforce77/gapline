/**
 * Demo-day film and script: `npm run demo-day -- <step>`.
 *
 * - `record [--fresh] [--only id,id] [--dry]`: the app chapters from the live service (record.ts)
 * - `build <rec dir> [<rec dir> …]`: the film, its subtitles, timeline and check note (build.ts)
 * - `script [--timeline <film dir>/timeline.json]`: docs/DEMO-DAY.md from talk.ts (script-doc.ts)
 * - `slideshow <film dir>`: the film as an offline HTML deck the presenter steps through (slideshow.ts)
 * - `voice <sample> [--redo key.i,…]`: every line in the presenter's cloned voice (film-voice.ts)
 * - `voice-film <film dir>`: the rehearsal copy with that voice in it (film-voice.ts)
 */
import { recordFilm } from "./record";

async function main(): Promise<void> {
  const [step, ...rest] = process.argv.slice(2);
  if (step === "record") return recordFilm(rest);
  if (step === "build") return (await import("./build")).buildFilm(rest);
  if (step === "script") return (await import("./script-doc")).writeScript(rest);
  if (step === "slideshow") return (await import("./slideshow")).buildSlideshow(rest);
  if (step === "voice") return (await import("./film-voice")).voiceTalk(rest);
  if (step === "voice-film") return (await import("./film-voice")).voiceFilm(rest);
  throw new Error(
    "Usage: npm run demo-day -- record|build|script|slideshow|voice|voice-film [options]",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
