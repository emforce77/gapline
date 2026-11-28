/**
 * The parts of the presenter's script that are not spoken in order: what to do when the talk and
 * the film drift apart, the day's preparation, and the Q&A answers added for the demo-day
 * criteria. script-doc.ts writes them after the talk. The thirteen earlier answers stay in
 * docs/FINALIST.md and are linked, not copied, so one answer has one home.
 */

export const FALLBACKS: { when: string; doKo: string; say?: string }[] = [
  {
    when: "말이 영상보다 늦어짐",
    doKo: "Space로 영상을 멈추고 문장을 끝낸 뒤 다시 재생합니다. 오른쪽 아래 챕터 라벨('5/12' 같은 번호)이 바뀌는 곳에서 다시 맞춥니다.",
  },
  {
    when: "말이 영상보다 빨리 끝남",
    doKo: "다음 문장으로 넘어가지 말고 화면에서 움직이는 곳을 손으로 가리키며 기다립니다. 다음 '화면' 동작이 시작되면 이어 갑니다.",
  },
  {
    when: "시간이 30초 이상 밀림",
    doKo: "'Listening twice'(relisten) 챕터를 통째로 건너뜁니다: 한눈에 보기 표에서 다음 챕터(On Google Cloud)의 시작 시각으로 이동합니다.",
  },
  {
    when: "영상 소리가 안 나옴",
    doKo: "첫 7초와 무전 장면은 소리가 핵심입니다. 스피커 연결을 확인하고, 안 되면 아래 문장으로 내용을 말로 전합니다.",
    say: "In the described version, a calm voice says 'Simulation ready' right in that pause.",
  },
  {
    when: "노트북에서 영상이 안 열림",
    doKo: "USB·휴대폰 사본을 다른 플레이어(VLC)로 엽니다. 대본과 시각은 같습니다.",
  },
  {
    when: "심사위원이 지금 직접 해 보자고 함",
    doKo: "질의 시간에 라이브 링크를 열고 짧은 클립으로 Generate를 누릅니다. 생성은 서버 상태와 영상 내용에 따라 몇 분 걸리니, 진행 목록을 보여 주며 질문을 계속 받습니다.",
    say: "Happy to. It takes a few minutes, so let's start it now and keep talking while it runs.",
  },
];

export const CHECKLIST: { when: string; items: string[] }[] = [
  {
    when: "전날",
    items: [
      "발표 영상(`gapline-demo-day.mp4`)을 노트북 로컬·휴대폰·USB에 저장하고, 오프라인에서 재생되는지 확인합니다",
      "연습본(`-rehearsal.mp4`, 영어·한국어 자막)을 보며 처음부터 끝까지 세 번 이상 맞춰 봅니다",
      "질의응답 때 직접 해 볼 수 있게 라이브 링크와 짧은 클립(`tears-of-steel-lab-25s.mp4`)을 노트북에 둡니다",
    ],
  },
  {
    when: "라운드마다",
    items: [
      "스피커 음량: 첫 7초와 무전 장면이 심사위원에게 들려야 합니다. 노트북 스피커만으로는 부족할 수 있습니다",
      "영상 플레이어를 전체 화면으로, 자막은 끈 상태로 첫 프레임에 멈춰 둡니다. Space로 멈춤·재생이 되는지 확인합니다",
      "라이브 링크 탭을 다른 창에 열어 둡니다(질의응답용). 라운드 5분 전에 한 번 열어 서비스를 깨웁니다",
    ],
  },
];

export const EXTRA_QA: { q: string; a: string; ko: string }[] = [
  {
    q: "Where is generative AI central, not decorative?",
    a: "Gemini does every judgment that needs eyes and language: it watches the clip, writes each line, reviews each draft against the picture and the guidelines, and checks the whole track at the end. Code only measures time and enforces the rules Gemini reports against.",
    ko: "보고, 쓰고, 검수하고, 최종 점검하는 판단은 전부 Gemini. 코드는 시간 측정과 규칙 집행만.",
  },
  {
    q: "How does it scale?",
    a: "Each run is one request on a Cloud Run instance, and everything it produces is files in Cloud Storage. Records that several instances share use conditional writes, so adding instances adds capacity. Whole films are the next step: split at shot boundaries, one Cloud Run job per scene.",
    ko: "실행 하나 = Cloud Run 요청 하나, 결과는 Cloud Storage 파일. 공유 기록은 조건부 쓰기라 인스턴스를 늘리면 처리량이 는다. 장편은 다음 단계: 장면 경계에서 나눠 장면마다 Cloud Run 작업 하나.",
  },
  {
    q: "Do you use Firebase or Firestore?",
    a: "Not today. A run's state is a set of files, so Cloud Storage with conditional writes was enough, and ownership is tied to the browser that uploaded. Firestore becomes the right place once we add accounts and shared team workspaces.",
    ko: "지금은 안 씀. 실행 상태가 파일 묶음이라 Cloud Storage 조건부 쓰기로 충분. 계정·팀 작업공간이 생기면 Firestore가 맞는 자리.",
  },
  {
    q: "Was that run really live?",
    a: "Yes. The film is one run on our deployed Cloud Run service, recorded as it happened: upload, generate, review, my edit, downloads. Only the waiting is fast-forwarded, and the film says so. You can upload your own clip from your phone at the same link, or we can start one right now.",
    ko: "네. 영상은 배포된 Cloud Run 서비스에서 실제로 돌린 실행 하나를 그대로 녹화한 것(업로드·생성·검수·수정·다운로드). 기다리는 구간만 빨리감기했고 화면에 표시돼 있다. 같은 링크에서 폰으로 올려 보거나 지금 바로 돌려 볼 수 있다.",
  },
  {
    q: "What if a producer disagrees with the reviewer?",
    a: "The reviewer can turn my line down, and then it isn't saved: it shows the reason and the rule behind it, and I rewrite it myself. Gapline never rewrites a person's words, and a saved edit is recorded as written by a person.",
    ko: "검수가 제 문장을 반려하면 저장되지 않고, 이유와 근거 규칙을 보여 준다. 고치는 건 제작자 본인. Gapline은 사람 문장을 대신 고치지 않고, 저장된 수정은 사람이 쓴 것으로 기록.",
  },
];
