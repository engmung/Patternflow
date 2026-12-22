import type { SceneCopy } from "../copy";
import type { GuideLang } from "../store";

// Make · 01 Community — every word of the chapter, in both languages. Step N here
// is shown while step N of scenes/community.ts is on stage; the two lists
// must be the same length. The chapter's name on the rail and in the
// opening's list is copy/make.ts's opening.chapters[0].
//
// Written for doing: each step says what to do and why. Where the desk is up
// the reader does it in the practice community beside the words (a replica of
// the real UI, desk/community/), with the pointer showing the way
// (tutorials/community.ts); elsewhere the step shows the real site's screens
// (CommunityShots.tsx). So the words hold for both: they are about the real
// community, which the practice copies.
//
// Checked against the community's code (web/src/components/community/**,
// web/src/app/community/**, web/src/lib/community/**) and the live site.
// Button names stay in English in both languages — they are the UI's words.
//
//   0 the wall          hover to play, the wheel turns a knob (K1–K4 across)
//   1 .h                what can go on a board: .h, Flashable now
//   2 one pattern       ↗ Send to my Patternflow → Send over Wi-Fi (no account)
//   3 your deck         the bar at the bottom: +, drop a card, order, ✕,
//                       Send to my board (on a phone, ▦ → Build) → Send over
//                       Wi-Fi (up to firmware v3.10.4 that drops the order,
//                       but the .zip keeps it)
//   4 other decks       the Decks page: Install to my board, Copy into my deck
//   5 open in the Lab   a copy, marked as a fork — which is 02

const en: SceneCopy = {
  num: "01",
  title: "The community",
  lede: "Put other people’s patterns on your board, one by one or a whole deck at once. The practice community on wide screens sends nothing to your board.",
  steps: [
    {
      kicker: "Patterns",
      title: "Play patterns in your browser.",
      body: [
        "Browse community.patternflow.work without an account. With a mouse, hover over a card to play it, and roll the wheel to turn a knob: the picture’s four zones are K1 to K4, left to right.",
        "On a phone the cards don’t move. Tap one to play it on its own page.",
      ],
      extra: "communityShots",
    },
    {
      kicker: ".h",
      title: "Look for the .h badge.",
      body: [
        "Press Flashable now to see only patterns with a .h badge, ready for your board.",
        "Your browser plays patterns in JavaScript, but your board runs C++ and needs each pattern’s firmware header, the .h file.",
      ],
      note: "A pattern with only JS doesn't have to wait for its author. Anyone can make the .h — in Pattern Lab — and propose it on the pattern's own page. I don't think anyone has yet.",
      extra: "communityShots",
    },
    {
      kicker: "One pattern",
      title: "Send one pattern to your board.",
      body: [
        "Open a public pattern with a .h, press ↗ Send to my Patternflow, then Send over Wi-Fi. No account or cable needed.",
        "Your board’s Patterns page opens and installs the pattern. Hold K4 to find it in the list.",
      ],
      warn: "Use the same Wi-Fi as your board. On Android, first hold K2 and enter the IP from NETWORK in Board address.",
      extra: "communityShots",
    },
    {
      kicker: "Your deck",
      title: "Make a deck and set its order.",
      body: [
        "Press + on a .h card to add it to your deck: up to 20 patterns, kept in this browser.",
        "With a mouse, you can drag cards to the bottom bar instead. Drag to reorder or drop on ✕ to remove, then press Send to my board.",
        "On a phone, tap ▦ at the top, reorder with ↑ and ↓, then tap Build.",
        "Sign in to build the deck, then press Send over Wi-Fi.",
      ],
      fix: "On firmware v3.10.4 or earlier, Send over Wi-Fi loses the order. Use ↓ .zip (Download .zip instead on a phone), then Upload the unopened .zip on the board’s Patterns page.",
      extra: "communityShots",
    },
    {
      kicker: "Other decks",
      title: "Install a shared deck.",
      body: [
        "Open a public deck in Decks and press Install to my board to keep its order. No account needed. Basics from Play 03 is under Ships with Patternflow.",
        "To change the order first, press Copy into my deck. This replaces your deck, so press again to confirm if it has patterns.",
      ],
      extra: "communityShots",
    },
    {
      kicker: "Make it yours",
      title: "Open a pattern in the Lab.",
      body: [
        "On someone else’s pattern, press Open in Pattern Lab to get a copy, even without a .h. Share publishes it as a fork linked to the original.",
        "On your own post, press Edit in Pattern Lab, then Update to change the original.",
        "The Lab at community.patternflow.work keeps its own drafts, with earlier work under Recent ▾.",
      ],
      note: "Open someone's pattern and change it, and it's a fork. I made the Lab mark that by itself, so now and then it marks one that isn't.",
      extra: "communityShots",
    },
  ],
};

const ko: SceneCopy = {
  num: "01",
  title: "커뮤니티",
  lede: "다른 사람이 만든 패턴을 하나씩 또는 덱째로 보드에 올려요. 넓은 화면의 연습용 커뮤니티에서는 보드로 전송되지 않아요.",
  steps: [
    {
      kicker: "패턴 목록",
      title: "브라우저에서 패턴을 재생해요.",
      body: [
        "community.patternflow.work는 계정 없이 둘러봐도 돼요. 카드에 마우스를 올리면 재생되고, 그림 위에서 휠을 굴리면 그 자리의 노브가 돌아가요. 왼쪽부터 K1, K2, K3, K4 순서예요.",
        "폰에선 카드가 움직이지 않아요. 눌러서 패턴 페이지를 열면 재생돼요.",
      ],
      extra: "communityShots",
    },
    {
      kicker: ".h",
      title: ".h 표시를 찾아요.",
      body: [
        "Flashable now를 누르면 .h 표시가 붙은 패턴만 보여요. 보드에 바로 올릴 수 있는 패턴이에요.",
        "브라우저에서는 자바스크립트로 재생하지만, 보드는 C++로 돌아가서 펌웨어 헤더인 .h 파일이 필요해요.",
      ],
      note: "JS만 있는 패턴이라고 주인이 .h를 붙여 줄 때까지 기다릴 필요는 없다. 누구든 패턴 랩에서 직접 만들어 그 패턴 페이지에 제안하면 된다. 아직 해 본 사람은 없는 것 같지만.",
      extra: "communityShots",
    },
    {
      kicker: "패턴 하나",
      title: "패턴 하나를 보드로 보내요.",
      body: [
        ".h가 있는 공개 패턴을 열고 ↗ Send to my Patternflow를 누른 뒤 Send over Wi-Fi를 누르세요. 계정도 케이블도 필요 없어요.",
        "보드의 Patterns 페이지가 열리고 패턴이 설치돼요. K4를 꾹 눌러 목록에서 찾아보세요.",
      ],
      warn: "보드와 같은 와이파이에 연결하세요. 안드로이드라면 먼저 K2를 꾹 눌러 NETWORK에 뜬 IP를 Board address에 넣어요.",
      extra: "communityShots",
    },
    {
      kicker: "내 덱",
      title: "덱을 만들고 순서를 정해요.",
      body: [
        ".h가 있는 카드의 +를 누르면 내 덱에 담겨요. 이 브라우저에 20개까지 저장돼요.",
        "마우스로는 카드를 아래 덱 바에 끌어다 놓아도 돼요. 칸을 끌면 순서가 바뀌고 ✕ 위에 놓으면 빠져요. 다 됐으면 Send to my board를 눌러요.",
        "폰에선 위쪽 ▦를 열고 ↑와 ↓로 순서를 바꾼 뒤 Build를 눌러요.",
        "로그인해서 덱을 빌드한 뒤 Send over Wi-Fi를 눌러요.",
      ],
      fix: "펌웨어 v3.10.4 이하에서 Send over Wi-Fi로 보내면 순서가 빠져요. ↓ .zip(폰에선 Download .zip instead)으로 받아 압축을 풀지 말고 보드의 Patterns 페이지에서 Upload로 올리세요.",
      extra: "communityShots",
    },
    {
      kicker: "공개 덱",
      title: "공개 덱을 보드에 설치해요.",
      body: [
        "Decks에서 공개 덱을 열고 Install to my board를 누르세요. 계정 없이도 순서 그대로 설치돼요. 연주 03장에서 본 Basics는 Ships with Patternflow 아래에 있어요.",
        "순서를 바꿔 보내려면 Copy into my deck을 눌러요. 내 덱에 패턴이 있으면 한 번 더 눌러야 새 덱으로 덮어써요.",
      ],
      extra: "communityShots",
    },
    {
      kicker: "내 것으로",
      title: "패턴을 랩에서 열어요.",
      body: [
        "다른 사람의 패턴에서 Open in Pattern Lab을 누르면 .h가 없어도 복사본이 열려요. Share로 올리면 원본과 연결된 내 포크가 돼요.",
        "내가 올린 패턴은 Edit in Pattern Lab으로 열고 Update를 누르면 원본이 바뀌어요.",
        "community.patternflow.work의 랩은 초안을 따로 저장해요. 거기서 하던 작업은 Recent ▾에서 찾아요.",
      ],
      note: "남의 패턴을 열어 고치면 포크가 된다. 표시는 랩이 알아서 붙이게 해 두었는데, 그래서 가끔 포크가 아닌 데도 붙는다.",
      extra: "communityShots",
    },
  ],
};

export const COMMUNITY_COPY: Record<GuideLang, SceneCopy> = { en, ko };
