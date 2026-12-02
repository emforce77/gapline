/**
 * The thirteen earlier Q&A answers stay in docs/FINALIST.md and are linked, not copied, so one
 * answer has one home. Q&A answers use talk.ts's reading marks: "/" a short pause, *word* stressed.
 */

/** Words in the talk and the Q&A that a Korean speaker may not know how to say; [ ] is the stress. */
export const PRONUNCIATION: { term: string; say: string; tip?: string }[] = [
  { term: "Gapline", say: "[갭]라인", tip: "'p'에서 입을 닫고 바로 '라인'" },
  { term: "Grab Your Dream", say: "그[랩] 유어 [드]림" },
  { term: "audio description", say: "[오]디오 디스[크립]션" },
  {
    term: "narration · narrator",
    say: "내[레]이션 · [내]레이터",
    tip: "둘의 강세 자리가 다릅니다",
  },
  { term: "dialogue", say: "[다]이얼로그" },
  { term: "Simulation ready", say: "시뮬[레]이션 [레]디" },
  { term: "Supreme Court", say: "수[프림] 코트" },
  { term: "discrimination", say: "디스크리미[네]이션" },
  { term: "experts", say: "[엑]스퍼츠" },
  { term: "producers · distributors", say: "프로[듀]서즈 · 디스[트리]뷰터즈" },
  { term: "Tears of Steel", say: "[티]어즈 오브 [스틸]" },
  { term: "Gemini", say: "[제]미나이" },
  { term: "Speech-to-Text · Text-to-Speech", say: "[스피]치 투 [텍]스트 · [텍]스트 투 [스피]치" },
  { term: "recognition", say: "레커그[니]션" },
  { term: "guideline", say: "[가]이드라인" },
  { term: "Netflix's", say: "[넷]플릭시즈" },
  { term: "rejected", say: "리[젝]티드" },
  {
    term: "Cloud Run · Cloud Storage · Cloud Build",
    say: "클라우드 [런] · 클라우드 [스토]리지 · 클라우드 [빌]드",
  },
  { term: "Secret Manager", say: "[시]크릿 [매]니저" },
  { term: "instances", say: "[인]스턴시즈" },
  { term: "Asia-Pacific", say: "[에]이자 퍼[시]픽" },
  { term: "low-vision", say: "[로]우 [비]전" },
  { term: "full-length", say: "[풀] 렝스" },
  { term: "conditional · capacity", say: "컨[디]셔널 · 커[패]서티", tip: "질의응답" },
  { term: "Firestore · deployed", say: "[파]이어스토어 · 디[플로]이드", tip: "질의응답" },
  {
    term: "244,000",
    say: "two hundred forty-four thousand",
    tip: "투 헌드레드 포티[포] [싸]우전드",
  },
  { term: "$10,000", say: "ten thousand dollars", tip: "[텐] [싸]우전드 달러즈" },
  {
    term: "$15–75 a minute",
    say: "fifteen to seventy-five dollars per minute",
    tip: "피프[틴]: 'fifty'와 헷갈리지 않게 '틴'에 힘",
  },
  { term: "2 in 3", say: "two in three", tip: "셋 중 둘" },
];

export const FALLBACKS: { when: string; doKo: string; say?: string }[] = [
  {
    when: "말이 영상·자막보다 늦어짐",
    doKo: "Space로 영상을 멈추고 문장을 끝낸 뒤 Space로 다시 재생합니다. 챕터 영상은 끝나면 마지막 화면에서 기다리니, 챕터가 끝날 때마다 따라잡습니다.",
  },
  {
    when: "말이 영상보다 빨리 끝남",
    doKo: "다음 문장으로 넘어가지 말고 화면에서 움직이는 곳을 손으로 가리키며 기다립니다. 다음 자막이 뜨면 이어 갑니다.",
  },
  {
    when: "시간이 30초 이상 밀림",
    doKo: "'Listening twice'(p10) 장을 통째로 건너뜁니다: 그 장에서 ↓를 누르면 재생하지 않고 다음 장(On Google Cloud)으로 갑니다.",
  },
  {
    when: "영상 소리가 안 나옴",
    doKo: "첫 7초와 무전 장면은 소리가 핵심입니다. 스피커 연결을 확인하고, 안 되면 아래 문장으로 내용을 말로 전합니다.",
    say: "In the described version, / a calm voice says 'Simulation ready' / right in that gap.",
  },
  {
    when: "자막이 방해됨",
    doKo: "C로 자막을 끕니다. 끈 동안 슬라이드 장의 →는 바로 다음 장으로 갑니다. 다시 C로 켭니다.",
  },
  {
    when: "슬라이드쇼나 영상이 안 열림",
    doKo: "슬라이드쇼 폴더의 통영상(gapline-demo-day-full-film.mp4)을 VLC로 열고 Space로 멈추며 진행합니다. '한눈에 보기' 표의 '통영상' 열이 장마다 시작 시각입니다.",
  },
  {
    when: "심사위원이 지금 직접 해 보자고 함",
    doKo: "질의 시간에 라이브 링크를 열고 짧은 클립으로 Generate를 누릅니다. 생성은 서버 상태와 영상 내용에 따라 몇 분 걸리니, 진행 목록을 보여 주며 질문을 계속 받습니다.",
    say: "Sure. It takes a few minutes, / so let's start it now / and keep talking while it runs.",
  },
];

export const CHECKLIST: { when: string; items: string[] }[] = [
  {
    when: "전날",
    items: [
      "슬라이드쇼 zip(`gapline-demo-day-slideshow.zip`)을 노트북에 받아 풀고 USB에도 넣습니다. 풀린 `slideshow/` 폴더째 써야 영상이 나옵니다. 와이파이를 끈 채 Chrome으로 열어 처음부터 끝까지 넘겨 봅니다",
      "발음 표의 단어를 소리 내어 읽어 본 뒤, `-voiced.mp4`(내 목소리)로 문장을 귀에 익힙니다",
      "슬라이드쇼를 자막을 켠 채 직접 넘기며 처음부터 끝까지 소리 내어 세 번 이상 맞춰 봅니다. 자막이 그대로 대본입니다",
      "질의응답 때 직접 해 볼 수 있게 라이브 링크와 짧은 클립(`tears-of-steel-lab-25s.mp4`)을 노트북에 둡니다",
    ],
  },
  {
    when: "라운드마다",
    items: [
      "스피커 음량: 첫 7초와 무전 장면이 심사위원에게 들려야 합니다. 노트북 스피커만으로는 부족할 수 있습니다",
      "슬라이드쇼를 전체 화면(F)으로 엽니다. 자막이 보이는지, 첫 영상 장에서 →로 재생, Space로 멈춤이 되는지 확인하고 R로 되감은 뒤 Home으로 표지에 둡니다",
      "라이브 링크 탭을 다른 창에 열어 둡니다(질의응답용). 라운드 5분 전에 한 번 열어 서비스를 깨웁니다",
    ],
  },
];

export const EXTRA_QA: { q: string; a: string; ko: string }[] = [
  {
    q: "Where is generative AI central, not decorative?",
    a: "*Gemini* makes every decision / that needs *eyes* and *language*. It watches the clip, / writes each line, / checks each line against the picture and the rules, / and checks the whole track at the end. Our *code* only measures *time* / and applies the rules.",
    ko: "보고, 쓰고, 검수하고, 최종 점검하는 판단은 전부 Gemini. 코드는 시간 측정과 규칙 집행만.",
  },
  {
    q: "How does it scale?",
    a: "Each run is one request / on a *Cloud Run* instance, / and everything it makes / is saved as files in *Cloud Storage*. Shared records use *conditional* writes, / so more instances means more *capacity*. Full-length films are next: / we split them into scenes, / with one Cloud Run job per scene.",
    ko: "실행 하나 = Cloud Run 요청 하나, 결과는 Cloud Storage 파일. 공유 기록은 조건부 쓰기라 인스턴스를 늘리면 처리량이 는다. 장편은 다음 단계: 장면 단위로 나눠 장면마다 Cloud Run 작업 하나.",
  },
  {
    q: "Do you use Firebase or Firestore?",
    a: "*Not today*. A run is just a set of *files*, / so Cloud Storage was enough. When we add *accounts* / and *team* workspaces, / *Firestore* will be the right place.",
    ko: "지금은 안 씀. 실행 상태가 파일 묶음이라 Cloud Storage로 충분. 계정·팀 작업공간이 생기면 Firestore가 맞는 자리.",
  },
  {
    q: "Was that run really live?",
    a: "*Yes*. It is one real run / on our deployed *Cloud Run* service, / recorded as it happened. We only *fast-forwarded* the waiting, / and the screen shows it. You can try your *own* clip / at the same link, / or we can start one *right now*.",
    ko: "네. 배포된 Cloud Run 서비스에서 실제로 돌린 실행 하나를 그대로 녹화한 것. 기다리는 구간만 빨리감기했고 화면에 표시돼 있다. 같은 링크에서 직접 올려 보거나 지금 바로 돌려 볼 수 있다.",
  },
  {
    q: "What if a producer disagrees with the reviewer?",
    a: "If the reviewer *rejects* my line, / it is not saved. It shows the *reason* / and the *rule*, / and I rewrite it myself. Gapline *never* rewrites a person's words, / and a saved edit is marked / as written by a *person*.",
    ko: "검수가 제 문장을 반려하면 저장되지 않고, 이유와 근거 규칙을 보여 준다. 고치는 건 제작자 본인. Gapline은 사람 문장을 대신 고치지 않고, 저장된 수정은 사람이 쓴 것으로 기록.",
  },
];
