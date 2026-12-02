import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { slideshowPage } from "./slideshow";
import { EDIT_LONG, EDIT_SHORT } from "./acts";
import { CHECKLIST, EXTRA_QA, FALLBACKS, PRONUNCIATION } from "./presenter-notes";
import {
  BEAT_GAP_SECONDS,
  TALK,
  WORDS_PER_SECOND,
  speechSeconds,
  type Act,
  type Beat,
  type Chapter,
} from "./talk";

const OUT = resolve("docs/DEMO-DAY.md");
const MODEL_FILE = resolve("runtime/demo-day/script/script.json");
const DOCX_FILE = resolve("runtime/demo-day/script/gapline-demo-day-script.docx");
const DOCX_SCRIPT = resolve("scripts/demo-day/script_docx.py");
const LIVE_URL = "https://scene-ad-117546381357.asia-northeast3.run.app";

/** build.ts's timeline: where each chapter and beat starts in the backup film (seconds). */
interface FilmTimeline {
  film: string;
  duration: number;
  talkEnd: number;
  chapters: { id: string; at: number }[];
  beats: { chapter: string; index: number; at: number }[];
}

/** What the film shows as the beat starts, in the order of talk.ts. */
const CUES: Record<Act, string> = {
  home: "랜딩 페이지",
  hidePicture: "'Hide picture' 클릭 (화면 가림)",
  playOriginal: "'Play original' (해설 없는 원본 7초)",
  playDescribed: "'Play described' (같은 7초, 해설 포함)",
  showPicture: "화면이 다시 보임",
  openUpload: "'Try your own clip' 클릭",
  chooseClip: "'Choose a video' → `tears-of-steel-lab-25s.mp4` 선택, 업로드 준비 대기",
  generate: "Narration이 English인지 확인하고 'Generate' 클릭",
  watchStages: "오른쪽에 진행 단계 목록이 나타남",
  followRun: "빨리감기 시작(영상 위쪽 ▶▶ 배속 표시): 포인터가 진행 중인 단계를 따라 목록을 내려감",
  pointStats: "결과 타일: lines voiced → fit their silence → narration over speech",
  playLive: "첫 문장 직전부터 'Play with description'",
  pointTimeline: "타임라인 세 줄을 차례로: Picture → Speech → Narration",
  pointFinalCheck: "아래 'Final check' 섹션",
  selectRejectedLine: "반려됐다가 다시 써서 통과한 문장을 클릭 (오른쪽에 문장 이력)",
  showRejection: "'✗ Rejected' 카드 → 근거 조항 → Fix(수정안)",
  showFit: "'Spoken … · Time available …' 막대",
  selectEditLine: "돔 장면(클립 4~12초)의 문장 클릭 → 'Edit this line' 열기",
  typeLong: `긴 문장 입력: “${EDIT_LONG}”`,
  saveLong: "'Review and re-voice' 클릭",
  pointRefusal: "'Spoken, these words take …' 안내",
  typeShort: `짧게 바꿔 입력: “${EDIT_SHORT}”`,
  saveShort: "'Review and re-voice' 다시 클릭",
  waitSaved: "'Saved as a new result.' (검수 대기는 빨리감기)",
  playEdit: "'Play from here'",
  pointVersion: "'Back to the run' → 위쪽 'Result version' 메뉴 (수정본이 선택됨)",
  pointDownloads: "Downloads 다섯 링크를 차례로",
  openScreening: "`/screening` 페이지",
  playLaunch: "영상 재생 (옛 믹스 → 지금 믹스가 이어서 나옴)",
};

function clock(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const beatSeconds = (beat: Beat) =>
  Math.max(beat.say ? speechSeconds(beat.say) : 0, beat.listen ?? 0) + BEAT_GAP_SECONDS;

function readTimeline(argv: string[]): FilmTimeline | null {
  const at = argv.indexOf("--timeline");
  if (at < 0) return null;
  const file = resolve(argv[at + 1]);
  if (!existsSync(file))
    throw new Error(`No timeline at ${file}: run npm run demo-day -- build first`);
  return JSON.parse(readFileSync(file, "utf8")) as FilmTimeline;
}

/** One line of a page, for both renderings. `read` keeps talk.ts's "/" pauses and *stress*. */
type Item =
  | { kind: "key"; text: string }
  | { kind: "cue"; text: string; at?: string }
  | { kind: "listen"; seconds: number }
  | { kind: "say"; read: string; ko: string; tone?: string; optional: boolean }
  | { kind: "note"; text: string };

/** The script as data: script_docx.py prints the same content as docs/DEMO-DAY.md. */
interface ScriptModel {
  title: string;
  intro: string[];
  pronunciation: { header: string[]; rows: string[][] };
  runsheet: { header: string[]; rows: string[][] };
  pages: { heading: string; items: Item[] }[];
  fallbacks: { header: string[]; rows: string[][] };
  checklist: { when: string; items: string[] }[];
  qa: { intro: string; items: { q: string; a: string; ko: string }[] };
}

const sayItem = (beat: Beat): Item => ({
  kind: "say",
  read: beat.read!,
  ko: beat.ko ?? "",
  tone: beat.tone,
  optional: Boolean(beat.optional),
});

/** A slide page: each beat is one caption, and → shows the next. */
function slideItems(chapter: Chapter): Item[] {
  const items = chapter.beats.flatMap((beat, i): Item[] => [
    { kind: "key", text: i === 0 ? "장이 뜨면 첫 자막" : "→ 다음 자막" },
    sayItem(beat),
  ]);
  return [...items, { kind: "key", text: "→ 다음 장" }];
}

/** An app page: → plays the clip, and each beat starts at its time in the clip. */
function appItems(chapter: Chapter, clipAt: (index: number) => number): Item[] {
  const items: Item[] = [{ kind: "key", text: "→ 재생" }];
  for (const [index, beat] of chapter.beats.entries()) {
    const at = clock(clipAt(index));
    if (beat.act) items.push({ kind: "cue", text: CUES[beat.act], at });
    else items.push({ kind: "cue", text: "", at });
    if (beat.listen) items.push({ kind: "listen", seconds: beat.listen });
    if (beat.read) items.push(sayItem(beat));
    if (beat.note) items.push({ kind: "note", text: beat.note });
  }
  items.push({ kind: "key", text: "영상이 끝나 멈추면 → 다음 장" });
  return items;
}

function scriptModel(film: FilmTimeline | null): {
  model: ScriptModel;
  words: number;
  total: number;
} {
  const words = TALK.flatMap((c) => c.beats).reduce(
    (n, b) => n + (b.say ? b.say.trim().split(/\s+/).length : 0),
    0,
  );
  const planned = TALK.map((c) => c.beats.reduce((s, b) => s + beatSeconds(b), 0));
  const filmAt = (id: string) => film?.chapters.find((c) => c.id === id)?.at;
  if (film && TALK.some((c) => filmAt(c.id) === undefined))
    throw new Error("The timeline is from an older talk.ts: rebuild the film");
  // A clip is its chapter of the film; slides last as long as their lines take to say.
  const pageSeconds = TALK.map((c, i) =>
    film && c.screen.kind === "app"
      ? (filmAt(TALK[i + 1]?.id ?? "") ?? film.talkEnd) - filmAt(c.id)!
      : planned[i],
  );
  const total = pageSeconds.reduce((s, x) => s + x, 0);
  const appSeconds = pageSeconds.filter((_, i) => TALK[i].screen.kind === "app");
  const slidesHere = film ? relative(process.cwd(), slideshowPage(dirname(film.film))) : "";
  const model: ScriptModel = {
    title: "Demo Day 발표 대본 — 슬라이드쇼와 함께",
    intro: [
      `라이브 링크(질의응답용): ${LIVE_URL}`,
      "**진행**: 슬라이드쇼를 Chrome에서 열고 F로 전체 화면. 진행은 → 하나로 합니다(클리커 '다음'). " +
        "슬라이드 장은 자막이 한 문장씩 나옵니다: 말하고 →, 마지막 문장 뒤의 →는 다음 장. " +
        "영상 장은 →로 재생하면 자막이 영상에 맞춰 저절로 바뀌고, 영상이 끝나면 마지막 화면에서 기다리니 말을 마치고 →. " +
        "C 자막 끄기·켜기, Space 영상 멈춤·재생, ↓ 재생 없이 다음 장, ← 이전 장, H 키 도움말.",
      "**읽는 법**: `/`에서 짧게 끊고(숨 한 번), **굵은 단어**에 힘을 줍니다. 문장 끝(. ?)에서는 조금 더 길게 쉽니다. " +
        "'말투'는 그 문장을 어떤 느낌으로 말할지입니다. 읽기 어려운 단어는 바로 아래 '발음' 표에 있습니다([ ]가 힘주는 자리). " +
        "영상 장의 시각(0:12)은 그 장 영상을 재생한 뒤 흐른 시간이고, '화면' 줄은 그때 영상에서 일어나는 일, '[ 조용히 ]'는 영상 소리가 나오는 동안 말을 멈추는 구간입니다.",
      `영어 ${words}단어, 약 ${clock(total)} (영상 장 ${clock(appSeconds.reduce((s, x) => s + x, 0))}, 슬라이드 장은 분당 ${Math.round(WORDS_PER_SECOND * 60)}단어 기준). ` +
        "심사 라운드는 10분 시연 + 2분 질의, 무대(Top 10)는 10분 + 5분 질의입니다. " +
        "영상은 배포된 서비스에서 실제로 돌린 실행 하나(업로드 → 생성 → 검수 이력 → 제작자 수정 → 다운로드)를 그대로 녹화했고, 서비스를 기다린 구간만 빨리감기(▶▶ 배속 표시)했습니다.",
      film
        ? `슬라이드쇼: ${slidesHere} (폴더째 써야 영상이 나옵니다. 한 파일로는 같은 폴더의 gapline-demo-day-slideshow.zip, 통영상 백업 포함). ` +
          `통영상: ${relative(process.cwd(), film.film)} (${clock(film.duration)}). 연습본: 같은 폴더의 -rehearsal.mp4(영어·한국어 자막), -voiced.mp4(자막 + 내 목소리).`
        : "영상 시각은 `npm run demo-day -- build`의 timeline으로 다시 생성하면 붙습니다.",
    ],
    pronunciation: {
      header: ["단어", "읽기", "메모"],
      rows: PRONUNCIATION.map((p) => [p.term, p.say, p.tip ?? ""]),
    },
    runsheet: { header: ["장", "내용", "화면", "길이", "통영상"], rows: [] },
    pages: [],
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
  for (const [i, chapter] of TALK.entries()) {
    const page = `p${i + 1}`;
    const isApp = chapter.screen.kind === "app";
    const start = filmAt(chapter.id);
    model.runsheet.rows.push([
      page,
      `${chapter.title} · ${chapter.titleKo}`,
      isApp ? "영상" : `슬라이드 · 자막 ${chapter.beats.length}개`,
      `${isApp ? "" : "약 "}${Math.round(pageSeconds[i])}초`,
      start === undefined ? "—" : clock(start),
    ]);
    const clipAt = (index: number) => {
      const at = film?.beats.find((b) => b.chapter === chapter.id && b.index === index)?.at;
      if (at !== undefined) return at - start!;
      return chapter.beats.slice(0, index).reduce((s, b) => s + beatSeconds(b), 0);
    };
    model.pages.push({
      heading: `${page} · ${chapter.title} · ${chapter.titleKo} — ${isApp ? `영상 ${clock(pageSeconds[i])}` : "슬라이드"}`,
      items: isApp ? appItems(chapter, clipAt) : slideItems(chapter),
    });
  }
  const last = `p${TALK.length + 1}`;
  model.runsheet.rows.push([
    last,
    "Thank you · 질문",
    "슬라이드",
    "—",
    film ? clock(film.talkEnd) : "—",
  ]);
  model.pages.push({
    heading: `${last} · Thank you · 질문`,
    items: [{ kind: "key", text: "질문을 받습니다 (심사 라운드 2분, 무대 5분)" }],
  });
  return { model, words, total };
}

const tableRow = (cells: string[]) => `| ${cells.join(" | ")} |`;
/** talk.ts's reading marks as Markdown: *stress* becomes bold, "/" stays as the pause. */
const markdownRead = (read: string) => read.replace(/\*([^*]+)\*/g, "**$1**");

function table(header: string[], rows: string[][]): string[] {
  return [tableRow(header), tableRow(header.map(() => "---")), ...rows.map(tableRow), ""];
}

function markdownOf(model: ScriptModel): string {
  const lines = [
    `# ${model.title}`,
    "",
    "<!-- Generated by `npm run demo-day -- script` from scripts/demo-day/talk.ts. Edit talk.ts, not this file. -->",
    "",
    ...model.intro.flatMap((p) => [p, ""]),
    "## 발음",
    "",
    ...table(model.pronunciation.header, model.pronunciation.rows),
    "## 한눈에 보기",
    "",
    ...table(model.runsheet.header, model.runsheet.rows),
  ];
  for (const page of model.pages) {
    lines.push(`## ${page.heading}`, "");
    for (const item of page.items) {
      if (item.kind === "key") lines.push(`- **${item.text}**`);
      else if (item.kind === "cue") {
        const at = item.at ? `\`${item.at}\` ` : "";
        lines.push(item.text ? `- ${at}화면 ▸ ${item.text}` : `- ${at.trim()}`);
      } else if (item.kind === "listen") {
        lines.push(`- **[ 조용히 ${item.seconds}초 — 영상 소리 ]**`);
      } else if (item.kind === "say") {
        const optional = item.optional ? " _(생략 가능)_" : "";
        lines.push("", `> ${markdownRead(item.read)}${optional}`, ">", `> ${item.ko}`);
        if (item.tone) lines.push(">", `> _말투: ${item.tone}_`);
        lines.push("");
      } else {
        lines.push("", `  ⚠ ${item.text}`, "");
      }
    }
    lines.push("");
  }
  lines.push("## 라이브가 어긋날 때", "", ...table(model.fallbacks.header, model.fallbacks.rows));
  lines.push("## 준비 체크리스트", "");
  for (const group of model.checklist) {
    lines.push(`**${group.when}**`, "", ...group.items.map((item) => `- [ ] ${item}`), "");
  }
  lines.push("## 예상 질문", "", model.qa.intro, "");
  for (const [i, qa] of model.qa.items.entries())
    lines.push(`${i + 1}. **${qa.q}**`, "", `   “${markdownRead(qa.a)}”`, "", `   ${qa.ko}`, "");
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
    `wrote ${OUT} and ${DOCX_FILE}: ${words} words, about ${clock(total)}${film ? `, film ${clock(film.duration)}` : ""}`,
  );
}
