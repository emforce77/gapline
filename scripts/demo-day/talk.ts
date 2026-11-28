/**
 * The demo-day talk: ten minutes at the jury table or on stage. The presenter plays the film and
 * speaks over it; the film is one live run, recorded as it happened, with every wait the service
 * took fast-forwarded and marked as such (owner, 2026-11-28: "we're making this live now; time is
 * short, so we'll speed it up"). One source for three outputs: the presenter's script
 * (`script-doc.ts`), the film's subtitles and the recorder's timing (`record.ts` runs each beat's
 * action as the beat starts). Change words here and rebuild; never edit the generated script.
 *
 * Facts on slides and in lines come from the app, the screening page and the deck's sources
 * (README "The problem", deck pages 3, 7, 12, 13). The live run's own totals are on screen but
 * not recited: one run's counts read as a benchmark they are not (owner, 2026-09-28). Lines about
 * the live run name what any run shows (a rejected draft, its rule, its fix), never its words.
 */

/** What record.ts does on screen when a beat starts. */
export type Act =
  | "home"
  | "hidePicture"
  | "playOriginal"
  | "playDescribed"
  | "showPicture"
  | "openUpload"
  | "chooseClip"
  | "generate"
  | "watchStages"
  | "followRun"
  | "pointStats"
  | "playLive"
  | "pointTimeline"
  | "pointFinalCheck"
  | "selectRejectedLine"
  | "showRejection"
  | "showFit"
  | "selectEditLine"
  | "typeLong"
  | "saveLong"
  | "pointRefusal"
  | "typeShort"
  | "saveShort"
  | "waitSaved"
  | "playEdit"
  | "pointVersion"
  | "pointDownloads"
  | "openScreening"
  | "playLaunch";

export interface Beat {
  /** The presenter's words, in English. */
  say?: string;
  /** The meaning in Korean, for memorizing; not read aloud. */
  ko?: string;
  /** Run on screen as the beat starts. */
  act?: Act;
  /** Seconds of film sound to stay quiet over. */
  listen?: number;
  /** A sentence to drop first when the talk runs late. */
  optional?: boolean;
  /** For the presenter only: what to watch for in the film while saying the line. */
  note?: string;
}

export interface Chapter {
  id: string;
  title: string;
  titleKo: string;
  /** An app chapter is recorded from the live service; a slide chapter shows one deck page. */
  screen: { kind: "app" } | { kind: "slide"; page: number };
  beats: Beat[];
}

/** Planned speaking pace: about 130 words a minute, unhurried for memorized English. */
export const WORDS_PER_SECOND = 2.2;
/** A short breath after each sentence. */
export const BEAT_GAP_SECONDS = 0.35;

export function speechSeconds(text: string): number {
  return text.trim().split(/\s+/).length / WORDS_PER_SECOND;
}

export const TALK: Chapter[] = [
  {
    id: "hook",
    title: "Listen first",
    titleKo: "먼저 듣기",
    screen: { kind: "app" },
    beats: [
      {
        act: "home",
        say: "Hi, I'm Jeyoon, from Grab Your Dream. Before I explain anything, please listen to seven seconds of a film.",
        ko: "안녕하세요, Grab Your Dream의 제윤입니다. 설명보다 먼저, 영화 7초를 들어 주세요.",
      },
      {
        act: "hidePicture",
        say: "I'll hide the picture, so you hear what a blind viewer hears.",
        ko: "화면을 가리겠습니다. 시각장애인 관객이 듣는 그대로 들어 보세요.",
      },
      { act: "playOriginal", listen: 7.6 },
      {
        say: "After the word 'locked', something changes on screen. Did you catch it?",
        ko: "'locked' 다음에 화면에서 뭔가 바뀝니다. 알아채셨나요?",
      },
      { act: "playDescribed", listen: 7.6 },
      {
        act: "showPicture",
        say: "The display says 'Simulation ready'. That sentence is audio description. Gapline wrote it, checked it, voiced it, and fit it into the pause, without touching a single line of dialogue.",
        ko: "화면에 '시뮬레이션 준비 완료'가 뜹니다. 이 문장이 화면해설입니다. Gapline이 쓰고, 검수하고, 목소리를 입혀, 대사를 하나도 건드리지 않고 그 빈틈에 넣었습니다.",
      },
    ],
  },
  {
    id: "problem",
    title: "Why now",
    titleKo: "왜 지금인가",
    screen: { kind: "slide", page: 3 },
    beats: [
      {
        say: "Audio description is how blind and low-vision people follow a film. This September, after a ten-year lawsuit, Korea's Supreme Court confirmed that cinema chains discriminate when films come without description and captions.",
        ko: "화면해설은 시각장애인이 영화를 따라가는 방법입니다. 지난 9월, 10년 소송 끝에 대법원은 해설·자막 없는 상영이 차별이라고 확정했습니다.",
      },
      {
        say: "But making one film accessible by hand, with description and captions, took about three months, ten specialists, and roughly ten thousand dollars.",
        ko: "그런데 영화 한 편에 해설과 자막을 사람이 만들면 약 3개월, 전문가 10명, 약 1,400만 원(1만 달러)이 듭니다.",
      },
      {
        say: "Our user is the producer or distributor who now has to deliver a described version. Gapline gives them a first track in minutes, and leaves every line open for them to change.",
        ko: "우리의 사용자는 이제 해설판을 납품해야 하는 제작사·배급사입니다. Gapline은 몇 분 만에 첫 해설 트랙을 주고, 모든 문장을 그들이 고칠 수 있게 열어 둡니다.",
      },
    ],
  },
  {
    id: "upload",
    title: "Upload and generate, live",
    titleKo: "업로드와 생성 (라이브)",
    screen: { kind: "app" },
    beats: [
      {
        act: "openUpload",
        say: "Let me show you, live. I'll use it the way a producer would.",
        ko: "라이브로 보여 드리겠습니다. 제작자처럼 직접 써 보겠습니다.",
      },
      {
        act: "chooseClip",
        say: "This is a twenty-five-second scene from Tears of Steel, an open film by the Blender Foundation. It's a fresh upload, so nothing about it is cached.",
        ko: "Blender 재단의 공개 영화 Tears of Steel의 25초 장면입니다. 새로 올리는 파일이라 미리 계산해 둔 것이 없습니다.",
      },
      {
        act: "generate",
        say: "English narration, and I press Generate. That's the only button.",
        ko: "영어 해설을 고르고 Generate를 누릅니다. 버튼은 이것 하나입니다.",
      },
      {
        act: "watchStages",
        say: "The run starts now, on the live service. It takes a few minutes, and our time is short, so we'll fast-forward. I'll tell you what each stage does as it goes.",
        ko: "지금 라이브 서비스에서 실행이 시작됩니다. 몇 분 걸리는데 발표 시간이 짧으니 빨리감기 하겠습니다. 단계가 지나가는 동안 각 단계가 하는 일을 말씀드리겠습니다.",
      },
    ],
  },
  {
    id: "run",
    title: "The run, fast-forwarded",
    titleKo: "생성 과정 (빨리감기)",
    screen: { kind: "app" },
    beats: [
      {
        act: "followRun",
        say: "First, Google Speech-to-Text, Chirp 3, times every word of dialogue, and listens again to each silence on its own. At the same time, Gemini watches the whole clip: the shots, the text on screen, the sounds, and when each person is named. Then Gemini writes one line for each silence. A second Gemini pass reviews every line against the picture and the guidelines. Text-to-Speech voices it, and we measure the real audio. Last, Gemini checks the whole track, and any line it flags is rewritten.",
        ko: "먼저 Google Speech-to-Text(Chirp 3)가 대사의 모든 단어에 시각을 찍고, 빈틈마다 따로 다시 듣습니다. 동시에 Gemini가 영상 전체를 봅니다. 장면, 화면 글자, 소리, 누가 언제 이름으로 불리는지까지요. 그다음 Gemini가 빈틈마다 한 문장을 쓰고, 별도의 Gemini 검수가 모든 문장을 화면과 가이드라인에 비춰 확인합니다. Text-to-Speech가 읽고, 실제 음성 길이를 잽니다. 마지막으로 Gemini가 트랙 전체를 점검하고, 걸린 문장은 다시 씁니다.",
        note: "영상은 생성 전체를 이 문장 길이에 맞춰 빨리감기합니다. 오른쪽 진행 목록이 위에서 아래로 내려가는 것에 맞춰 말합니다. 말이 밀리면 Space로 잠깐 멈췄다가 이어 갑니다.",
      },
      {
        say: "Done. Here's what it made.",
        ko: "끝났습니다. 만든 결과를 보죠.",
      },
    ],
  },
  {
    id: "result",
    title: "What it made",
    titleKo: "결과",
    screen: { kind: "app" },
    beats: [
      {
        act: "pointStats",
        say: "These tiles are the producer's checklist: how many lines were voiced, how many fit their silence, and how much narration, if any, overlaps the dialogue.",
        ko: "이 타일이 제작자의 점검표입니다. 몇 문장을 읽었는지, 몇 개가 빈틈에 들어갔는지, 대사와 겹친 해설이 있는지.",
        note: "숫자는 실행마다 다릅니다. 숫자를 읽지 말고 타일 이름만 말합니다.",
      },
      {
        say: "Let's listen.",
        ko: "들어 보죠.",
      },
      { act: "playLive", listen: 14 },
      {
        act: "pointTimeline",
        say: "This is how Gapline sees the clip. The picture on top. The speech, word by word. At the bottom, the silences narration may use, and the lines inside them. Narration only speaks where nobody else does.",
        ko: "Gapline이 영상을 보는 방식입니다. 맨 위는 화면, 그 아래는 단어 단위 대사, 맨 아래는 해설이 쓸 수 있는 빈틈과 그 안의 문장입니다. 해설은 아무도 말하지 않을 때만 말합니다.",
      },
      {
        act: "pointFinalCheck",
        say: "The final check lists anything still missing, so the producer knows exactly where to look.",
        ko: "최종 점검이 아직 빠진 것을 적어 주니, 제작자는 어디를 봐야 할지 압니다.",
      },
    ],
  },
  {
    id: "review",
    title: "Every line has a history",
    titleKo: "문장마다 남는 이력",
    screen: { kind: "app" },
    beats: [
      {
        act: "selectRejectedLine",
        say: "Every line keeps its history. This one was sent back by the reviewer before it passed.",
        ko: "모든 문장은 이력을 남깁니다. 이 문장은 검수에서 반려됐다가 통과했습니다.",
      },
      {
        act: "showRejection",
        say: "The reviewer says what is wrong, quotes the draft, and names the rule and the clause it comes from, in Korea's broadcast guideline and Netflix's style guide. Then it proposes a fix.",
        ko: "검수는 무엇이 문제인지 말하고, 초안을 인용하고, 규칙과 근거 조항(방통위 가이드라인, 넷플릭스 스타일 가이드)을 댄 뒤 수정안을 냅니다.",
      },
      {
        act: "showFit",
        say: "Gemini rewrites the line from that fix, up to twice, until it passes. Then we voice it, and measure the real audio against the room it has.",
        ko: "Gemini가 그 수정안대로 최대 두 번까지 다시 써서 통과시킵니다. 그리고 낭독한 뒤, 실제 음성 길이를 그 문장이 쓸 수 있는 시간과 비교해 잽니다.",
      },
      {
        say: "That's the design. The model decides what to say. Plain code decides where it can be said, whether it passes, and when to stop trying.",
        ko: "이게 설계의 핵심입니다. 무엇을 말할지는 모델이, 어디서 말할지·통과 여부·언제 멈출지는 코드가 정합니다.",
      },
    ],
  },
  {
    id: "edit",
    title: "A producer steps in",
    titleKo: "제작자의 수정",
    screen: { kind: "app" },
    beats: [
      {
        act: "selectEditLine",
        say: "Gapline runs on its own, but a producer can step in. Say I want this moment, inside the dome, worded my way.",
        ko: "Gapline은 혼자 끝까지 돌지만 제작자가 개입할 수 있습니다. 돔 안의 이 순간을 제 말로 바꾸고 싶다고 해 보죠.",
      },
      {
        act: "typeLong",
        say: "I write what I'd like.",
        ko: "원하는 문장을 씁니다.",
      },
      {
        act: "saveLong",
        say: "Gapline voices my words first, and measures them.",
        ko: "Gapline은 제 문장을 먼저 읽혀 보고 길이를 잽니다.",
      },
      {
        act: "pointRefusal",
        say: "Too long. It tells me exactly how many seconds to cut. It never shortens a person's words on its own.",
        ko: "너무 깁니다. 몇 초를 줄여야 하는지 정확히 알려 줍니다. 사람이 쓴 문장을 마음대로 줄이지 않습니다.",
      },
      {
        act: "typeShort",
        say: "A shorter version.",
        ko: "더 짧게 쓰겠습니다.",
      },
      {
        act: "saveShort",
        say: "Now it voices the line, and Gemini reviews it against the picture and the rest of the track.",
        ko: "이제 문장을 낭독하고, Gemini가 화면과 나머지 트랙에 비춰 검수합니다.",
      },
      {
        act: "waitSaved",
        say: "My edit becomes a new version. The original stays playable, and the review report records that a person wrote this line.",
        ko: "제 수정은 새 버전이 됩니다. 원본은 그대로 재생할 수 있고, 검수 보고서에 사람이 쓴 문장이라고 기록됩니다.",
        note: "검수를 기다린 구간은 빨리감기로 지나갑니다.",
      },
      { act: "playEdit", listen: 6 },
    ],
  },
  {
    id: "downloads",
    title: "What the producer takes away",
    titleKo: "납품 파일",
    screen: { kind: "app" },
    beats: [
      {
        act: "pointVersion",
        say: "My edit is now the selected version, and the original is one click away in this menu.",
        ko: "이제 제 수정본이 선택된 버전이고, 원본은 이 메뉴에서 한 번에 돌아갈 수 있습니다.",
      },
      {
        act: "pointDownloads",
        say: "Here's what the producer takes away. The described film, with the narration tagged as an audio-description track. The narration alone, as a WAV file for their editor. A WebVTT text track, and the script as JSON.",
        ko: "제작자가 가져가는 파일입니다. 해설이 들어간 영상(오디오가 화면해설 트랙으로 표시됨), 편집 프로그램용 해설 음성 WAV, WebVTT 텍스트 트랙, JSON 대본.",
      },
      {
        say: "And a line review report: every line, its timing, its measured length, the rules it was checked against, and what is still missing.",
        ko: "그리고 문장별 검수 보고서: 모든 문장의 시각, 측정 길이, 검수 규칙, 아직 빠진 것까지.",
      },
    ],
  },
  {
    id: "relisten",
    title: "Listening twice",
    titleKo: "두 번 듣기",
    screen: { kind: "app" },
    beats: [
      {
        act: "openScreening",
        say: "Timing is the hard part. Here's a mistake from our own first version, on our sample film. Listen to the launch controller's radio call: first our old mix, then the current one.",
        ko: "어려운 건 타이밍입니다. 우리 첫 버전이 샘플 영화에서 한 실수를 보여 드리겠습니다. 발사 관제사의 무전을 들어 보세요. 먼저 옛 믹스, 다음이 지금 버전입니다.",
      },
      { act: "playLaunch", listen: 14.6 },
      {
        say: "In the old mix, our narrator read a credit over his radio call. The recognizer had placed his words two seconds early, so that moment looked silent.",
        ko: "옛 믹스에서는 해설이 관제사 무전 위에 크레딧을 읽었습니다. 음성 인식이 그 말을 2초 일찍 찍어서 그 순간이 빈틈처럼 보였기 때문입니다.",
      },
      {
        say: "Now Gapline cuts out every silence and sends it back to the recognizer on its own. Five words came back, and the narrator stays out of his way.",
        ko: "이제 Gapline은 빈틈마다 잘라서 음성 인식에 따로 다시 보냅니다. 다섯 단어가 되살아났고, 해설은 그를 비켜 갑니다.",
      },
    ],
  },
  {
    id: "cloud",
    title: "On Google Cloud",
    titleKo: "Google Cloud 구성",
    screen: { kind: "slide", page: 7 },
    beats: [
      {
        say: "Here's how it runs. One Cloud Run service holds the app and FFmpeg, and streams each run's progress to the browser.",
        ko: "구성입니다. Cloud Run 서비스 하나에 앱과 FFmpeg가 들어 있고, 진행 상황을 브라우저로 실시간 전송합니다.",
      },
      {
        say: "Gemini 3.8 Flash, through the Gemini API, watches, writes, reviews, and runs the final check. Speech-to-Text times the dialogue and re-listens to each silence. Text-to-Speech voices every line.",
        ko: "Gemini 3.8 Flash(Gemini API)가 보고, 쓰고, 검수하고, 최종 점검합니다. Speech-to-Text(Chirp 3)가 대사 시각을 찍고 빈틈을 다시 듣고, Text-to-Speech(Chirp 3 HD)가 문장을 읽습니다.",
      },
      {
        say: "Clips and results live in Cloud Storage, the key in Secret Manager, and Cloud Build ships each release. Each run keeps its work in Cloud Storage, so we scale by adding Cloud Run instances.",
        ko: "영상과 결과는 Cloud Storage, 키는 Secret Manager, 배포는 Cloud Build. 실행마다 결과를 Cloud Storage에 두니, Cloud Run 인스턴스를 늘려 확장합니다.",
      },
    ],
  },
  {
    id: "impact",
    title: "Who it is for",
    titleKo: "누구를 위한 것인가",
    screen: { kind: "slide", page: 12 },
    beats: [
      {
        say: "About two hundred forty-four thousand people in Korea are registered as blind or low-vision, and nearly two in three of the world's blind people live in Asia-Pacific.",
        ko: "국내 등록 시각장애인은 약 24만 4천 명이고, 전 세계 시각장애인 셋 중 둘이 아시아·태평양에 삽니다.",
      },
      {
        say: "A public program already covers Korean releases, so our first buyers are foreign-film distributors and streaming services. Today a human writer and voice cost fifteen to seventy-five dollars a minute.",
        ko: "한국 영화는 이미 공공 지원이 있으니, 첫 고객은 해외 영화 배급사와 스트리밍 서비스입니다. 지금 사람 작가와 성우는 분당 15~75달러입니다.",
      },
    ],
  },
  {
    id: "next",
    title: "Next",
    titleKo: "다음 단계",
    screen: { kind: "slide", page: 13 },
    beats: [
      {
        say: "Next, we test with blind and low-vision listeners and professional describers. Then whole films, split at shot boundaries, one Cloud Run job per scene.",
        ko: "다음은 시각장애 청취자와 전문 해설 작가와의 검증입니다. 그다음 장편: 장면 경계에서 나눠 장면마다 Cloud Run 작업 하나씩.",
      },
      {
        say: "Gapline: descriptions that fit between the lines. Thank you.",
        ko: "Gapline, 대사 사이에 꼭 맞는 해설. 감사합니다.",
      },
    ],
  },
];
