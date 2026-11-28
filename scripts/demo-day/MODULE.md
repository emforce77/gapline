# scripts/demo-day — the ten-minute live demo: script, recording and backup film

## Direction

The Grand Finale (Singapore, 4 December 2026) judges each team at its table for 12 minutes
(10-minute demo, 2-minute Q&A), and the Top 10 again on stage (10 + 5). The owner asked
(2026-11-28) for a full demo that shows the product in real use, not the earlier introduction film,
plus a script to memorize that runs with the live demo. This module produces both from one source:

- **`talk.ts`** — the talk: chapters (app or deck page) of beats, each with the English line, its
  Korean meaning, the on-screen action, film sound to stay quiet over, and presenter notes for when
  the live service does something else. Change words here, never in the generated files.
- `script-doc.ts` (+ `presenter-notes.ts`) builds the script once as data and writes
  `docs/DEMO-DAY.md` from it: run sheet, per-beat script, fallbacks, the day's checklist, the Q&A
  added for the demo-day criteria (the earlier 13 stay in `docs/FINALIST.md`). `script_docx.py`
  prints the same data as a Word file for rehearsing on paper (python-docx pinned through uv).
- `record.ts` (+ `acts.ts`, `screen.ts`, `cursor.ts`, `marker.ts`) records the app chapters from the
  live Cloud Run service in real time, picture and sound, with a drawn pointer. Consecutive app
  chapters form one take; each take starts with a sync marker and logs every beat's wall time.
- `build.ts` (+ `film-media.ts`, `film-text.ts`) makes the backup film: takes and deck stills in talk
  order, sound synced per take by the marker, long waits shortened with a label saying by how much,
  small chapter labels, loudness −16 LUFS. Two copies: the clean backup to play if the network fails,
  and a rehearsal copy with the English line and its Korean meaning burned in (plus `.en.srt` and
  `.ko.srt`).

The film has no voice: it is what the audience sees while the presenter talks, and the rehearsal
copy. No per-run totals are recited or captioned (owner, 2026-09-28): the
live result's tiles are pointed at, not read.

Not in scope: the 3–4 minute submission video (`scripts/demo`), the template deck (`scripts/pitch`),
changing the product. Paid calls: Generate and two edit submissions per full recording; the owner's
cap for this film is US$1.50, and `record.ts` refuses more than four paid requests per invocation.

Run: `npm run demo-day -- record --fresh`, then `npm run demo-day -- build <rec dir>…`, then
`npm run demo-day -- script --timeline runtime/demo-day/film/<stamp>/timeline.json`. Needs Xvfb,
PulseAudio (`pactl`, `parec`), Google Chrome and `FFMPEG_PATH` (FFmpeg 7 with libass) in
`.env.local`. Outputs live in `runtime/demo-day/` (gitignored).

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
  fix 67 s (Gemini 3.8 Flash latency; hear, watch, voice and mix took 53 s together). The talk had
  allowed about 4 min 45 s between Generate and the result. Moved the impact slide before the result
  (now about 5 min 10 s) and made the result chapter's first line true either way; the script tells
  the presenter to switch to a run of the same clip made beforehand in a second browser when the
  live one is still going. Not fixed in the product; unconfirmed whether this latency is typical.
- [2026-11-28] An edit cannot start while the same visitor's run is going (`visitor_busy`), so the
  edit happens on the uploaded clip after its run, or in the second browser.
- [2026-11-28] The capture is variable frame rate under load (measured 18.3–29.6 fps per take) but
  keeps real timestamps. Selecting kept intervals by frame count shrank the sample take's picture to
  124 s against 158 s of sound; `fps=30` before `select` fixed it, and build.ts now stops when a
  piece's picture and sound differ by more than 0.1 s.
- [2026-11-28] An open-ended `apad` with `-shortest` never finished (FFmpeg 7.0.2); a bounded
  `apad=whole_dur` + `atrim` to the kept length did. The concat filter refused the deck stills'
  near-square pixel aspect; `setsar=1` on every input.
- [2026-11-28] MP4 marks the first subtitle track default whatever the flags, so the backup showed
  subtitles. The backup now carries none, and the rehearsal copy has them burned in.

## Status

- Film `runtime/demo-day/film/20261128T0452/` (2026-11-28): 516.5 s (cap 600), −15.9 LUFS, sync
  residual 2–3 ms per take, one 5.5 s cut labelled on screen. Takes: hook…relisten
  `rec/20261128T0404`, result + edit `rec/20261128T0424`, downloads `rec/20261128T0427`. Details in
  that folder's `gapline-demo-day_check.md`.
- Script: `docs/DEMO-DAY.md` and `runtime/demo-day/script/gapline-demo-day-script.docx` (9 A4 pages,
  rendered through LibreOffice and looked at), 937 English words, planned 8:27, every chapter and
  beat carrying its film time.
- Known: in the film, the downloads chapter shows the run's original version, not the edit; the
  sample chapter's banner says the visitor's other run is still being made (it was). The live
  run's third line was weak ("A machine."). Generation latency (9 min 13 s for 25 s) is the main
  live risk; see the debug log.
