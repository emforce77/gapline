/**
 * Writes the presenter's script for the ten-minute demo from talk.ts:
 * `npm run demo-day -- script [--timeline runtime/demo-day/film/<stamp>/timeline.json]`.
 *
 * Outputs: docs/DEMO-DAY.md (committed), and runtime/demo-day/script/ (gitignored): script.json, the
 * same content as data, and gapline-demo-day-script.docx, the printable copy script_docx.py draws
 * from that data.
 *
 * Each beat shows what to do on screen, the English line to say (to memorize), its Korean meaning,
 * the film sound to stay quiet over, and what to do when the live service differs. With the
 * timeline build.ts writes, every chapter and beat also carries its time in the backup film, so the
 * presenter can rehearse against it and jump to the right place if the network fails.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { EDIT_LONG, EDIT_SHORT } from "./acts";
import { CHECKLIST, EXTRA_QA, FALLBACKS } from "./presenter-notes";
import {
  BEAT_GAP_SECONDS,
  TALK,
  WORDS_PER_SECOND,
  speechSeconds,
  type Act,
  type Beat,
} from "./talk";

const OUT = resolve("docs/DEMO-DAY.md");
const MODEL_FILE = resolve("runtime/demo-day/script/script.json");
/** The printable copy, for memorizing on paper. */
const DOCX_FILE = resolve("runtime/demo-day/script/gapline-demo-day-script.docx");
const DOCX_SCRIPT = resolve("scripts/demo-day/script_docx.py");
const LIVE_URL = "https://scene-ad-117546381357.asia-northeast3.run.app";

/** build.ts's timeline: where each chapter and beat starts in the backup film (seconds). */
interface FilmTimeline {
  film: string;
  duration: number;
  chapters: { id: string; at: number }[];
  beats: { chapter: string; index: number; at: number }[];
}

/** What the presenter does on screen when the beat starts, in the order of talk.ts. */
const CUES: Record<Act, string> = {
  home: "랜딩 페이지를 띄운 채 시작",
  hidePicture: "'Hide picture' 클릭",
  playOriginal: "'Play original' 클릭 (해설 없는 원본 7초)",
  playDescribed: "'Play described' 클릭 (같은 7초, 해설 포함)",
  showPicture: "'Hide picture'를 다시 눌러 화면 보이기",
  openUpload: "'Try your own clip' 클릭",
  chooseClip: "'Choose a video' → `tears-of-steel-lab-25s.mp4` 선택, 업로드 준비 대기",
  generate: "Narration이 English인지 확인하고 'Generate' 클릭",
  watchStages: "진행 단계 목록을 위에서부터 가리킴",
  openSample: "샘플 탭(`/p/tos-opening`)으로 이동",
  eyesClosed: "'Eyes closed' 클릭",
  playRocket: "재생 바를 0:10.6 근처로 옮기고 'Play with description'",
  eyesOpen: "일시정지 후 'Eyes open'",
  pointTimeline: "타임라인 세 줄을 차례로 가리킴: Picture → Speech → Narration",
  selectLine2: "타임라인의 2번 문장 클릭",
  showRejection: "오른쪽 'Reveals too early' 반려 카드 → 아래 근거 조항",
  showFit: "'Spoken 3.7 s · Time available 3.7 s' 막대",
  openScreening: "`/screening` 탭으로 이동",
  playLaunch: "영상 재생 (옛 믹스 → 지금 믹스가 이어서 나옴)",
  openLiveRun: "업로드 탭으로 돌아감",
  pointStats: "결과 타일: lines voiced → fit their silence → narration over speech",
  playLive: "첫 문장 1초 전으로 옮기고 'Play with description'",
  pointFinalCheck: "일시정지, 아래 'Final check' 섹션으로 스크롤",
  selectEditLine: "돔 장면(클립 4~12초)의 문장 클릭 → 'Edit this line' 열기",
  typeLong: `긴 문장 입력: “${EDIT_LONG}”`,
  saveLong: "'Review and re-voice' 클릭",
  pointRefusal: "'Spoken, these words take …' 안내를 가리킴",
  typeShort: `짧게 바꿔 입력: “${EDIT_SHORT}”`,
  saveShort: "'Review and re-voice' 다시 클릭",
  waitSaved: "말하면서 'Saved as a new result.'를 기다림",
  playEdit: "'Play from here' 클릭",
  pointDownloads: "'Back to the run'을 누르고, Downloads 다섯 링크를 차례로 가리킴",
};

const SLIDE_CUE = (page: number) => `슬라이드 p${page}로 전환 (앱은 그대로 둠)`;

function clock(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function beatSeconds(beat: Beat): number {
  return Math.max(beat.say ? speechSeconds(beat.say) : 0, beat.listen ?? 0) + BEAT_GAP_SECONDS;
}

function readTimeline(argv: string[]): FilmTimeline | null {
  const at = argv.indexOf("--timeline");
  if (at < 0) return null;
  const file = resolve(argv[at + 1]);
  if (!existsSync(file))
    throw new Error(`No timeline at ${file}: run npm run demo-day -- build first`);
  return JSON.parse(readFileSync(file, "utf8")) as FilmTimeline;
}

/** One line of a chapter, for both renderings. */
type Item =
  | { kind: "cue"; text: string; film?: string }
  | { kind: "listen"; seconds: number }
  | { kind: "say"; en: string; ko: string; optional: boolean }
  | { kind: "note"; text: string };

/** The script as data: script_docx.py prints the same content as docs/DEMO-DAY.md. */
interface ScriptModel {
  title: string;
  intro: string[];
  runsheet: { header: string[]; rows: string[][] };
  chapters: { heading: string; items: Item[] }[];
  fallbacks: { header: string[]; rows: string[][] };
  checklist: { when: string; items: string[] }[];
  qa: { intro: string; items: { q: string; a: string; ko: string }[] };
}

function beatItems(beat: Beat, filmAt: number | undefined): Item[] {
  const items: Item[] = [];
  const film = filmAt === undefined ? undefined : clock(filmAt);
  if (beat.act) items.push({ kind: "cue", text: CUES[beat.act], film });
  else if (film) items.push({ kind: "cue", text: "", film });
  if (beat.listen) items.push({ kind: "listen", seconds: beat.listen });
  if (beat.say)
    items.push({ kind: "say", en: beat.say, ko: beat.ko ?? "", optional: Boolean(beat.optional) });
  if (beat.note) items.push({ kind: "note", text: beat.note });
  return items;
}

function scriptModel(film: FilmTimeline | null): {
  model: ScriptModel;
  words: number;
  total: number;
} {
  const filmChapter = new Map(film?.chapters.map((c) => [c.id, c.at]));
  const filmBeat = new Map(film?.beats.map((b) => [`${b.chapter}#${b.index}`, b.at]));
  const words = TALK.flatMap((c) => c.beats).reduce(
    (n, b) => n + (b.say ? b.say.trim().split(/\s+/).length : 0),
    0,
  );
  const plan = TALK.map((c) => ({
    chapter: c,
    seconds: c.beats.reduce((s, b) => s + beatSeconds(b), 0),
  }));
  const total = plan.reduce((s, p) => s + p.seconds, 0);
  const filmPath = film ? relative(process.cwd(), film.film) : "";
  const model: ScriptModel = {
    title: "Demo Day 발표 대본 — 10분 라이브 시연",
    intro: [
      `라이브 링크: ${LIVE_URL}`,
      `영어 ${words}단어, 계획 길이 ${clock(total)} (분당 약 ${Math.round(WORDS_PER_SECOND * 60)}단어로 또박또박). ` +
        "심사 라운드는 10분 시연 + 2분 질의, 무대(Top 10)는 10분 + 5분 질의입니다. " +
        "굵은 영어 문장을 외우고, 그 아래 한국어는 뜻 확인용입니다. " +
        "'화면' 줄은 문장을 시작하면서 하는 동작이고, '[ 조용히 ]'는 영상 소리가 나오는 동안 말을 멈추는 구간입니다.",
      film
        ? `백업 영상: ${filmPath} (${clock(film.duration)}), 연습용(영어·한국어 자막): 같은 폴더의 -rehearsal.mp4. 라이브와 같은 순서·같은 문장이며, '영상' 시각은 그 영상 안의 위치입니다. 영상은 긴 대기를 줄여 표시하므로 라이브보다 짧을 수 있습니다.`
        : "백업 영상 시각은 `npm run demo-day -- build`의 timeline으로 다시 생성하면 붙습니다.",
    ],
    runsheet: {
      header: ["#", "챕터", "화면", "계획 시작", "길이", ...(film ? ["영상 시작"] : [])],
      rows: [],
    },
    chapters: [],
    fallbacks: {
      header: ["상황", "할 일", "말할 문장"],
      rows: FALLBACKS.map((f) => [f.when, f.doKo, f.say ? `“${f.say}”` : "—"]),
    },
    checklist: CHECKLIST,
    qa: {
      intro:
        "기존 13문항(차별점, 더빙과의 차이, 장편, 비용, 법적 의무, 언어 등)은 docs/FINALIST.md의 '예상 질문과 답안'에 있습니다. 아래는 Demo Day 심사 기준(GenAI 중심성, Google Cloud, 확장성)에 맞춰 더한 답입니다.",
      items: EXTRA_QA,
    },
  };
  let start = 0;
  for (const [i, { chapter, seconds }] of plan.entries()) {
    const screen =
      chapter.screen.kind === "app" ? "앱 (라이브)" : `슬라이드 p${chapter.screen.page}`;
    const filmAt = filmChapter.get(chapter.id);
    model.runsheet.rows.push([
      String(i + 1),
      `${chapter.title} · ${chapter.titleKo}`,
      screen,
      clock(start),
      `${Math.round(seconds)}초`,
      ...(film ? [filmAt === undefined ? "—" : clock(filmAt)] : []),
    ]);
    const items: Item[] =
      chapter.screen.kind === "slide"
        ? [{ kind: "cue", text: SLIDE_CUE(chapter.screen.page) }]
        : [];
    for (const [index, beat] of chapter.beats.entries())
      items.push(...beatItems(beat, filmBeat.get(`${chapter.id}#${index}`)));
    model.chapters.push({
      heading: `${i + 1}. ${chapter.title} · ${chapter.titleKo} — ${clock(start)}–${clock(start + seconds)}`,
      items,
    });
    start += seconds;
  }
  return { model, words, total };
}

const tableRow = (cells: string[]) => `| ${cells.join(" | ")} |`;

function markdownOf(model: ScriptModel): string {
  const lines = [
    `# ${model.title}`,
    "",
    "<!-- Generated by `npm run demo-day -- script` from scripts/demo-day/talk.ts. Edit talk.ts, not this file. -->",
    "",
    ...model.intro.flatMap((p) => [p, ""]),
    "## 한눈에 보기",
    "",
    tableRow(model.runsheet.header),
    tableRow(model.runsheet.header.map(() => "---")),
    ...model.runsheet.rows.map(tableRow),
    "",
  ];
  for (const chapter of model.chapters) {
    lines.push(`## ${chapter.heading}`, "");
    for (const item of chapter.items) {
      if (item.kind === "cue") {
        const film = item.film ? ` <sub>영상 ${item.film}</sub>` : "";
        lines.push(item.text ? `- **화면** ▸ ${item.text}${film}` : `- ${film.trim()}`);
      } else if (item.kind === "listen") {
        lines.push(`- **[ 조용히 ${item.seconds}초 — 영상 소리 ]**`);
      } else if (item.kind === "say") {
        const optional = item.optional ? " _(생략 가능)_" : "";
        lines.push("", `> **${item.en}**${optional}`, ">", `> ${item.ko}`, "");
      } else {
        lines.push("", `  ⚠ ${item.text}`, "");
      }
    }
    lines.push("");
  }
  lines.push("## 라이브가 어긋날 때", "", tableRow(model.fallbacks.header));
  lines.push(
    tableRow(model.fallbacks.header.map(() => "---")),
    ...model.fallbacks.rows.map(tableRow),
  );
  lines.push("", "## 준비 체크리스트", "");
  for (const group of model.checklist) {
    lines.push(`**${group.when}**`, "", ...group.items.map((item) => `- [ ] ${item}`), "");
  }
  lines.push("## 예상 질문", "", model.qa.intro, "");
  for (const [i, qa] of model.qa.items.entries())
    lines.push(`${i + 1}. **${qa.q}**`, "", `   “${qa.a}”`, "", `   ${qa.ko}`, "");
  return (
    lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd() + "\n"
  );
}

export function writeScript(argv: string[]): void {
  const film = readTimeline(argv);
  const { model, words, total } = scriptModel(film);
  writeFileSync(OUT, markdownOf(model));
  mkdirSync(dirname(MODEL_FILE), { recursive: true });
  writeFileSync(MODEL_FILE, JSON.stringify(model, null, 2) + "\n");
  const printed = spawnSync(
    "uv",
    // prettier-ignore
    ["run", "--quiet", "--with", "python-docx==1.2.0", "python", DOCX_SCRIPT, MODEL_FILE, DOCX_FILE],
    { stdio: "inherit" },
  );
  if (printed.status !== 0) throw new Error("script_docx.py failed");
  console.log(
    `wrote ${OUT} and ${DOCX_FILE}: ${words} words, planned ${clock(total)}${film ? `, film ${clock(film.duration)}` : ""}`,
  );
}
