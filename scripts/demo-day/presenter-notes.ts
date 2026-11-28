/**
 * The parts of the presenter's script that are not spoken in order: what to do when the live
 * service does something else, the day's preparation, and the Q&A answers added for the demo-day
 * criteria. script-doc.ts writes them after the talk. The thirteen earlier answers stay in
 * docs/FINALIST.md and are linked, not copied, so one answer has one home.
 */

export const FALLBACKS: { when: string; doKo: string; say?: string }[] = [
  {
    when: "결과 챕터에 왔는데 생성이 아직 진행 중",
    doKo: "단계 목록을 가리키며 아래 문장을 말하고 기다립니다. 2분 넘게 남았으면 브라우저 B의 미리 만든 결과(같은 클립)로 넘어가 result·edit·downloads를 그대로 진행합니다.",
    say: "It's in the final check now. Each stage streams live from Cloud Run.",
  },
  {
    when: "편집 저장 시 'visitor_busy' 류 안내 (방문자당 동시 작업 1개)",
    doKo: "생성이 끝나기 전에 편집을 누른 경우입니다. 생성이 끝날 때까지 기다리거나 브라우저 B에서 편집합니다.",
  },
  {
    when: "제작자 문장이 검수에서 반려",
    doKo: "반려 이유(Why)를 읽어 주고 다운로드로 넘어갑니다. 실패가 아니라 기능입니다.",
    say: "The reviewer can say no to me too. It tells me why, and I decide.",
  },
  {
    when: "업로드 준비가 1분 넘게 걸림",
    doKo: "다음 문장으로 넘어가지 말고, 클립 설명 문장을 천천히 말하며 기다립니다. 3분이 넘으면 브라우저 B의 업로드 페이지로 갑니다.",
  },
  {
    when: "와이파이·서비스 오류로 화면이 안 뜸",
    doKo: "노트북의 백업 영상을 열어 지금 챕터의 '영상' 시각으로 이동해 같은 대본으로 계속합니다. 영상은 라이브와 같은 순서·같은 문장입니다.",
    say: "Let me switch to the recording of this exact flow; the live link stays on the slide.",
  },
  {
    when: "live-status가 canStart:false (그날 한도 소진)",
    doKo: "Generate를 누르지 말고 브라우저 B의 미리 만든 결과로 업로드 장면을 대신합니다. 한도는 매일 00:00 UTC(싱가포르 08:00)에 초기화됩니다.",
  },
  {
    when: "시간이 30초 이상 밀림",
    doKo: "'Listening twice'(relisten) 챕터를 통째로 건너뜁니다(약 −54초). 그다음은 downloads의 두 번째 문장을 뺍니다.",
  },
];

export const CHECKLIST: { when: string; items: string[] }[] = [
  {
    when: "전날",
    items: [
      "(선택, 직접 결정) 콜드 스타트를 아예 없애려면 행사 당일만 `gcloud run services update scene-ad --min-instances 1 --region asia-northeast3 --project ai-text-revision-service`. 켜 둔 시간만큼 대기 인스턴스 유휴 요금이 나가므로(카드 비용 때문에 0으로 되돌린 설정), 켰다면 행사 직후 `--min-instances 0`으로 되돌립니다. 끄고 가도 라운드 직전 데우기로 충분합니다",
      "백업 영상을 노트북 로컬과 휴대폰 양쪽에 저장하고, 오프라인에서 재생되는지 확인합니다",
      "업로드할 클립 `tears-of-steel-lab-25s.mp4`를 노트북 바탕화면에 둡니다",
      "브라우저 B(크롬 다른 프로필)에서 같은 클립을 미리 Generate 해 둡니다. 편집 대체용입니다",
    ],
  },
  {
    when: "라운드마다",
    items: [
      "라운드 5분 전에 랜딩 페이지를 한 번 열어 서비스를 깨웁니다 (콜드 스타트 대비, 무료)",
      "`/api/live-status`가 `canStart:true`인지 확인합니다 (공용 일일 한도)",
      "브라우저 A 탭: 랜딩, 샘플(`/p/tos-opening`), `/screening`을 미리 열어 둡니다. 업로드 탭은 시연 중에 새로 엽니다",
      "스피커 음량: 훅의 7초가 심사위원에게 들려야 합니다. 노트북 스피커만으로는 부족할 수 있습니다",
      "슬라이드(p3·p7·p12·p13)는 별도 창에 띄워 두고 Alt+Tab으로 오갑니다",
      "타이머를 켭니다: Generate는 1:05 전후, 결과 챕터는 약 6:15입니다. 2026-11-28 리허설에서 25초 클립 생성에 9분 13초가 걸렸으니(검수 단계가 대부분), 결과 챕터에서 아직 진행 중일 가능성을 기본으로 생각하고 브라우저 B를 띄워 둡니다",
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
    q: "Was that upload really live?",
    a: "Yes. The clip went to the deployed Cloud Run service a few minutes ago. You can upload your own clip from your phone at the same link; each upload is private to the browser that made it. The only thing prepared in advance is the sample.",
    ko: "네, 방금 배포된 서비스에 올린 것. 같은 링크에서 폰으로 직접 올려 볼 수 있고, 업로드는 올린 브라우저만 열 수 있다. 미리 준비한 건 샘플뿐.",
  },
  {
    q: "What if a producer disagrees with the reviewer?",
    a: "The reviewer can turn my line down, and then it isn't saved: it shows the reason and the rule behind it, and I rewrite it myself. Gapline never rewrites a person's words, and a saved edit is recorded as written by a person.",
    ko: "검수가 제 문장을 반려하면 저장되지 않고, 이유와 근거 규칙을 보여 준다. 고치는 건 제작자 본인. Gapline은 사람 문장을 대신 고치지 않고, 저장된 수정은 사람이 쓴 것으로 기록.",
  },
];
