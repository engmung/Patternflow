import type { ClosingCopy, OpeningCopy } from "../copy";
import type { GuideLang } from "../store";

// The Make guide's own words (/guide/make): its title for search and
// sharing, the opening and the end. The chapters' words are beside this file
// (community.ts, lab.ts); the small print every guide shares — "From the
// maker", "Stuck here?" — is copy.ts's `ui`. Sound and MIDI are a guide of their own
// (copy/audio.ts); the ones still to come (MQTT, Clock, Performance,
// Editions) join this one as chapters.

export type MakeCopy = {
  meta: { title: string; description: string };
  /** The guide's name: in the hub, and where a "Stuck here?" issue says the reader was. */
  name: string;
  opening: OpeningCopy;
  next: ClosingCopy;
};

const en: MakeCopy = {
  meta: {
    title: "Make your own Patternflow patterns",
    description:
      "Find patterns and decks in the practice community. Make your own in Pattern Lab with a practice AI. Try layers, Graphic Export and Director.",
  },
  name: "Make",
  opening: {
    kicker: "The guide · Make",
    title: "Make your own.",
    lede: "Pick a pattern or a whole deck from the community. Then make your own pattern in Pattern Lab and send it to your board.",
    scroll: "Scroll",
    chapters: ["Community", "Pattern Lab"],
    back: { label: "All guides", to: "hub" },
  },
  next: {
    title: "What’s next?",
    lede: "With the Audio edition, you can use sound or MIDI to move your pattern.",
    groups: [
      { label: "The Audio guide", items: ["A browser tab, the microphone, MIDI & your DAW"], to: "audio" },
      { label: "Coming to the Make guide", items: ["Editions", "MQTT", "Clock", "Performance"], later: true },
    ],
    until: "While you wait, see what each edition can do.",
    links: [
      { label: "Editions", href: "/editions" },
      { label: "Features", href: "/features" },
    ],
    report: { title: "stuck", where: "The Make guide, somewhere not listed" },
  },
};

const ko: MakeCopy = {
  meta: {
    title: "패턴플로우 내 패턴 만들기",
    description:
      "연습용 커뮤니티에서 패턴과 덱을 찾아요. 패턴 랩에서 연습용 AI와 내 패턴을 만들고 레이어, 그래픽 익스포트와 디렉터도 써 봐요.",
  },
  name: "만들기",
  opening: {
    kicker: "가이드 · 만들기",
    title: "내 패턴을 만들어요.",
    lede: "커뮤니티에서 패턴을 하나 고르거나 덱째로 가져와요. 그다음엔 패턴 랩에서 내 패턴을 만들어 보드로 보내요.",
    scroll: "스크롤",
    chapters: ["커뮤니티", "패턴 랩"],
    back: { label: "가이드 전체", to: "hub" },
  },
  next: {
    title: "다음엔 뭘 해 볼까요?",
    lede: "오디오 에디션으로 소리나 MIDI에 맞춰 내 패턴을 움직여 보세요.",
    groups: [
      { label: "오디오 가이드", items: ["브라우저 탭 소리, 마이크, MIDI와 DAW"], to: "audio" },
      { label: "만들기 가이드에 추가할 챕터", items: ["에디션", "MQTT", "시계", "퍼포먼스"], later: true },
    ],
    until: "그동안은 에디션별 기능을 먼저 둘러보세요.",
    links: [
      { label: "Editions", href: "/editions" },
      { label: "Features", href: "/features" },
    ],
    report: { title: "stuck", where: "만들기 가이드 어딘가 (단계 없음)" },
  },
};

export const MAKE_COPY: Record<GuideLang, MakeCopy> = { en, ko };
