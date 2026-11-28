# scripts/demo-day — the ten-minute Demo Day film and the script spoken over it

## Direction

The Grand Finale (Singapore, 4 December 2026) judges each team at its table for 12 minutes
(10-minute demo, 2-minute Q&A), and the Top 10 again on stage (10 + 5). The owner asked
(2026-11-28) for a full demo that shows the product in real use, not the earlier introduction film,
plus a script to memorize. The team plays this film and talks over it. It must read as one run
made live, with the waiting sped up ("we're making this live now; time is short, so we'll
fast-forward", owner, 2026-11-28), not as a result saved beforehand. This module produces both
from one source:

- **`talk.ts`** — the talk: chapters (app or deck page) of beats, each with the English line, its
  Korean meaning, the on-screen action and film sound to stay quiet over. Change words here, never
  in the generated files. Lines about the live run say what any run shows (a rejected draft, its
  rule, its fix), never its words, so a new recording needs no new script.
- `script-doc.ts` (+ `presenter-notes.ts`) builds the script once as data and writes
  `docs/DEMO-DAY.md` from it: run sheet with film times, per-beat script, what to do when talk and
  film drift, the day's checklist, the Q&A added for the demo-day criteria (the earlier 13 stay in
  `docs/FINALIST.md`). `script_docx.py` prints the same data as a Word file for rehearsing on
  paper (python-docx pinned through uv).
- `record.ts` (+ `acts.ts`, `screen.ts`, `cursor.ts`, `marker.ts`) records the app chapters from the
  live Cloud Run service in real time, picture and sound, with a drawn pointer. Consecutive app
  chapters form one take, so upload → run → result → history → edit → downloads → screening is one
  continuous recording of one fresh upload. Each take starts with a sync marker and logs every
  beat's wall time and every wait.
- `build.ts` (+ `film-media.ts`, `film-text.ts`) makes the film: takes and deck stills in talk
  order, sound synced per take by the marker, every wait fast-forwarded (never cut) at the speed
  that fits its beat's line, with a "▶▶ N× fast-forward" label while it plays; small chapter labels;
  loudness −16 LUFS. Two copies: the clean film to present, and a rehearsal copy with the English
  line and its Korean meaning burned in (plus `.en.srt` and `.ko.srt`).

The film has no voice: the presenter talks. No per-run totals are recited or captioned (owner,
2026-09-28): the live result's tiles are pointed at, not read. The screening chapter is the one
place that shows earlier material, and its line says so ("a mistake from our own first version").

Not in scope: the 3-minute submission video (`scripts/demo`), the template deck (`scripts/pitch`),
changing the product. Paid calls: Generate and two edit submissions per full recording; the owner's
cap for this film is US$1.50, and `record.ts` refuses more than four paid requests per invocation.

Run: `npm run demo-day -- record --fresh`, then `npm run demo-day -- build <rec dir>…`, then
`npm run demo-day -- script --timeline runtime/demo-day/film/<stamp>/timeline.json`. Needs Xvfb,
PulseAudio (`pactl`, `parec`), Google Chrome and `FFMPEG_PATH` (FFmpeg 7 with libass) in
`.env.local`. Outputs live in `runtime/demo-day/` (gitignored). Record with the machine otherwise
idle: the capture drops frames under load.

## Debug log

- [2026-11-28] Picture missing for the first 5.6 s of a take. FFmpeg spent 5 s probing the PCM pipe
  before reading the screen; `-probesize 32 -analyzeduration 0` on the audio input fixed it.
- [2026-11-28] Stopping FFmpeg with SIGINT left an unfinished file ("Immediate exit requested").
  Sound now goes through a FIFO written by `parec`, and the take ends with `q` on FFmpeg's stdin.
- [2026-11-28] The sound's offset from the picture differs per take (measured +0.062 s on the hook
  take, +1.788 s on the sample take), so build.ts measures each take's marker instead of using one
  constant. The beep arrives at about −27 dBFS through Chrome and the null sink; the onset threshold
  is −40 dBFS (the first sound in a take, which opens on a silent page).
- [2026-11-28] A reloaded upload page shows only "Follow it" for a run still going; its result does
  not appear on its own. The recorder (and the presenter) press Follow it, then wait.
- [2026-11-28] The live run of the 25 s upload took 552.9 s: write 90 s, review 228 s, verify 129 s,
  fix 67 s (Gemini 3.8 Flash latency; hear, watch, voice and mix took 53 s together). Run length
  depends on the server and the clip, so the film does not wait in real time: the first cut filled
  the wait with other chapters and cut back to the result, which read as a saved result. Now the
  run is followed on its own page and fast-forwarded to the length of the stage walkthrough.
- [2026-11-28] An edit cannot start while the same visitor's run is going (`visitor_busy`), so the
  edit comes after the run, on the same page.
- [2026-11-28] The first film's downloads chapter showed the original version, not the edit: it was
  a separate take, and a reloaded page selects the generated version. After a save the page selects
  the new version (`choose(saved)`, `src/components/workspace/Workspace.tsx`), so edit and
  downloads are now one take, and `pointVersion` stops the recording if the menu does not show the
  edit.
- [2026-11-28] The capture is variable frame rate under load (measured 18.3–29.6 fps per take) but
  keeps real timestamps. Selecting kept intervals by frame count shrank the sample take's picture to
  124 s against 158 s of sound; `fps=30` first fixed it, and build.ts now stops when a piece's
  picture and sound differ by more than 0.1 s. A 21.6 s probe of the same result page with its
  video playing, machine otherwise idle, captured 29.8 fps, so the page is not the cause; the load
  during the first takes was not recorded (unconfirmed). The check note now fails below 27 fps.
- [2026-11-28] An open-ended `apad` with `-shortest` never finished (FFmpeg 7.0.2); a bounded
  `apad=whole_dur` + `atrim` to the kept length did. The concat filter refused the deck stills'
  near-square pixel aspect; `setsar=1` on every input.
- [2026-11-28] MP4 marks the first subtitle track default whatever the flags, so the backup showed
  subtitles. The backup now carries none, and the rehearsal copy has them burned in.

## Status

- Film `runtime/demo-day/film/20261128T0621/` (2026-11-28): 500.8 s (cap 600), −16.1 LUFS, sync
  residual 2–3 ms per take, capture 28.9–29.4 fps. One fresh upload (`u-feabae07f0`): the run's
  7:18 plays in 0:38 (11.4×), the edit's review 0:18 in 0:08 (2.1×), each labelled. Takes: hook,
  upload + run `rec/20261128T0554`; result → screening `rec/20261128T0608` (the first take stopped
  at the history chapter: the run's only rewritten line was rejected twice, and the act looked for
  "once"; the run itself was kept). Details in the film folder's `gapline-demo-day_check.md`.
- Looked at: contact sheets of the fast-forward and of result, history, edit and downloads; the
  version menu shows "Edit 1 · Line 1 changed" before the downloads.
- Script: `docs/DEMO-DAY.md` and `runtime/demo-day/script/gapline-demo-day-script.docx` (8 A4 pages,
  rendered through LibreOffice and looked at), 940 English words, every beat at its film time.
- Known, from the product's own screen: during the run the panel shows the sample run's time and
  cost; this run spells the character "Tom" (the film's credit is "Thom").
