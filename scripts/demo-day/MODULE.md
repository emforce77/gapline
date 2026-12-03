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
  rule, its fix), never its words, so a new recording needs no new script. Plain English (owner,
  2026-12-02: the presenter and most listeners are not native speakers): short sentences, everyday
  words. Each line is written once with reading marks (`read`: "/" a pause, `*word*` stressed) and
  a `tone` note; `say`, the plain text, feeds captions, subtitles, timing and the voice. An app
  beat's line must fit its slot in the recording (timed to the earlier, longer wording); a slide
  beat is one sentence, because the slideshow shows it as one caption per →. Chapter 1 is the
  cover (greeting).
- `script-doc.ts` (+ `presenter-notes.ts`) builds the script once as data and writes
  `docs/DEMO-DAY.md` from it, one section per slideshow page: which key to press, each line at its
  time in that page's clip, the reading marks, a pronunciation table in Hangul with the stressed
  syllable, a run sheet with the backup film's times, what to do when talk and film drift, the
  day's checklist, the Q&A added for the demo-day criteria (the earlier 13 stay in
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

- `slideshow.ts` turns the film into what the presenter presents with (owner, 2026-12-01: "HTML로
  … 그걸로 내가 발표할려고해"): an offline HTML page per chapter, deck pages as images and each app
  chapter as its own clip cut from the presentation film (labels, fast-forwards and sound as
  shown there). → plays a clip, and a clip that ends holds its last frame until the next →, so a
  chapter that runs long never pushes the next one; keys use `e.code` so a Korean input mode does
  not break them. Captions show the spoken line under the picture (owner, 2026-12-02, for
  listeners whose first language is not English; they also prompt the presenter): on a clip they
  follow the film's beat times, on a slide each → shows the next line; C hides them. Home rewinds
  every clip, since a rehearsal leaves them ended and → on an ended clip moves on. The folder also
  carries the whole film as the backup, and is zipped into
  `gapline-demo-day-slideshow.zip` beside it (Orca downloads files, not folders).
- `film-voice.ts` (+ `voice_lines.py`) makes a copy narrated in the presenter's own voice (owner,
  2026-11-28: "put my voice on the script, all the way to the finished recording"). It is for
  rehearsing, never for showing: the owner speaks live on the day (owner, 2026-12-01). The owner
  records a sample; Chatterbox (Resemble AI, MIT, local CPU) voices every line from it, sentence by
  sentence, and Whisper (small.en, local) transcribes each sentence back as the check. The voice
  is mixed into the rehearsal copy, picture untouched, each line where its beat starts, so the
  copy has the presentation film's times and the lines on screen; a line longer than its beat
  makes the next line start late.
  Google's Chirp 3 instant custom voice was the first choice but answers 404 "Method not found" for
  this project (allowlist only), so the sample and the voice never leave this machine. Chatterbox
  marks every clip with its Perth watermark (generated speech).

The clean film has no voice: the presenter talks over it. No per-run totals are recited or captioned (owner,
2026-09-28): the live result's tiles are pointed at, not read. The screening chapter is the one
place that shows earlier material, and its line says so ("a mistake from our own first version").

Not in scope: the 3-minute submission video (`scripts/demo`), the template deck (`scripts/pitch`),
changing the product. Paid calls: Generate and two edit submissions per full recording; the owner's
cap for this film is US$1.50, and `record.ts` refuses more than four paid requests per invocation.

Run: `npm run demo-day -- record --fresh`, then `npm run demo-day -- build <rec dir>…`, then
`npm run demo-day -- slideshow runtime/demo-day/film/<stamp>` (about 2 min), then
`npm run demo-day -- script --timeline runtime/demo-day/film/<stamp>/timeline.json`. The voiced
copy: `npm run demo-day -- voice <sample>` (about 30 min on CPU), then
`npm run demo-day -- voice-film runtime/demo-day/film/<stamp>`. Its environment, once:
`uv venv --python 3.11 runtime/demo-day/voice/.venv`, then into it `torch==2.6.0 torchaudio==2.6.0`
from `https://download.pytorch.org/whl/cpu`, `chatterbox-tts==0.1.7` and `setuptools==80.9.0`
(Perth imports `pkg_resources`; without it the watermarker is `None` and loading fails). Needs Xvfb,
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
- [2026-11-28] Chatterbox on CPU (20 cores, no GPU), one 6.5 s sentence: 56.6 s with 16 threads
  (8.7× real time), 6.9 GB peak RSS. Three processes at once took 10.6–13.0× real time each, 2.2×
  the throughput of one, so `voice` runs three. It reads only the first 10 s of the sample for the
  voice's sound (6 s for its tokens) and the whole sample for the speaker embedding.
- [2026-11-28] The voice sample is the owner's own speech cut from the Top 50 Meet recording
  (`2026-11-22 23-38-06.mkv`, the source of `runtime/participant-video`; Korean, one mixed track
  with Donghyun). Who spoke when: Whisper (small) put "제 이름은 마지글 염재윤입니다" at
  8.96–11.44 s and "저는 마지글 임동현입니다" at 11.44–14.4 s; Meet's speaking icon is on
  Donghyun's tile only at 12.3–15.0 s (and after 49.1 s); speaker embeddings of the 12.3 s segment
  score 0.56–0.71 against the rest, the rest 0.79–0.95 among themselves. Kept 18.89–35.16,
  35.88–44.29, 1.83–11.15 and 44.70–47.50 s, longest first (Chatterbox reads the sample's first
  6–10 s most): `runtime/demo-day/voice/sample/jeyoon-meet-2026-11-22.wav`, 37.7 s, −23.2 LUFS;
  its transcript holds only the owner's sentences.
- [2026-11-28] First pass in the owner's voice: 53/85 sentences heard exactly. Sentences under three
  words came out wrong ("Done." → "Don't you?", "Too long." → "Snag-a-long!"), so they are voiced
  with their neighbour; "Gapline" as one word was heard as "Gappon"/"Gappan"/"Gappling" in 3 of 9,
  so the voice reads "Gap line". cfg_weight 0.3 against 0.5 on four sentences: 2.77 against 2.97
  words/s, one new error each way, so 0.5 stays. Whisper's long-form pass over the whole film
  merged 37–185 s into one chunk and invented "See you next time" in silence, so the film check
  transcribes each line's window alone.
- [2026-12-01] The first voiced film was 25 fps, not 30: 12,052 frames for 482.1 s. `setpts` on
  each slice left the frame rate unknown, and the encoder then wrote 25 fps and dropped one frame
  in six (two 2 s slices of `joined.mkv` through the same graph: 101 frames; with `fps=30` after
  the concat: 120). The clean film was not affected (its pieces carry `fps=30` and `-r 30`).
- [2026-12-01] That first voiced film cut the deck stills short after each line (20.6 s in all), so
  from chapter 3 it ran 7–8 s ahead of the presentation film and 17.7 s ahead by the last chapter:
  the script's cue times did not hold in the copy meant for rehearsing. It now copies the
  rehearsal copy's picture and only mixes the voice in (no slices, holds or re-encode).
- [2026-12-01] Testing the slideshow: Playwright refuses `file://`, and Python's `http.server`
  answers without byte ranges, so a seek in a clip snapped back to 0. Serve the folder with a
  range-capable server on 127.0.0.1; the presenter opens the page as a file, where seeking works.
- [2026-11-28] MP4 marks the first subtitle track default whatever the flags, so the backup showed
  subtitles. The backup now carries none, and the rehearsal copy has them burned in.

## Status

- Slideshow `runtime/demo-day/film/20261203T0116/slideshow/gapline-demo-day.html` (2026-12-03,
  relisten lines say why timing matters and why the second listen is cheap): 14
  pages (13 chapters with the cover as chapter 1, thank-you), 8 clips 376.5 s against the film's
  376.6 s of app chapters, 30 fps; captions: 73 on clips (one per spoken sentence of the app
  chapters), 21 on slides (one per slide line), longest 23 words, two lines at 1280×720. Checked in
  Chromium through Playwright at 1280×720 and 1024×768: the cover shows its line; on the hook
  clip the caption changes at each beat and is blank over film sound (sampled at 10 times); on a
  slide → and ← step the captions and the last → moves on; C hides the band and the picture takes
  the full height; Home after an ended clip rewinds every clip and → plays it again; console
  clean. Screenshots `.playwright-mcp/2026-12-02_captions/`. The 2026-12-01 checks (play, hold,
  ↓, ←, Space, R, H) were not repeated; that code did not change. Not yet tried on the
  presenting laptop, its browser or a clicker. 2026-12-03: on the relisten clip the captions
  follow the new lines at 8 sampled times (blank over film sound at 20 s), the longest new one
  on two lines at 1280×720, console clean (`.playwright-mcp/2026-12-03_relisten/`).
- Film `runtime/demo-day/film/20261203T0116/` (2026-12-03; `20261202T0624` had the earlier
  relisten wording): rebuilt from the same takes for the
  plain-English script and the cover chapter: 508.8 s, −16.1 LUFS; app pieces and fast-forwards
  identical to `20261128T0815` (their lengths come from the takes' logged lines), slides timed to
  the new lines; rehearsal copy with 52 English and Korean subtitles.
- Script (2026-12-03): 844 English words (940 before the plain-English rewrite); the three
  relisten lines use 88 %, 93 % and 86 % of their slots; every app line within its recorded slot
  (50–100 %, only "Let's listen." at 100 %, as before). `docs/DEMO-DAY.md` and the Word copy
  (10 A4 pages, rendered through LibreOffice and looked at) are per slideshow page.
- Voiced rehearsal copy `runtime/demo-day/film/20261203T0116/gapline-demo-day-voiced.mp4`
  (2026-12-03): 508.8 s, difference from the presentation film 0.00 s; 52/52
  lines placed, 1 starting late (0.2 s, cloud-4), 0 over film sound; −16.3 LUFS. Voice: 90
  sentences, 280.2 s, about 3.0 words/s; of the 6 new relisten sentences one was garbled ("a
  blind viewer" heard as "I blind you") and redone with seed 1, WER 0.0. On 2026-12-02 the first
  pass had 14/91 above WER 0.1; 11 redone with new seeds (garbled short ones such as "A shorter
  line.", "Did you notice?"); left: two number spellings,
  "final check lists" heard as "checklists", "Gap line" heard as "gap blind" (as on 2026-11-28),
  and "Today" heard as "They" (two seeds). Not checked by ear by the owner yet. The earlier
  wording's copy (2026-12-01) stays in `20261128T0815/`.
- Film `runtime/demo-day/film/20261128T0815/` (rebuilt from the same takes; beat times identical
  to `20261128T0621`) (2026-11-28): 500.8 s (cap 600), −16.1 LUFS, sync
  residual 2–3 ms per take, capture 28.9–29.4 fps. One fresh upload (`u-feabae07f0`): the run's
  7:18 plays in 0:38 (11.4×), the edit's review 0:18 in 0:08 (2.1×), each labelled. Takes: hook,
  upload + run `rec/20261128T0554`; result → screening `rec/20261128T0608` (the first take stopped
  at the history chapter: the run's only rewritten line was rejected twice, and the act looked for
  "once"; the run itself was kept). Details in the film folder's `gapline-demo-day_check.md`.
- Looked at: contact sheets of the fast-forward and of result, history, edit and downloads; the
  version menu shows "Edit 1 · Line 1 changed" before the downloads.
- Known, from the product's own screen: during the run the panel shows the sample run's time and
  cost; this run spells the character "Tom" (the film's credit is "Thom").
