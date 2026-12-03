/**
 * Change words here and rebuild; never edit the generated script. Facts come from the app, the
 * screening page and the deck's sources (README "The problem", deck pages 3, 7, 12, 13). The live
 * run's totals are not recited: one run's counts read as a benchmark they are not (owner,
 * 2026-09-28). Lines about the live run name what any run shows, never its words.
 *
 * Plain English for listeners and a presenter whose first language is not English (owner,
 * 2026-12-02): short sentences, everyday words, one idea each. An app beat's line must fit the
 * beat's slot in the recording, which was timed to the earlier, longer wording.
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
  /** The line as heard: captions, subtitles, timing and the rehearsal voice use this. */
  say?: string;
  /** The line as the presenter reads it: "/" is a short pause inside a sentence, *word* is stressed. */
  read?: string;
  /** The meaning in Korean, for memorizing; not read aloud. */
  ko?: string;
  /** How to say it, in Korean, for the presenter. */
  tone?: string;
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
  /**
   * An app chapter is recorded from the live service; a slide chapter shows one deck page, and
   * the slideshow steps through its beats one caption at a time, so each is one short sentence.
   */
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

export const plainLine = (read: string) => read.replace(/\s*\/\s*/g, " ").replaceAll("*", "");

type WrittenChapter = Omit<Chapter, "beats"> & { beats: Omit<Beat, "say">[] };

const WRITTEN: WrittenChapter[] = [
  {
    id: "hello",
    title: "Hello",
    titleKo: "인사",
    screen: { kind: "slide", page: 1 },
    beats: [
      {
        read: "Hi, I'm *Jeyoon*, / from Grab Your Dream.",
        ko: "안녕하세요, Grab Your Dream의 제윤입니다.",
        tone: "밝게, 심사위원과 눈을 맞추며. 이름 뒤에서 살짝 쉽니다.",
      },
    ],
  },
  {
    id: "hook",
    title: "Listen first",
    titleKo: "먼저 듣기",
    screen: { kind: "app" },
    beats: [
      {
        act: "home",
        read: "Before I *explain* anything, / please *listen* / to seven seconds of a film.",
        ko: "설명보다 먼저, 영화 7초를 들어 주세요.",
        tone: "천천히. 'listen'에 힘을 주고 한 박자 쉽니다.",
      },
      {
        act: "hidePicture",
        read: "Picture *off*. Now you hear / what a *blind* person hears.",
        ko: "화면을 끕니다. 이제 시각장애인이 듣는 그대로 들립니다.",
        tone: "'off'에서 화면이 가려지는 것을 손으로 가리키며.",
      },
      { act: "playOriginal", listen: 7.6 },
      {
        read: "After *'locked'*, / something changes on screen. Did you *notice*?",
        ko: "'locked'라는 말 다음에 화면에서 뭔가 바뀝니다. 눈치채셨나요?",
        tone: "'locked'를 또렷하게. 'notice?'는 끝을 올려 진짜 묻듯이.",
      },
      { act: "playDescribed", listen: 7.6 },
      {
        act: "showPicture",
        read: "The screen says *'Simulation ready'*. That sentence / is *audio description*. Gapline wrote it, / checked it, / voiced it, / and fit it into the *gap* / between the lines.",
        ko: "화면에 'Simulation ready'라고 뜹니다. 이 문장이 화면해설입니다. Gapline이 쓰고, 검수하고, 목소리를 입혀, 대사 사이의 빈틈에 넣었습니다.",
        tone: "'Simulation ready'는 화면 글자를 읽듯 또박또박. 'wrote it, checked it, voiced it'은 같은 박자로 셋을 끊어 말합니다.",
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
        read: "*Audio description* is a voice / that tells *blind* people / what is on the screen.",
        ko: "화면해설은 시각장애인에게 화면에 무엇이 있는지 말해 주는 목소리입니다.",
        tone: "뜻을 알려 주듯 천천히.",
      },
      {
        read: "This September, / after a *ten-year* court case, / Korea's *Supreme Court* made a decision.",
        ko: "지난 9월, 10년에 걸친 소송 끝에 대법원이 판결을 내렸습니다.",
      },
      {
        read: "Showing films / without description and captions / is *discrimination*.",
        ko: "해설과 자막 없이 영화를 상영하는 것은 차별이라고요.",
        tone: "판결을 전하듯 단호하게. 'discrimination'에 힘.",
      },
      {
        read: "But doing this *by hand* / is slow and *expensive*.",
        ko: "그런데 이걸 사람이 손으로 하면 느리고 비쌉니다.",
      },
      {
        read: "One film took about *three months*, / *ten* experts, / and about *ten thousand* dollars.",
        ko: "영화 한 편에 약 3개월, 전문가 10명, 약 1만 달러(약 1,400만 원)가 들었습니다.",
        tone: "숫자 셋을 하나씩 끊어서, 숫자에 힘.",
      },
      {
        read: "Our users are film *producers* and *distributors*, / who now have to *deliver* this.",
        ko: "우리의 사용자는 이제 이것을 납품해야 하는 영화 제작사와 배급사입니다.",
      },
      {
        read: "Gapline gives them a *first version* in *minutes*, / and they can *change* every line.",
        ko: "Gapline은 몇 분 만에 첫 버전을 주고, 그들은 모든 문장을 고칠 수 있습니다.",
        tone: "'minutes'에 힘. 앞의 'three months'와 대비되게.",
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
        read: "Let me show you, *live*. I'll use it / like a *producer*.",
        ko: "라이브로 보여 드리겠습니다. 제작자처럼 써 보겠습니다.",
      },
      {
        act: "chooseClip",
        read: "This clip is from *Tears of Steel*, / an open film. It's a *new* upload. Gapline has *never* seen it.",
        ko: "공개 영화 Tears of Steel의 장면입니다. 새로 올리는 파일이라 Gapline이 한 번도 본 적이 없습니다.",
        tone: "'never'에 힘: 미리 만들어 둔 결과가 아니라는 뜻.",
      },
      {
        act: "generate",
        read: "English narration. I press *Generate*. That's the *only* button.",
        ko: "영어 해설. Generate를 누릅니다. 버튼은 이것 하나입니다.",
        tone: "'Generate'는 버튼이 눌리는 순간에 맞춰.",
      },
      {
        act: "watchStages",
        read: "It starts *now*. It takes a few minutes, / and our time is short, / so we'll *fast-forward*. I'll explain each step / as it goes.",
        ko: "지금 시작합니다. 몇 분 걸리는데 발표 시간이 짧으니 빨리감기 하겠습니다. 단계마다 무슨 일을 하는지 설명하겠습니다.",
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
        read: "*First*, / Speech-to-Text finds every *word* of dialogue. It listens to each gap *again*, / to catch quiet words. At the same time, / *Gemini watches* the whole clip: / the scenes, / the text on screen, / and the sounds. *Then* Gemini *writes* one line / for each gap. A second Gemini *checks* every line / against the picture and the rules. Text-to-Speech *reads* each line, / and we *measure* its length. *Last*, / Gemini checks the whole track / and *rewrites* lines with problems.",
        ko: "먼저 Speech-to-Text가 대사의 모든 단어를 찾습니다. 작은 말소리도 놓치지 않게 빈틈마다 다시 듣습니다. 동시에 Gemini가 영상 전체를 봅니다: 장면, 화면 글자, 소리. 그다음 Gemini가 빈틈마다 한 문장을 씁니다. 두 번째 Gemini가 모든 문장을 화면과 규칙에 비춰 검수합니다. Text-to-Speech가 문장을 읽고, 그 길이를 잽니다. 마지막으로 Gemini가 트랙 전체를 점검하고, 문제가 있는 문장은 다시 씁니다.",
        tone: "First, Then, Last 같은 순서 말에 힘. 오른쪽 목록에서 단계가 바뀌는 데 맞춰 다음 문장으로.",
        note: "영상은 생성 전체를 이 문장 길이에 맞춰 빨리감기합니다. 오른쪽 진행 목록이 위에서 아래로 내려가는 것에 맞춰 말합니다. 말이 밀리면 Space로 잠깐 멈췄다가 이어 갑니다.",
      },
      {
        read: "*Done*. Here's the result.",
        ko: "끝났습니다. 결과를 보죠.",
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
        read: "These tiles are a quick *check*: / how many lines were voiced, / how many *fit* their gap, / and if narration / *talks over* the dialogue.",
        ko: "이 타일은 빠른 점검표입니다. 몇 문장을 읽었는지, 몇 개가 빈틈에 들어갔는지, 해설이 대사와 겹치는지.",
        note: "숫자는 실행마다 다릅니다. 숫자를 읽지 말고 타일 이름만 말합니다.",
      },
      {
        read: "Let's *listen*.",
        ko: "들어 보죠.",
      },
      { act: "playLive", listen: 14 },
      {
        act: "pointTimeline",
        read: "This is how Gapline *sees* the clip. *Picture* on top. *Speech* in the middle. At the bottom, / the *gaps*, / and the lines inside them. Narration only speaks / when *nobody else* does.",
        ko: "Gapline이 영상을 보는 방식입니다. 위는 화면, 가운데는 대사, 아래는 빈틈과 그 안의 문장입니다. 해설은 아무도 말하지 않을 때만 말합니다.",
        tone: "위·가운데·아래를 손으로 짚으며. 마지막 문장은 핵심이니 천천히.",
      },
      {
        act: "pointFinalCheck",
        read: "The *final check* lists / anything still *missing*, / so the producer knows where to look.",
        ko: "최종 점검이 아직 빠진 것을 알려 주니, 제작자는 어디를 봐야 할지 압니다.",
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
        read: "Every line keeps its *history*. The reviewer *rejected* this one / at first.",
        ko: "모든 문장은 이력을 남깁니다. 이 문장은 처음에 검수에서 반려됐습니다.",
      },
      {
        act: "showRejection",
        read: "The reviewer says *what* is wrong, / and *which rule* it breaks, / from Korea's broadcast guideline / or *Netflix's* style guide. Then it *suggests* a fix.",
        ko: "검수는 무엇이 문제인지, 어떤 규칙(방통위 가이드라인, 넷플릭스 스타일 가이드)을 어겼는지 말하고, 수정안을 냅니다.",
      },
      {
        act: "showFit",
        read: "Gemini *rewrites* the line / with that fix, / up to *two* times. Then we voice it, / and check that the audio *fits* its gap.",
        ko: "Gemini가 그 수정안으로 최대 두 번 다시 씁니다. 그리고 낭독한 뒤, 실제 음성이 빈틈에 들어가는지 확인합니다.",
      },
      {
        read: "This is our *design*. The *model* decides / *what* to say. Simple *code* decides *where*, / whether it passes, / and when to *stop*.",
        ko: "이게 우리 설계의 핵심입니다. 무엇을 말할지는 모델이, 어디서 말할지·통과 여부·언제 멈출지는 코드가 정합니다.",
        tone: "발표의 핵심 문장. 'model'과 'code'를 대비해 또박또박, 끝나고 한 박자 쉽니다.",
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
        read: "Gapline runs by *itself*. But a producer can *change* any line. I'll rewrite this one, / about the *dome*.",
        ko: "Gapline은 혼자 끝까지 돕니다. 하지만 제작자는 어떤 문장이든 고칠 수 있습니다. 돔 장면의 이 문장을 고쳐 보겠습니다.",
      },
      {
        act: "typeLong",
        read: "I type my *own* line.",
        ko: "제 문장을 직접 씁니다.",
      },
      {
        act: "saveLong",
        read: "Gapline *voices* it first, / and *measures* it.",
        ko: "Gapline이 먼저 읽어 보고 길이를 잽니다.",
      },
      {
        act: "pointRefusal",
        read: "*Too long*. It tells me / how many *seconds* to cut. It never shortens my words / by *itself*.",
        ko: "너무 깁니다. 몇 초를 줄여야 하는지 알려 줍니다. 제 문장을 마음대로 줄이지 않습니다.",
        tone: "'Too long'은 웃으며 가볍게.",
      },
      {
        act: "typeShort",
        read: "A *shorter* line.",
        ko: "더 짧은 문장.",
      },
      {
        act: "saveShort",
        read: "Now it voices my line, / and Gemini *checks* it / against the picture / and the other lines.",
        ko: "이제 제 문장을 낭독하고, Gemini가 화면과 다른 문장들에 비춰 검수합니다.",
      },
      {
        act: "waitSaved",
        read: "My edit becomes a *new version*. The *original* stays. The report says / a *person* wrote this line.",
        ko: "제 수정은 새 버전이 됩니다. 원본은 그대로 남고, 보고서에는 사람이 쓴 문장이라고 기록됩니다.",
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
        read: "Now my edit is the *selected* version. The original is still here, / in this *menu*.",
        ko: "이제 제 수정본이 선택된 버전입니다. 원본도 이 메뉴에 그대로 있습니다.",
      },
      {
        act: "pointDownloads",
        read: "Here is what the producer *downloads*. The film, / with the description / as its own *audio track*. The narration alone, / for editing. A text file with *timing*. And the script, / as data.",
        ko: "제작자가 내려받는 파일입니다. 해설이 별도 오디오 트랙으로 들어간 영상. 편집용 해설 음성. 시간 정보가 담긴 텍스트 파일(WebVTT). 그리고 데이터 형태의 대본(JSON).",
        tone: "링크를 하나씩 가리키며 항목마다 끊어서.",
      },
      {
        read: "And a *review report* for every line: / its timing, / its length, / the rules it was checked with, / and what is still *missing*.",
        ko: "그리고 문장별 검수 보고서: 시각, 길이, 검수 규칙, 아직 빠진 것까지.",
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
        read: "*Timing* is the hard part. If narration covers a line, / a blind viewer *misses* it. Listen to the *radio call*: / first our *old* mix, / then the *new* one.",
        ko: "어려운 건 타이밍입니다. 해설이 대사를 덮으면 시각장애인은 그 대사를 놓칩니다. 무전을 들어 보세요. 먼저 우리 옛 믹스, 다음이 새 믹스입니다.",
        tone: "'misses'에 힘. 타이밍이 왜 중요한지가 이 문장입니다.",
      },
      { act: "playLaunch", listen: 14.6 },
      {
        read: "Our old narrator *talked over* the radio call. On *long* audio, / speech recognition put those words / *two seconds* early, / so the real spot looked *empty*.",
        ko: "옛 해설은 무전 위에 말했습니다. 긴 오디오를 한 번에 인식하면 그 말이 2초 일찍 찍혀서, 실제 자리가 비어 보였기 때문입니다.",
        tone: "'long'과 'two seconds'에 힘. 다음 문장의 'short'와 짝입니다.",
      },
      {
        read: "Now Gapline finds the gaps *first*, / then listens *again* / to just those *short* parts. That's *fast* and *cheap*, / and the radio call stays *clear*.",
        ko: "이제 Gapline은 빈틈 후보를 먼저 찾고, 그 짧은 부분만 다시 듣습니다. 빠르고 싸게 해결되고, 무전은 깨끗하게 들립니다.",
        tone: "'long'(앞 문장)과 'short'를 대비. 'fast and cheap'은 자신 있게.",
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
        read: "Here is how it runs / on *Google Cloud*.",
        ko: "Google Cloud에서 이렇게 돌아갑니다.",
      },
      {
        read: "The whole app is one *Cloud Run* service, / and it sends progress to the browser / in *real time*.",
        ko: "앱 전체가 Cloud Run 서비스 하나이고, 진행 상황을 브라우저로 실시간 보냅니다.",
      },
      {
        read: "*Gemini* watches, / writes, / reviews, / and does the final check.",
        ko: "Gemini가 보고, 쓰고, 검수하고, 최종 점검을 합니다.",
        tone: "동사 넷을 같은 박자로 끊어서.",
      },
      {
        read: "*Speech-to-Text* finds the words, / and *Text-to-Speech* reads every line.",
        ko: "Speech-to-Text가 대사를 찾고, Text-to-Speech가 모든 문장을 읽습니다.",
      },
      {
        read: "Videos and results are saved / in *Cloud Storage*, / the key is in *Secret Manager*, / and *Cloud Build* deploys each version.",
        ko: "영상과 결과는 Cloud Storage에, 키는 Secret Manager에 두고, Cloud Build가 새 버전을 배포합니다.",
      },
      {
        read: "Each run keeps its files / in Cloud Storage, / so to grow, / we just add more Cloud Run *instances*.",
        ko: "실행마다 파일을 Cloud Storage에 두니, 늘릴 때는 Cloud Run 인스턴스만 더하면 됩니다.",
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
        read: "In Korea, / about *two hundred forty-four thousand* people / are registered as *blind* or low-vision.",
        ko: "국내 등록 시각장애인은 약 24만 4천 명입니다.",
        tone: "큰 숫자는 천천히, 덩어리마다 끊어서.",
      },
      {
        read: "And nearly *two in three* of the world's blind people / live in *Asia-Pacific*.",
        ko: "그리고 전 세계 시각장애인의 셋 중 둘이 아시아·태평양에 삽니다.",
      },
      {
        read: "Korean films already get *public* support, / so our first customers are *foreign*-film distributors / and *streaming* services.",
        ko: "한국 영화는 이미 공공 지원이 있으니, 첫 고객은 해외 영화 배급사와 스트리밍 서비스입니다.",
      },
      {
        read: "Today, / a human writer and voice / cost *fifteen* to *seventy-five* dollars / per *minute*.",
        ko: "지금 사람 작가와 성우는 분당 15~75달러입니다.",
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
        read: "*Next*, / we will test it with *blind* and low-vision listeners, / and with professional description writers.",
        ko: "다음은 시각장애 청취자, 전문 해설 작가와 함께하는 검증입니다.",
      },
      {
        read: "Then *full-length* films: / we split them into scenes, / with one Cloud Run *job* per scene.",
        ko: "그다음은 장편 영화입니다. 장면 단위로 나눠, 장면마다 Cloud Run 작업 하나씩 돌립니다.",
      },
      {
        read: "*Gapline*: / descriptions that fit / *between the lines*. Thank you.",
        ko: "Gapline, 대사 사이에 꼭 맞는 해설. 감사합니다.",
        tone: "태그라인은 천천히, 'between the lines' 앞에서 한 박자. 'Thank you' 뒤 고개 숙여 인사합니다.",
      },
    ],
  },
];

export const TALK: Chapter[] = WRITTEN.map((chapter) => ({
  ...chapter,
  beats: chapter.beats.map((beat) => (beat.read ? { ...beat, say: plainLine(beat.read) } : beat)),
}));
