import type { GuideLang, GuidePageId, GuideScreen } from "./store";
import type { ConsolePage } from "./ConsoleWindow";
import type { BuildCard } from "./build/cards";

// Every word the Play guide says (/guide/play), in both languages. Scenes
// and steps line up with SCENES in scenes.ts one-to-one: step N of a scene's
// copy is shown while step N of its script is on stage. The other guides'
// words are in copy/: build.ts for Build; make.ts for Make, with
// community.ts and lab.ts for its chapters; hub.ts for /guide itself. The
// types and `ui` here are shared by all of them.

export type Extra =
  | "flashButton"
  | "bootSeq"
  | "wifiShots"
  | "deckFan"
  | "installFlow"
  | "consoleDesktop"
  | "consolePhone"
  | "consoleTour"
  // The make page (copy/community.ts, copy/lab.ts): CommunityShots.tsx,
  // LabShots.tsx, LabWindow.tsx.
  | "communityShots"
  | "labShots"
  | "labWindow"
  // The build page (copy/build.ts): build/BuildCards.tsx.
  | `build:${BuildCard}`
  // The audio page (copy/audio.ts): the way to the edition shelf
  // (Extras.tsx), the extension's real editor in its demo mode, driving the
  // board on the stage (EditorWindow.tsx), and real captures and photos, a
  // set a step (AudioShots.tsx).
  | "editionsLink"
  | "editorLive"
  | `audioShots:${AudioShotSet}`;

/**
 * The Audio guide's captures and photos, a set a step (AudioShots.tsx): the
 * extension's popup, the two microphone photos, the console's Audio and MIDI
 * pages, rtpMIDI and Live.
 */
export type AudioShotSet =
  | "popup"
  | "popupStates"
  | "micPart"
  | "micWiring"
  | "micSeated"
  | "audioIn"
  | "audioInMap"
  | "audioInNoMic"
  | "rtpmidi"
  | "liveRemote"
  | "midiPage"
  | "midiSession";

export type StepCopy = {
  kicker: string;
  title: string;
  body: string[];
  /** The maker, aside. */
  note?: string;
  /** A caution worth its own line. */
  warn?: string;
  extra?: Extra;
};

export type SceneCopy = {
  /**
   * "01": the chapter's place in its guide. The Audio guide's sections have
   * none — they are in no order — and wherever the number would stand (the
   * chapter's head, the rail, the opening's list, a "Stuck here?" issue)
   * there is nothing.
   */
  num?: string;
  title: string;
  lede: string;
  /**
   * The one thing the chapter needs first, as a link under its lede — the
   * Audio guide's sections each open cold, and say "Needs the Audio edition"
   * with the way to it (href: "#edition").
   */
  needs?: { label: string; href: string };
  steps: StepCopy[];
};

/** A page's first screen (pages.ts). */
export type OpeningCopy = {
  kicker: string;
  title: string;
  lede: string;
  scroll: string;
  /** The chapters' names, in order: the opening's list and the rail. */
  chapters: string[];
  /**
   * The Audio guide: the list in two groups, each under its label — the one
   * chapter that comes first (pages.ts PageChapter.first), then the rest, in
   * any order.
   */
  groups?: { first: string; rest: string };
  /** A quiet link to another page of the guide (or the hub), under the chapter list. */
  back?: { label: string; to: GuideScreen };
};

/** A page's last screen: what comes next. */
export type ClosingCopy = {
  title: string;
  lede: string;
  /**
   * The guides still to come. A group with `to` is a guide that exists: the
   * whole group links to that page. `later` sets a group as a list of names,
   * three across.
   */
  groups: { label: string; items: string[]; to?: GuidePageId; later?: boolean }[];
  until: string;
  links: { label: string; href: string }[];
  /** The end's "Stuck somewhere else?" issue: its title and where (default: ui.report's). */
  report?: { title: string; where: string };
};

export type GuideCopy = {
  meta: { title: string; description: string };
  /** The guide's name: in the hub, and where a "Stuck here?" issue says the reader was. */
  name: string;
  brand: string;
  /** The other language's name; where it goes is the page's (pages.ts). */
  langSwitch: { label: string };
  opening: OpeningCopy;
  flash: SceneCopy;
  knobs: SceneCopy;
  patterns: SceneCopy;
  console: SceneCopy;
  next: ClosingCopy;
  ui: {
    noteBy: string;
    /** The WIP chip's tooltip, beside the brand. */
    wip: string;
    /** The chapter rail at the top, for assistive tech. */
    chapters: string;
    /** The "Stuck here?" links (report.ts). */
    report: { step: string; hint: string; general: string; generalTitle: string; generalWhere: string };
    /** On a Build card: play the step's motion on the stage again. */
    replay: string;
    flashUnsupported: string;
    openDecks: string;
    deviceAddress: string;
    bootSteps: [string, string, string];
    /** The line under "Format pattern storage?" in the Patterns page's confirm. */
    install: { confirm: string };
    tourLabel: string;
    /** The tour's tabs: a console page each. */
    pages: { id: ConsolePage; title: string; body: string }[];
  };
};

const en: GuideCopy = {
  meta: {
    title: "How to play Patternflow",
    description:
      "Flash the ESP32 and try the four knobs on a working Patternflow here. Install patterns over Wi-Fi and open the board's console.",
  },
  name: "Play",
  brand: "Patternflow",
  langSwitch: { label: "한국어" },
  opening: {
    kicker: "The guide · Play",
    title: "Try the four knobs.",
    lede: "Turn K1 at the top right to change the colour of Origin. You can play here while you set up your own board and install patterns.",
    scroll: "Scroll",
    chapters: ["Flash", "Knobs", "Patterns", "Console"],
    back: { label: "All guides", to: "hub" },
  },
  flash: {
    num: "01",
    title: "Flash the ESP32",
    lede: "The first time, put the board in download mode and flash the firmware. For Wi-Fi, either set it up over USB right after or skip it and use the K2 hotspot once powered on.",
    steps: [
      {
        kicker: "The ESP32",
        title: "Lift out the ESP32-S3.",
        body: [
          "Slide the back cover off sideways. Gently lift the ESP32-S3 straight up out of the sockets on the board inside. This little module runs Patternflow.",
        ],
        note: "Built it yourself and haven't seated it yet? Even better. Skip ahead.",
      },
      {
        kicker: "Hold it like this",
        title: "Antenna up, ports toward you.",
        body: ["Hold the module with both USB-C ports at the bottom. Use this view to tell left from right in the next step."],
      },
      {
        kicker: "The left port",
        title: "Use the left port marked USB.",
        body: [
          "Connect it to your computer with a USB-C data cable.",
          "The right port (UART) is for Arduino IDE. The browser can flash through it, but the Wi-Fi step won't appear.",
        ],
        warn: "Nothing shows up at all? It's almost always a charge-only cable. Try another one first.",
      },
      {
        kicker: "Download mode",
        title: "Hold BOOT, tap RST, let go.",
        body: [
          "Do this before you press anything on this page for the first flash. Keep BOOT down while you press and release RST. Release BOOT. The board is ready for the firmware.",
        ],
        warn: "Flashing in download mode erases installed patterns and saved Wi-Fi. The flasher treats every board as new. That's fine for a first build. If Patternflow is already running, update over Wi-Fi from Update in its console.",
        extra: "bootSeq",
      },
      {
        kicker: "Flash",
        title: "Flash Patternflow.",
        body: [
          "In desktop Chrome or Edge, press Flash Patternflow. Choose USB JTAG/serial debug unit and follow the dialog. The screens below the button show each step. It takes about two minutes.",
          "No port in the list? Hold BOOT and tap RST again. Release BOOT and press Flash Patternflow again.",
        ],
        extra: "flashButton",
      },
      {
        kicker: "Wi-Fi (USB)",
        title: "Set up Wi-Fi over USB, or skip it.",
        body: [
          "You don't have to set up Wi-Fi over USB. You can skip this step and connect from your phone through the panel's K2 hotspot after powering on (last step of this chapter), which many people find easier.",
          "To set it up over USB now: if no Wi-Fi prompt appeared, that's normal. Close the dialog, press RST once, click Flash Patternflow again and pick the same port to open the Patternflow menu. If it still doesn't show up, just skip ahead.",
          "Choose Connect to Wi-Fi, enter your 2.4 GHz network name (case-sensitive) and password, then press Connect.",
        ],
        warn: "2.4 GHz only. The ESP32 can't see 5 GHz networks. If the menu still doesn't appear or you prefer the hotspot, go straight to Power and connect with K2 instead.",
        extra: "wifiShots",
      },
      {
        kicker: "Power",
        title: "Seat the ESP32 and power up.",
        body: [
          "Unplug the USB cable. Match the ESP32 to the outline printed on the board and press it into the sockets. Slide the back cover on.",
          "Connect the power cable from J4 to your power bank. Power goes in through J4 only, never through the ESP32's USB ports.",
        ],
        note: "A red, squarish pattern comes on. That's Origin: the first pattern I ever made.",
      },
      {
        kicker: "Wi-Fi (hotspot)",
        title: "Hold K2 to check Wi-Fi or join the hotspot.",
        body: [
          "Hold K2, the top-left knob, for one second. CONNECTED and an address mean you're already on Wi-Fi, so move on to the next chapter.",
          "If you skipped USB Wi-Fi or it didn't connect, the panel starts its own network: two lines showing HOTSPOT and a name like patternflow-a1b2.",
          "Join that network on your phone or laptop (password: patternflow) and open http://192.168.4.1/. Stay connected even if your phone says there's no internet.",
          "On Wi-Fi, pick your 2.4 GHz network from the list, enter its password and press Save. The panel shows JOINED and its new address, or tells you why it couldn't connect.",
        ],
        warn: "No status on K2 or no network in the list? The hotspot takes about 15 seconds to appear after power-on. Refresh the list or switch Wi-Fi off and on, and match the name on K2 exactly.",
      },
    ],
  },
  knobs: {
    num: "02",
    title: "Four knobs",
    lede: "Turn a knob or tap it to play. Hold it for a second to open its own screen.",
    steps: [
      {
        kicker: "The numbers",
        title: "They start at the top right.",
        body: ["K1 top right, K2 top left, K3 bottom right, K4 bottom left. Not the order you'd guess."],
        note: "Why the top right? Think about how it was built. I didn't plan it — and never got round to changing it.",
      },
      {
        kicker: "Turn",
        title: "Turn K1 to change the colour.",
        body: [
          "Slide K1 or drag the orange dot around the knob. Watch the name and value. Tap the knob to press it or hold for one second to open its screen.",
          "The controls vary by pattern. On Origin, K2 sets speed. K3 changes the tiling and K4 the wave frequency.",
        ],
      },
      {
        kicker: "Press",
        title: "Tap K1 to return to red.",
        body: [
          "Each pattern decides what a tap does. On Origin it resets just that knob. K1 returns to red. K2 sets the speed to 0 and stops the motion. K3 goes back to the first tiling and K4 to the lowest frequency.",
        ],
      },
      {
        kicker: "Hold K1",
        title: "Set the brightness.",
        body: [
          "Hold any knob for one second to open its device screen. For brightness, hold K1 and then turn it. Press K1 or wait five seconds to return.",
        ],
      },
      {
        kicker: "Hold K2",
        title: "Find the board's IP address.",
        body: [
          "Hold K2 to see the Wi-Fi status and IP address on two lines. Use that address to open the console on your phone.",
          "Turn K1 here to put the panel to sleep. Turn any knob to wake it.",
        ],
      },
      {
        kicker: "Hold K3",
        title: "See the knob numbers.",
        body: ["Hold K3 to show all four numbers on the panel. Turn a knob and its number lights up in orange."],
      },
      {
        kicker: "Hold K4",
        title: "Choose a pattern.",
        body: [
          "Hold K4 to open the list. Turn it three clicks per pattern. Stop to load the pattern and hold K4 again to close the list.",
          "1 / 1 means there's only one pattern. Let's add more.",
        ],
      },
    ],
  },
  patterns: {
    num: "03",
    title: "More patterns",
    lede: "Patterns are small files you send over Wi-Fi. You don't need a USB cable or another firmware flash.",
    steps: [
      {
        kicker: "1 / 1",
        title: "A new board has one pattern.",
        body: [
          "Origin is built into the firmware, so a board can always boot into something. Everything else lives on the board's storage and installs in seconds.",
        ],
      },
      {
        kicker: "Basics",
        title: "Open the Basics deck.",
        body: [
          "A deck is a set of patterns. Open the community decks below and find Basics. It has 33 patterns for a new board. No account needed.",
          "For a single pattern, open its page and press Send to my Patternflow. You can also make and share your own deck.",
        ],
        extra: "deckFan",
      },
      {
        kicker: "Install",
        title: "Install the Basics deck.",
        body: [
          "On the Basics card, press Install to my board. Your browser opens the board's page and sends the pack over Wi-Fi. The board stays off the internet.",
          "The first time, press Format storage and confirm. The files install one at a time in under a minute.",
        ],
        warn: "Android can't open patternflow.local. Hold K2 and type the IP address into Device address on the card first.",
        extra: "installFlow",
      },
      {
        kicker: "1 / 34",
        title: "Hold K4 to see all 34.",
        body: [
          "You now have Origin and the 33 patterns in Basics. Turn K4 to browse. Stop to play a pattern and hold K4 to close the list.",
        ],
        note: "Some of these are the very first ones — a little old-fashioned. I like them anyway.",
      },
    ],
  },
  console: {
    num: "04",
    title: "The console",
    lede: "Open the board's own web page to change any of its settings.",
    steps: [
      {
        kicker: "patternflow.local",
        title: "Open patternflow.local.",
        body: [
          "On a computer on the same Wi-Fi, open patternflow.local in a browser. You'll see the current pattern and four knob sliders. You can set brightness or put the panel to sleep here. Other settings have their own pages.",
          "Try the console below. Use the arrows by Now playing or move a slider and watch the panel respond.",
        ],
        extra: "consoleDesktop",
      },
      {
        kicker: "On a phone",
        title: "Enter the IP address from K2.",
        body: [
          "Phones, especially Android phones, often can't find patternflow.local. Hold K2 and enter the IP address it shows in your browser. On Windows, http://patternflow/ works too.",
          "Try the same console here at phone size.",
        ],
        extra: "consolePhone",
      },
      {
        kicker: "Inside",
        title: "Try the console tabs.",
        body: [
          "On Patterns, install or delete patterns and download a copy. Wi-Fi stores up to five networks and tries the most recent first unless you choose one.",
          "Knobs sets the direction for each knob. Update installs firmware over Wi-Fi and keeps your patterns.",
        ],
        extra: "consoleTour",
      },
    ],
  },
  next: {
    title: "Make your own pattern.",
    lede: "That's the first hour. In Make, find a pattern in the community or start your own in Pattern Lab.",
    groups: [
      { label: "The next guide", items: ["Community · patterns and decks", "Pattern Lab · layers, Graphic Export and Director"], to: "make" },
      { label: "The Audio guide", items: ["A browser tab, the microphone, MIDI & your DAW"], to: "audio" },
      { label: "After that", items: ["Editions", "MQTT", "Clock", "Performance"], later: true },
    ],
    until: "You can try these now.",
    links: [
      { label: "Pattern Lab", href: "/pattern-lab" },
      { label: "Community", href: "https://community.patternflow.work/community" },
      { label: "Editions", href: "/editions" },
      { label: "Features", href: "/features" },
    ],
    report: { title: "stuck", where: "The Play guide, somewhere not listed" },
  },
  ui: {
    noteBy: "From the maker",
    wip: "Work in progress: this guide is still being written and will keep changing",
    chapters: "Chapters",
    report: {
      step: "Stuck here? Tell us",
      hint: "Opens a GitHub issue with this step already filled in",
      general: "Stuck somewhere else? Tell us",
      generalTitle: "stuck",
      generalWhere: "The guide, somewhere not listed",
    },
    replay: "Replay",
    flashUnsupported: "Flashing works in desktop Chrome or Edge.",
    openDecks: "Open the decks",
    deviceAddress: "Device address",
    bootSteps: ["Hold BOOT", "Tap RST", "Release BOOT"],
    install: { confirm: "This writes a fresh filesystem to the pattern partition. … On a new board there is nothing there to lose." },
    tourLabel: "Console pages",
    pages: [
      { id: "patterns", title: "Patterns", body: "Click a name to play it. Install, delete, download as a ZIP, and set the order." },
      { id: "wifi", title: "Wi-Fi", body: "Up to five networks, and which one to try first." },
      { id: "knobs", title: "Knobs", body: "Each knob's direction, and how far one click goes." },
      { id: "update", title: "Update", body: "New firmware over Wi-Fi. Your patterns stay." },
    ],
  },
};

const ko: GuideCopy = {
  meta: {
    title: "패턴플로우 사용법",
    description:
      "ESP32에 펌웨어를 굽고 노브 네 개를 돌려 보세요. 와이파이로 패턴을 설치하고 보드의 웹 콘솔을 열어 봐요.",
  },
  name: "연주",
  brand: "Patternflow",
  langSwitch: { label: "English" },
  opening: {
    kicker: "가이드 · 연주",
    title: "노브를 돌려 봐요.",
    lede: "오른쪽 위 K1을 돌리면 Origin의 색이 바뀌어요. 여기서 먼저 연주해 보고 내 보드에 패턴을 설치해 봐요.",
    scroll: "스크롤",
    chapters: ["굽기", "노브", "패턴", "콘솔"],
    back: { label: "가이드 전체", to: "hub" },
  },
  flash: {
    num: "01",
    title: "ESP32에 펌웨어 굽기",
    lede: "처음 한 번은 다운로드 모드에서 펌웨어를 구워요. 와이파이는 USB로 바로 설정해도 되고, 건너뛰고 전원을 켠 뒤 K2 핫스팟으로 연결해도 돼요.",
    steps: [
      {
        kicker: "ESP32",
        title: "ESP32-S3를 꺼내요.",
        body: ["뒷덮개를 옆으로 밀어 빼요. 안쪽 기판의 소켓에서 ESP32-S3를 살살 곧게 들어 올려요. 이 작은 모듈로 패턴플로우가 돌아가요."],
        note: "직접 만들고 있는데 아직 안 꽂았다면? 오히려 좋다. 바로 다음으로.",
      },
      {
        kicker: "이렇게 들어요",
        title: "안테나는 위로, 포트는 내 쪽으로.",
        body: ["USB-C 포트 두 개가 아래로 오게 잡아요. 다음 단계에서 이 방향을 기준으로 왼쪽과 오른쪽을 구분해요."],
      },
      {
        kicker: "왼쪽 포트",
        title: "USB라고 적힌 왼쪽에 꽂아요.",
        body: [
          "데이터 전송용 USB-C 케이블로 왼쪽 포트와 컴퓨터를 연결해요.",
          "오른쪽 포트(UART)는 아두이노 IDE용이에요. 브라우저에서 굽기는 되지만 와이파이 설정은 안 떠요.",
        ],
        warn: "아무것도 안 잡히면 거의 항상 충전 전용 케이블이에요. 케이블부터 바꿔 보세요.",
      },
      {
        kicker: "다운로드 모드",
        // "RST 한 번" stays on one line (no-break spaces): the title broke inside it.
        title: "BOOT 누른 채로, RST\u00a0한\u00a0번, BOOT 떼기.",
        body: ["처음 구울 때는 화면의 버튼보다 보드의 버튼을 먼저 눌러요. BOOT를 누른 채 RST를 한 번 눌렀다 떼요. 이제 BOOT를 떼면 보드가 펌웨어를 기다려요."],
        warn: "다운로드 모드에서 구우면 새 보드로 인식해 설치한 패턴과 저장한 와이파이까지 지워요. 처음 굽는 보드는 괜찮아요. 이미 패턴플로우가 돌아가면 콘솔의 Update에서 와이파이로 업데이트해요.",
        extra: "bootSeq",
      },
      {
        kicker: "굽기",
        title: "‘Flash Patternflow’로 구워요.",
        body: [
          "컴퓨터에서 크롬이나 엣지로 Flash Patternflow를 눌러요. USB JTAG/serial debug unit을 고르고 창에 나온 순서대로 따라가요. 버튼 아래에 각 화면이 있어요. 2분쯤 걸려요.",
          "목록에 없나요? BOOT를 누른 채 RST를 다시 한 번 눌러요. BOOT를 떼고 Flash Patternflow를 다시 눌러요.",
        ],
        extra: "flashButton",
      },
      {
        kicker: "와이파이 (USB)",
        title: "USB로 설정하거나 건너뛰세요.",
        body: [
          "ESP32를 USB로 연결해 와이파이를 넣지 않아도 돼요. 이 단계를 건너뛰고 전원을 켠 뒤 K2를 길게 눌러 뜨는 핫스팟으로 폰에서 연결하는 게 더 편할 수도 있으니 원하는 쪽으로 하세요.",
          "USB로 바로 설정하려면 설치 뒤 와이파이 창이 안 떠도 정상이에요. 창을 닫고 RST를 한 번 누른 뒤 Flash Patternflow를 다시 눌러 같은 포트를 고르면 패턴플로우 메뉴가 열려요. 그렇게 해도 메뉴가 안 나오면 그냥 다음 단계로 넘어가면 돼요.",
          "Connect to Wi-Fi를 고르고 대소문자를 구분해 2.4 GHz 네트워크 이름과 비밀번호를 입력한 뒤 Connect를 누르세요.",
        ],
        warn: "2.4 GHz만 지원하며 5 GHz는 못 찾아요. 그렇게 해도 안 나오거나 번거로우면 바로 다음 전원 단계로 넘어가 K2 핫스팟으로 연결하세요.",
        extra: "wifiShots",
      },
      {
        kicker: "전원",
        title: "ESP32를 꽂고 전원을 켜요.",
        body: [
          "USB 케이블을 빼요. 기판에 인쇄된 방향에 맞춰 ESP32를 소켓에 다시 꽂고 뒷덮개를 밀어 닫아요.",
          "J4 전원선을 보조배터리에 연결해요. 전원은 J4로만 넣어요. 절대 ESP32의 USB 포트로 넣지 않아요.",
        ],
        note: "빨간 네모네모한 패턴이 켜진다. Origin, 내가 처음 만든 패턴이다.",
      },
      {
        kicker: "와이파이 (핫스팟)",
        title: "K2를 꾹 눌러 확인하거나 핫스팟으로 연결해요.",
        body: [
          "왼쪽 위 K2를 1초간 누르세요. CONNECTED와 주소가 뜨면 이미 와이파이에 연결된 상태라 다음 장으로 넘어가면 돼요.",
          "USB 와이파이 설정을 건너뛰었거나 연결이 안 됐다면 패널에 자체 핫스팟이 켜져요. 화면에 HOTSPOT과 patternflow-a1b2 같은 이름이 두 줄로 표시돼요.",
          "폰이나 노트북에서 그 이름에 연결하고(비밀번호: patternflow) http://192.168.4.1/ 을 여세요. 인터넷이 없다고 떠도 연결을 유지하면 돼요.",
          "Wi-Fi 페이지 목록에서 내 2.4 GHz 네트워크를 고르고 비밀번호를 넣은 뒤 Save를 누르면 패널에 JOINED와 새 주소가 떠요. 연결이 안 되면 이유가 표시돼요.",
        ],
        warn: "K2나 폰에 안 뜨나요? 핫스팟은 전원을 켜고 15초쯤 지나야 떠요. 목록을 새로 고치거나 와이파이를 껐다 켜고 K2에 뜬 이름과 정확히 같은 걸 고르세요.",
      },
    ],
  },
  knobs: {
    num: "02",
    title: "노브 네 개",
    lede: "노브를 돌리거나 짧게 눌러 연주해요. 1초간 누르면 노브마다 다른 화면이 열려요.",
    steps: [
      {
        kicker: "번호",
        title: "오른쪽 위부터 시작해요.",
        body: ["K1 오른쪽 위, K2 왼쪽 위, K3 오른쪽 아래, K4 왼쪽 아래. 예상과 다르죠."],
        note: "왜 오른쪽 위부터냐고? 만들 때를 떠올려 보면 알 수 있다. 의도한 건 아니다. 고치기 귀찮아서 그냥 두었다. 추리해 보도록!",
      },
      {
        kicker: "돌리기",
        title: "K1을 돌려 색을 바꿔요.",
        body: [
          "K1 슬라이더를 밀거나 노브 둘레의 주황 점을 돌려 봐요. 이름과 값이 떠요. 노브를 톡 누르면 값이 돌아가고 1초간 누르면 노브별 화면이 열려요.",
          "패턴마다 노브의 역할이 달라요. Origin에선 K2가 속도예요. K3로 타일 배치를, K4로 물결의 촘촘함을 바꿔요.",
        ],
      },
      {
        kicker: "누르기",
        title: "K1을 톡 누르면 다시 빨간색이에요.",
        body: ["짧게 눌렀을 때도 패턴마다 달라요. Origin에서는 누른 노브만 바뀌어요. K1은 빨간색으로 돌아가요. K2는 속도가 0이 돼 움직임이 멈춰요. K3는 첫 타일 배치로, K4는 가장 낮은 주파수로 돌아가요."],
      },
      {
        kicker: "K1 꾹",
        title: "밝기를 맞춰요.",
        body: ["K1을 1초간 누르면 밝기 설정이 열려요. K1을 돌려 밝기를 맞춰요. K1을 누르거나 5초 기다리면 돌아와요."],
      },
      {
        kicker: "K2 꾹",
        title: "보드의 IP 주소를 찾아요.",
        body: [
          "K2를 꾹 누르면 와이파이 상태와 IP 주소가 두 줄로 떠요. 폰으로 콘솔을 열 때 이 주소를 써요.",
          "이 화면에서 K1을 돌리면 패널이 잠들어요. 아무 노브나 돌리면 깨요.",
        ],
      },
      {
        kicker: "K3 꾹",
        title: "노브 번호를 확인해요.",
        body: ["K3를 꾹 누르면 패널에 노브 번호 네 개가 떠요. 노브를 돌리면 해당 번호가 주황색으로 켜져요."],
      },
      {
        kicker: "K4 꾹",
        title: "패턴을 골라요.",
        body: [
          "K4를 꾹 눌러 목록을 열어요. K4를 세 칸 돌릴 때마다 다음 패턴으로 넘어가요. 멈추면 재생되고 K4를 다시 꾹 누르면 목록이 닫혀요.",
          "1 / 1은 패턴이 하나라는 뜻이에요. 이제 더 넣어 봐요.",
        ],
      },
    ],
  },
  patterns: {
    num: "03",
    title: "패턴 더 넣기",
    lede: "패턴은 와이파이로 보내는 작은 파일이에요. USB 케이블도 필요 없고 펌웨어를 다시 굽지 않아도 돼요.",
    steps: [
      {
        kicker: "1 / 1",
        title: "새 보드엔 패턴이 하나예요.",
        body: ["펌웨어에 Origin이 들어 있어 다른 패턴이 없어도 켜져요. 나머지 패턴은 보드 저장공간에 몇 초면 설치돼요."],
      },
      {
        kicker: "Basics",
        title: "Basics 덱을 열어요.",
        body: [
          "패턴을 여러 개 묶은 게 덱이에요. 아래에서 커뮤니티 덱을 열고 Basics를 찾아요. 새 보드에 계정 없이 패턴 33개를 올릴 수 있어요.",
          "하나만 올리려면 패턴 페이지에서 Send to my Patternflow를 눌러요. 직접 덱을 만들어 공유해도 돼요.",
        ],
        extra: "deckFan",
      },
      {
        kicker: "설치",
        title: "Basics 덱을 설치해요.",
        body: [
          "Basics 카드에서 Install to my board를 눌러요. 브라우저가 보드의 페이지를 열고 와이파이로 덱을 보내요. 보드는 직접 인터넷에 접속하지 않아요.",
          "처음엔 Format storage를 누르고 확인해요. 파일이 하나씩 설치돼요. 1분이 안 걸려요.",
        ],
        warn: "안드로이드는 patternflow.local을 못 열어요. K2를 꾹 눌러 나온 IP 주소를 카드의 Device address에 먼저 넣어요.",
        extra: "installFlow",
      },
      {
        kicker: "1 / 34",
        title: "K4를 꾹 눌러 34개를 확인해요.",
        body: ["Origin에 Basics 33개가 더해졌어요. K4를 돌려 패턴을 골라요. 멈추면 재생되고 꾹 누르면 목록이 닫혀요."],
        note: "아주 초기 패턴들이라 좀 촌스러운 것도 있다. 그래도 나는 좋다.",
      },
    ],
  },
  console: {
    num: "04",
    title: "웹 콘솔",
    lede: "보드의 웹페이지를 열면 기기 설정을 모두 바꿀 수 있어요.",
    steps: [
      {
        kicker: "patternflow.local",
        title: "patternflow.local을 열어요.",
        body: [
          "같은 와이파이에 연결한 컴퓨터에서 브라우저로 patternflow.local을 열어요. 지금 재생 중인 패턴과 노브 슬라이더 네 개가 보여요. 밝기와 잠자기도 여기서 바꿔요. 다른 설정에는 각각 페이지가 있어요.",
          "아래 콘솔에서 Now playing 옆 화살표를 누르거나 슬라이더를 밀어 보세요. 패널이 따라 바뀌어요.",
        ],
        extra: "consoleDesktop",
      },
      {
        kicker: "폰에서",
        title: "K2에 뜬 주소를 열어요.",
        body: [
          "폰에서는 patternflow.local을 못 찾을 때가 많아요. 특히 안드로이드에서요. K2를 꾹 눌러 나온 IP 주소를 브라우저에 입력해요. 윈도우에서는 http://patternflow/ 도 돼요.",
          "폰 크기로 줄인 같은 콘솔이에요. 여기서도 눌러 보세요.",
        ],
        extra: "consolePhone",
      },
      {
        kicker: "안에는",
        title: "콘솔 탭을 눌러 봐요.",
        body: [
          "Patterns에서 패턴을 설치하거나 지우고 파일로 내려받아요. Wi-Fi에는 네트워크를 다섯 개까지 저장해요. 따로 고르지 않으면 최근 것부터 연결해 봐요.",
          "Knobs에서 노브마다 도는 방향을 바꿔요. Update에서 와이파이로 펌웨어를 업데이트해도 패턴은 그대로 남아요.",
        ],
        extra: "consoleTour",
      },
    ],
  },
  next: {
    title: "내 패턴을 만들어요.",
    lede: "여기까지가 처음 한 시간이에요. 만들기 가이드에서 커뮤니티 패턴을 찾아보거나 패턴 랩에서 내 패턴을 만들어 봐요.",
    groups: [
      { label: "다음 가이드", items: ["커뮤니티 · 패턴과 덱", "패턴 랩 · 레이어와 그래픽 익스포트, 디렉터"], to: "make" },
      { label: "오디오 가이드", items: ["브라우저 탭 소리, 마이크, MIDI와 DAW"], to: "audio" },
      { label: "그다음", items: ["에디션", "MQTT", "시계", "퍼포먼스"], later: true },
    ],
    until: "아래 링크에서 바로 해 보세요.",
    links: [
      { label: "Pattern Lab", href: "/pattern-lab" },
      { label: "Community", href: "https://community.patternflow.work/community" },
      { label: "Editions", href: "/editions" },
      { label: "Features", href: "/features" },
    ],
    report: { title: "stuck", where: "연주 가이드 어딘가 (단계 없음)" },
  },
  ui: {
    noteBy: "만든 사람의 한마디",
    wip: "작업 중이에요. 가이드는 아직 쓰는 중이라 계속 바뀌어요",
    chapters: "챕터",
    report: {
      step: "여기서 막혔나요? 알려 주세요",
      hint: "이 단계가 채워진 GitHub 이슈가 열려요",
      general: "다른 데서 막혔나요? 알려 주세요",
      generalTitle: "stuck",
      generalWhere: "가이드 어딘가 (단계 없음)",
    },
    replay: "다시 보기",
    flashUnsupported: "굽기는 데스크톱 크롬이나 엣지에서 돼요.",
    openDecks: "덱 열기",
    deviceAddress: "Device address",
    bootSteps: ["BOOT 누른 채로", "RST 한 번", "BOOT 떼기"],
    install: { confirm: "This writes a fresh filesystem to the pattern partition. … On a new board there is nothing there to lose." },
    tourLabel: "콘솔 페이지",
    pages: [
      { id: "patterns", title: "Patterns", body: "이름을 누르면 재생돼요. 설치, 삭제, ZIP으로 받기, 순서 바꾸기까지." },
      { id: "wifi", title: "Wi-Fi", body: "네트워크를 다섯 개까지 저장하고 먼저 연결할 곳을 골라요." },
      { id: "knobs", title: "Knobs", body: "노브마다 도는 방향과 한 칸의 크기를 정해요." },
      { id: "update", title: "Update", body: "와이파이로 받는 새 펌웨어. 패턴은 그대로예요." },
    ],
  },
};

export const COPY: Record<GuideLang, GuideCopy> = { en, ko };
