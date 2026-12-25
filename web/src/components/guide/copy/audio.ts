import type { ClosingCopy, OpeningCopy, SceneCopy } from "../copy";
import type { GuideLang } from "../store";

// The Audio guide's words (/guide/audio), in both languages. One thing first
// — the Audio edition on the board — then three sections in no order: sound
// from a browser tab, the on-board microphone, MIDI and a DAW. The sections
// carry no number (SceneCopy.num is absent) and each opens cold: its `needs`
// is the one line that sends a reader who landed there to `#edition`, and no
// sentence in a section leans on another section having been read (the
// microphone's mapping says what a box is; it is never "the same" editor).
//
// Scenes and steps line up with AUDIO_SCENES (scenes/audio.ts) one-to-one;
// the keys, the step counts, the extras and `needs.href` are the build
// contract's (_temp/guide-audio/contract.md) and pages.test.ts holds them.
// The small print every guide shares is copy.ts's `ui`. The words of the
// captures are AudioShots.tsx's, the editor window's are EditorWindow.tsx's.
//
// Sources for every fact, and nothing else: docs/AUDIO_GUIDE.md,
// docs/midi-ableton.md, docs/midi-spec.md, docs/audio-ws-spec.md,
// tools/patternflow-audio-extension (its README, popup and editor), the
// console pages
// (firmware/patternflow/console/_audio_in_bar.html, _audio_in_adapter.js,
// midi.html, update.html), web/src/app/editions and the firmware
// (patternflow.ino's NETWORK screen, features/midi). UI words are quoted as
// the UI says them, in English in both languages: the extension, the console,
// rtpMIDI, Live and GitHub have no Korean. The browser and macOS do, so the
// Korean copy names their controls as a Korean screen shows them, with the
// English beside the first of each. Chrome and Edge were read from the
// installed browsers run with --lang=ko (개발자 모드 in both; Load unpacked is
// 압축해제된 확장 프로그램 로드 in Chrome and 압축 풀린 파일 로드 in Edge;
// Reload is 새로고침 and 다시 로드). Audio MIDI Setup's are Apple's own, from
// its Korean user guide (오디오 MIDI 설정; 윈도우 > MIDI 스튜디오 보기).
//
// Not in any source, and so not here: how long the install takes, a "power
// off" before the ESP32 comes out, a cause for the microphone's
// `not answering`, and any figure for how many turns a Sensitivity setting
// takes. MIDI's channel is 1 and is fixed in the firmware (PF_MIDI_CHANNEL);
// it is said as the setting a reader enters in the DAW.
//
// The microphone is FIVE leads on FOUR places: 3V → 3V3, GND → GND,
// SEL → GND (the same GND), CLK → TX, DAT → RX. Both photos show exactly that.
//
// The device is "the board" or "your Patternflow"; "panel" is the LED face,
// and otherwise only inside a quoted label ("Install to my panel", "MIDI on
// this panel"). The ESP32's own carrier is "the circuit board it sits in",
// never "the board". The word beside the Microphone switch is "the chip", as
// the console and AudioShots.tsx's captions call it, and a step's body says
// "the chip beside the switch" the first time: in a chapter about soldering
// to an ESP32 a bare "chip" would be something else.
//
// A step with captures says what to do; what each screen shows is the
// capture's own caption (AudioShots.tsx), not said twice.
//
// Numbers a reader has to read (addresses, pins, CC and note numbers, the
// port) are in a body, never in a kicker.
//
// `note` is "From the maker" on the page, so it holds only what the maker
// wrote himself: the three here restate web/content/journal/
// how-to-use-part-two.mdx and maybe-this-will-work.mdx (as copy/lab.ts's
// notes do). Anything else a step has to say is body, `warn` or `fix`.

export type AudioCopy = {
  meta: { title: string; description: string };
  /** The guide's name: in the hub, and where a "Stuck here?" issue says the reader was. */
  name: string;
  opening: OpeningCopy;
  /** The one thing first: getting the Audio edition onto the board. */
  edition: SceneCopy;
  /** Sound from a browser tab: the extension and its box editor. */
  browser: SceneCopy;
  /** The on-board PDM microphone. */
  mic: SceneCopy;
  /** MIDI and a DAW, over the network. */
  midi: SceneCopy;
  next: ClosingCopy;
  ui: {
    /** Edition step 2: the way to the edition shelf (Extras.tsx "editionsLink"). */
    editions: { label: string; href: string };
  };
};

const GH = "https://github.com/engmung/Patternflow/blob/main/";

const en: AudioCopy = {
  meta: {
    title: "Sound and MIDI on Patternflow",
    description:
      "Install the Audio edition on your Patternflow. Use sound from a tab or a mic on the board to change knob values, or use the board as a MIDI device with your DAW.",
  },
  name: "Audio",
  opening: {
    kicker: "The guide · Audio",
    title: "Give it sound and MIDI.",
    lede: "Install the Audio edition once, then change the knob values with sound from a browser tab or a mic on the board, or exchange MIDI with your DAW.",
    chapters: ["The Audio edition", "A browser tab", "The microphone", "MIDI & your DAW"],
    groups: { first: "First", rest: "Then, any of these" },
    back: { label: "All guides", to: "hub" },
  },
  edition: {
    title: "The Audio edition",
    lede: "Install this firmware once to use sound and MIDI on the board you have.",
    steps: [
      {
        kicker: "An edition",
        title: "Change the firmware and keep your patterns.",
        body: [
          "An edition adds features to Patternflow's firmware. Audio adds sound from a browser tab or a mic on the board, plus MIDI and OSC. The mic is optional and stays off until you fit one and switch it on.",
          "Only the program changes. You keep your patterns, Wi-Fi networks and settings. The same click takes you back to the default firmware.",
        ],
      },
      {
        kicker: "Install",
        title: "Install the edition over Wi-Fi.",
        body: [
          "Power up the board and connect it to the same Wi-Fi as this computer. A new ESP32 needs flashing over USB first: follow 01 Flash in the Play guide.",
          "Open patternflow.work/editions below and press Install to my panel on the Patternflow Audio card. The board's Update page opens with the build linked.",
          "Press Fetch & flash and keep the power on until the board restarts on the new build.",
        ],
        warn: "Android can't open patternflow.local, so hold K2 (the top-left knob) and type the IP address it shows into Details → your panel on the Patternflow Audio card first.",
        extra: "editionsLink",
      },
      {
        kicker: "Check",
        title: "Hold K2 and look for OSC and AUD.",
        body: [
          "Hold the top-left knob to open the NETWORK screen. OSC and AUD are new rows below the title, above the Wi-Fi line and address.",
          "AUD controls the browser extension's input. Turn the bottom-right knob (K3) right for on, left for off. K2 does the same for OSC, and both start on.",
          "Look for Audio and MIDI at the top of the console too. MIDI has no row on NETWORK, so its switch is on the MIDI page.",
        ],
      },
    ],
  },
  browser: {
    title: "A browser tab",
    lede: "Sound from the tab changes all four knob values.",
    needs: { label: "Needs the Audio edition on the board", href: "#edition" },
    steps: [
      {
        kicker: "The extension",
        title: "Load the extension from GitHub.",
        body: [
          "The extension isn't on the Chrome Web Store. At github.com/engmung/Patternflow, choose Code → Download ZIP and unzip the file.",
          "Open chrome://extensions (edge://extensions in Edge) and turn on Developer mode. Press Load unpacked and choose tools/patternflow-audio-extension.",
          "To update, replace the files in that folder and press Reload on the extension's card. You keep your mapping.",
        ],
      },
      {
        kicker: "Start",
        title: "Open the tab and press Start.",
        body: [
          "In the tab playing sound, click Patternflow Audio in the toolbar. Under Device, enter patternflow.local or the IP address you see when you hold K2, then press Start.",
          "Live appears in the corner of the popup and the pattern moves with the sound. The knobs stay still as their values change. Press the same button, now Stop, to take the knobs back.",
        ],
        note: "Play YouTube or Spotify in Chrome, set it up a little, and you've got a pretty fun sound-synced picture. Much simpler than setting up tracks and MIDI in Ableton.",
        extra: "audioShots:popup",
      },
      {
        kicker: "No response?",
        title: "Check the status in the popup.",
        body: [
          "Aud off means the board is connected but ignores the input. Press Turn on, the same AUD switch you see when you hold K2.",
          "Live but no movement? Check that you started on the tab playing sound. If the first two seconds are silent, “No sound from this tab yet.” appears under the address.",
          "If you see Error, read the line under the address. There may be no board there, or one without the Audio edition.",
        ],
        extra: "audioShots:popupStates",
      },
      {
        kicker: "The editor",
        title: "Drag the K1 box across the spectrum.",
        body: [
          "Open the editor here to try a demo signal. Drag K1's box sideways to follow a different frequency range. Turn on Mute at the bottom of K1's card to take the knob back.",
          "For your own tab, press Mapping editor in the popup. Each box from K1 to K4 sets a frequency range by its width and a quiet-to-loud range by its height. The browser saves your mapping.",
          "With Mute off, drag the orange dot on a knob to take control. Sound takes over about five seconds after you let go, just as on your board. On a phone, close the editor to see the board.",
        ],
        extra: "editorLive",
      },
    ],
  },
  mic: {
    title: "The microphone",
    lede: "With a small mic and five leads, the board picks up the room on its own.",
    needs: { label: "Needs the Audio edition on the board", href: "#edition" },
    steps: [
      {
        kicker: "The part",
        title: "Use a PDM microphone.",
        body: [
          "Use Adafruit's PDM MEMS Microphone Breakout (product 3492) or a clone with pins marked 3V, GND, SEL, CLK, DAT. You'll need five thin leads about 10 cm long. Shorter is better.",
        ],
        warn: "Avoid the INMP441, other I²S microphones and analog electret modules. Only PDM works with the two free pins on this board.",
        extra: "audioShots:micPart",
      },
      {
        kicker: "The ESP32",
        title: "Lift out the ESP32.",
        body: [
          "Slide off the back cover and lift the ESP32 straight up out of its sockets. Solder only to the ESP32, never to the circuit board it sits in.",
          "To undo it, just remove the leads.",
        ],
      },
      {
        kicker: "The wiring",
        title: "Solder five leads to four places.",
        body: [
          "Solder on the top side, where the header pins come through the ESP32. Connect 3V to 3V3, GND and SEL to the same GND pin, CLK to TX, and DAT to RX.",
          "The only free pins are marked TX and RX. 3V3 and GND are on several header pins, so use the nearest.",
        ],
        warn: "Connect SEL to GND too. Without it the mic sends its signal at the wrong moment, and the console may say not detected.",
        extra: "audioShots:micWiring",
      },
      {
        kicker: "Back in",
        title: "Seat the ESP32 and leave the right port empty.",
        body: [
          "Run the leads out the top and seat the ESP32 as shown on the silkscreen. Put the mic where sound reaches it, then power the board through its power cable as usual.",
        ],
        warn: "With the mic wired, leave the right USB port (UART) empty. It shares TX and RX.",
        extra: "audioShots:micSeated",
      },
      {
        kicker: "Switch it on",
        title: "Turn on Microphone in the console.",
        body: [
          "On the same Wi-Fi, open the console at patternflow.local or the IP address shown when you hold K2. Go to Audio and turn on Microphone under Sources.",
          "The chip beside the switch reads listening. In a quiet room, raise Input gain (default 8).",
        ],
        extra: "audioShots:audioIn",
      },
      {
        kicker: "The mapping",
        title: "Drag the boxes to map the knobs.",
        body: [
          "Under Mapping on the console's Audio page, K1 to K4 each have a box on the live spectrum. Its width sets the frequency range and its height the quiet-to-loud range. Drag K1's box over the bass to make K1 follow it.",
          "The board saves changes as you make them. They survive restarts and firmware updates.",
        ],
        note: "It's less precise than analysing the audio itself: the sound comes in a bit lumped together. But it works, and reacting to nothing more than loudness is already fun.",
        extra: "audioShots:audioInMap",
      },
      {
        kicker: "Quiet?",
        title: "Check the status beside Microphone.",
        body: [
          "If the chip says not detected, there's no signal on the data pin. Check the leads from DAT to RX and from SEL to GND.",
          "If it says not answering, the mic has stopped sending samples. It leaves the knobs alone.",
          "If it says listening but loud sounds don't change the knob values, raise Input gain. Still nothing? Check the lead from SEL to GND.",
          "Only the highest band barely moves? That's normal. At room volume there's little energy in the highest octaves.",
        ],
        fix: "Wiring right and still not detected? On some ESP32 boards the USB chip holds RX high, even with the UART port empty, and the mic can't get through. A small resistor joins that chip's TXD to RX. It's R7 on Espressif's ESP32-S3-DevKitC-1 v1.1, and clones may number it differently. Removing it got the mic working on one builder's board. After that the right USB port can't flash the ESP32, but the left one still can.",
        extra: "audioShots:audioInNoMic",
      },
    ],
  },
  midi: {
    title: "MIDI & your DAW",
    lede: "Use the board as a MIDI device over Wi-Fi. Its four knobs and four buttons control your DAW, and your DAW can control the board.",
    needs: { label: "Needs the Audio edition on the board", href: "#edition" },
    steps: [
      {
        kicker: "Connect",
        title: "Make a network MIDI session.",
        body: [
          "Connect your computer to the same Wi-Fi as the board. Windows has no built-in network MIDI, so install and open rtpMIDI, a free driver by Tobias Erichsen.",
          "Press + under My Sessions and tick Enabled. Select patternflow in Directory and press Connect. It moves to Participants.",
          "On a Mac there's nothing to install. The same steps are in Audio MIDI Setup → Window → Show MIDI Studio → Network.",
        ],
        fix: "If patternflow isn't in Directory after a few seconds, press + under Directory and enter the IP address shown when you hold K2, with port 5004.",
        extra: "audioShots:rtpmidi",
      },
      {
        kicker: "Ableton Live",
        title: "Tick Remote, then map a knob.",
        body: [
          "In Live, open Settings → Link, Tempo & MIDI. Under Input Ports, tick Remote on the session with your computer's name.",
          "Press Ctrl-M (Cmd-M on a Mac), click a knob or slider in Live, turn a knob on the board, then press the shortcut again. The board's knob now moves that control both ways and stops at the ends.",
          "For a smooth pickup when you turn back from an end, set Takeover Mode on the same Settings page to Value Scaling.",
        ],
        fix: "Connected in rtpMIDI, but nothing moves in Live? Remote isn't ticked.",
        extra: "audioShots:liveRemote",
      },
      {
        kicker: "The map",
        title: "Match each knob to your DAW.",
        body: [
          "Set your DAW to channel 1, which is fixed in the firmware.",
          "Turn K1 by hand to send CC 24. Send CC 20 from your DAW to set K1 until you turn it again. The table has a column for each knob.",
          "Press a button to send a note; send the note back to press the button. A pattern change sends a Program Change; send one to the board to pick a pattern.",
          "In Live, tick Track on the session's Input Ports row for button notes. To send to the board, tick Track on its Output Ports row, then choose the session under MIDI To on the MIDI track.",
        ],
        note: "I was sure OSC was enough, and added MIDI late and a little reluctantly. It turned out far easier to use: it's all built in, with no patch to make. I don't use OSC myself any more.",
      },
      {
        kicker: "Settings",
        title: "Adjust MIDI in the console.",
        body: [
          "Open the console at patternflow.local or the IP address shown when you hold K2, then go to MIDI. Sensitivity sets how far each turn moves a value, from ×8 to 1/16. The sliders move together; untick “move all four together” to set one knob at a time.",
          "For Live, choose Knob value to send a position from 0 to 127. Use Relative steps for software that maps endless encoders itself, such as Max or TouchDesigner.",
          "To turn off MIDI without reflashing, switch off MIDI on this panel under Switch.",
        ],
        extra: "audioShots:midiPage",
      },
      {
        kicker: "Stay connected",
        title: "Let the board reconnect by itself.",
        body: [
          "In the console, go to MIDI → Session and press Use this computer. The board remembers this computer's address and opens the session on startup and after a disconnect, so you won't need to reopen rtpMIDI.",
          "The board waits 20 seconds before connecting. In rtpMIDI, leave Who may connect to me set to Anyone so the board can start the session.",
        ],
        extra: "audioShots:midiSession",
      },
    ],
  },
  next: {
    title: "Use several inputs at once.",
    lede: "A hand on a knob comes first, and a knob value set by MIDI holds until you turn that knob. The browser extension takes priority over the mic, which controls any knobs left over.",
    groups: [],
    until: "More from the Audio edition and the full guides:",
    links: [
      { label: "OSC", href: `${GH}docs/osc-spec.md` },
      { label: "The phone app", href: `${GH}tools/patternflow-audio-android/README.md` },
      { label: "A Director show as .mid", href: `${GH}docs/director-midi.md` },
      { label: "The MIDI map", href: `${GH}docs/midi-spec.md` },
      { label: "AUDIO_GUIDE.md", href: `${GH}docs/AUDIO_GUIDE.md` },
      { label: "Editions", href: "/editions" },
      { label: "All guides", href: "/guide" },
    ],
    report: { title: "stuck", where: "The Audio guide, somewhere not listed" },
  },
  ui: {
    editions: { label: "Open patternflow.work/editions", href: "/editions" },
  },
};

const ko: AudioCopy = {
  meta: {
    title: "패턴플로우에 소리와 MIDI 잇기",
    description:
      "패턴플로우에 오디오 에디션을 올려요. 브라우저 탭이나 보드에 단 마이크의 소리로 노브 값을 바꾸고, 보드를 DAW에 MIDI 장치로 연결해요.",
  },
  name: "오디오",
  opening: {
    kicker: "가이드 · 오디오",
    title: "소리와 MIDI를 이어요.",
    lede: "오디오 에디션을 한 번 올리면 브라우저 탭이나 보드에 단 마이크의 소리에 맞춰 노브 값이 바뀌고, DAW와는 MIDI를 주고받아요.",
    chapters: ["오디오 에디션", "브라우저 탭", "마이크", "MIDI와 DAW"],
    groups: { first: "먼저", rest: "그다음엔 아무거나" },
    back: { label: "가이드 전체", to: "hub" },
  },
  edition: {
    title: "오디오 에디션",
    lede: "지금 쓰는 보드에 펌웨어를 한 번 올리면 소리를 받고 MIDI를 주고받아요.",
    steps: [
      {
        kicker: "에디션",
        title: "펌웨어만 바꾸고 패턴은 그대로 써요.",
        body: [
          "에디션은 패턴플로우 펌웨어에 기능을 더한 거예요. 오디오 에디션은 브라우저 탭이나 마이크에서 소리를 받고 MIDI와 OSC도 써요. 마이크는 선택이라 보드에 달고 직접 켜기 전까지는 꺼져 있어요.",
          "에디션을 올려도 프로그램만 바뀌고 패턴과 와이파이 정보, 설정은 그대로예요. 기본 펌웨어로 돌아갈 때도 한 번만 누르면 돼요.",
        ],
      },
      {
        kicker: "설치",
        title: "‘Install to my panel’을 눌러요.",
        body: [
          "보드를 켜고 컴퓨터와 같은 와이파이에 연결하세요. 새 ESP32라면 연주 가이드의 01 굽기를 따라 USB로 펌웨어부터 구워요.",
          "아래 버튼으로 patternflow.work/editions를 열고 Patternflow Audio 카드에서 Install to my panel을 누르세요. 보드의 Update 페이지가 열리고, 빌드 주소는 이미 들어 있어요.",
          "Fetch & flash를 누른 뒤 보드가 새 빌드로 알아서 다시 켜질 때까지 전원을 끄지 마세요.",
        ],
        warn: "안드로이드에선 patternflow.local을 못 여니, 왼쪽 위 노브 K2를 꾹 눌러 나온 IP 주소를 Patternflow Audio 카드의 Details → your panel에 먼저 넣으세요.",
        extra: "editionsLink",
      },
      {
        kicker: "확인",
        title: "K2를 꾹 눌러 OSC와 AUD를 확인해요.",
        body: [
          "왼쪽 위 노브를 꾹 누르면 NETWORK 화면에 OSC와 AUD 두 줄이 새로 보여요. 제목 아래, 와이파이와 주소 위예요.",
          "브라우저 확장 프로그램의 입력은 AUD로 켜고 꺼요. 오른쪽 아래 노브 K3를 오른쪽으로 돌리면 켜지고 왼쪽으로 돌리면 꺼져요. OSC는 K2로 똑같이 하면 되고, 처음엔 둘 다 켜져 있어요.",
          "콘솔 위쪽에도 Audio와 MIDI 메뉴가 생겨요. NETWORK엔 MIDI 줄이 없으니 MIDI 페이지에서 켜고 끄세요.",
        ],
      },
    ],
  },
  browser: {
    title: "브라우저 탭",
    lede: "탭에서 나는 소리에 맞춰 노브 네 개의 값이 바뀌어요.",
    needs: { label: "보드에 오디오 에디션이 있어야 해요", href: "#edition" },
    steps: [
      {
        kicker: "확장 프로그램",
        title: "GitHub에서 받아 설치해요.",
        body: [
          "확장 프로그램은 크롬 웹 스토어에 없으니 github.com/engmung/Patternflow에서 Code → Download ZIP으로 받아 압축을 푸세요.",
          "크롬은 chrome://extensions, 엣지는 edge://extensions를 열고 개발자 모드(Developer mode)를 켜세요. 압축해제된 확장 프로그램 로드(Load unpacked)를 눌러 tools/patternflow-audio-extension 폴더를 고르면 돼요. 엣지에선 ‘압축 풀린 파일 로드’예요.",
          "새 버전은 같은 폴더에 덮어쓰고 확장 프로그램 카드에서 새로고침(Reload)을 눌러요. 엣지에선 ‘다시 로드’예요. 매핑은 그대로 남아요.",
        ],
      },
      {
        kicker: "시작",
        title: "탭을 열고 Start를 눌러요.",
        body: [
          "소리 나는 탭에서 툴바의 Patternflow Audio를 누르세요. Device에 patternflow.local이나 K2를 꾹 눌러 확인한 IP 주소를 넣고 Start를 누르면 돼요.",
          "팝업 구석에 Live가 뜨면 소리에 맞춰 패턴이 움직여요. 손잡이는 가만히 있고 노브 값만 바뀌어요. Start 자리에 뜬 Stop을 누르면 다시 손으로 조절해요.",
        ],
        note: "유튜브나 스포티파이를 크롬에서 틀어 두고 세팅만 조금 하면 꽤 재밌는 오디오 싱크 비주얼이 된다. 에이블톤에서 트랙이랑 미디 신호를 세팅하는 것보다 훨씬 간편하다.",
        extra: "audioShots:popup",
      },
      {
        kicker: "반응이 없다면",
        title: "팝업에 뜬 상태를 확인해요.",
        body: [
          "Aud off가 뜨면 연결은 됐지만 보드에서 입력을 무시하는 거예요. Turn on을 누르세요. K2를 꾹 누르면 보이는 AUD와 같은 스위치예요.",
          "Live인데 패턴이 안 움직이면 소리 나는 탭에서 시작했는지 확인하세요. 시작부터 2초 동안 소리가 없으면 주소 아래에 ‘No sound from this tab yet.’이 떠요.",
          "Error가 뜨면 주소 아래 안내를 읽어요. 그 주소에 보드가 없거나 보드에 오디오 에디션이 없을 수 있어요.",
        ],
        extra: "audioShots:popupStates",
      },
      {
        kicker: "에디터",
        title: "K1 상자를 옆으로 끌어 봐요.",
        body: [
          "에디터를 열고 데모 신호로 연습해 보세요. K1 상자를 옆으로 끌면 K1이 반응하는 주파수 대역이 바뀌고, K1 카드 맨 아래 Mute를 켜면 손으로 조절해요.",
          "내 탭의 소리로 할 땐 팝업에서 Mapping editor를 누르세요. K1부터 K4까지 상자가 하나씩 있고, 너비로 주파수 대역을, 높이로 소리 크기의 범위를 정해요. 매핑은 브라우저에 저장돼요.",
          "Mute를 꺼 두고 노브 둘레의 주황 점을 끌면 값이 손을 따라가요. 놓고 5초쯤 지나면 다시 소리를 따라가고, 내 보드도 똑같아요. 폰에선 에디터를 닫으면 보드가 보여요.",
        ],
        extra: "editorLive",
      },
    ],
  },
  mic: {
    title: "마이크",
    lede: "작은 마이크에 선 다섯 가닥을 이으면 보드만 켜도 방 안의 소리를 받아요.",
    needs: { label: "보드에 오디오 에디션이 있어야 해요", href: "#edition" },
    steps: [
      {
        kicker: "부품",
        title: "PDM 마이크를 준비해요.",
        body: [
          "Adafruit PDM MEMS Microphone Breakout(제품 번호 3492)이나 핀에 3V, GND, SEL, CLK, DAT라고 적힌 호환품을 쓰면 돼요. 10 cm쯤 되는 가는 선도 다섯 가닥 필요하고, 짧을수록 좋아요.",
        ],
        warn: "INMP441 같은 I²S 마이크도 아날로그 일렉트릿 모듈도 안 돼요. 보드에 남은 핀 두 개로 쓸 수 있는 건 PDM뿐이에요.",
        extra: "audioShots:micPart",
      },
      {
        kicker: "ESP32",
        title: "ESP32를 소켓에서 빼요.",
        body: [
          "뒷면 덮개를 밀어 빼고 ESP32를 소켓에서 곧게 들어 올리세요. 납땜은 ESP32에만 하고, ESP32가 꽂혀 있던 기판은 건드리지 마세요.",
          "선만 떼면 언제든 원래대로 돌아가요.",
        ],
      },
      {
        kicker: "선 다섯, 자리 넷",
        title: "ESP32 윗면에 납땜해요.",
        body: [
          "ESP32 윗면으로 헤더 핀이 나온 자리에 납땜하세요. 3V는 3V3에, GND와 SEL은 같은 GND 핀에, CLK는 TX에, DAT는 RX에 이으면 돼요.",
          "실크 인쇄에 TX와 RX라고 적힌 핀 둘만 남아 있어요. 3V3과 GND는 헤더에 여러 개 있으니 가까운 걸 써요.",
        ],
        warn: "SEL도 꼭 GND에 이으세요. 빠뜨리면 마이크가 엉뚱한 때에 신호를 보내서 콘솔에 not detected가 뜰 수 있어요.",
        extra: "audioShots:micWiring",
      },
      {
        kicker: "제자리로",
        title: "ESP32를 다시 꽂고 오른쪽 포트는 비워 둬요.",
        body: [
          "선을 위로 빼고 실크 인쇄 방향에 맞춰 ESP32를 다시 꽂으세요. 마이크는 소리가 닿는 곳에 두고, 전원은 평소처럼 전원 케이블로 넣어요.",
        ],
        warn: "마이크를 단 동안은 오른쪽 USB 포트(UART)를 비워 둬요. TX와 RX를 같이 써요.",
        extra: "audioShots:micSeated",
      },
      {
        kicker: "켜기",
        title: "콘솔에서 Microphone을 켜요.",
        body: [
          "보드와 같은 와이파이에서 브라우저로 patternflow.local이나 K2를 꾹 눌러 확인한 IP 주소를 여세요. 콘솔의 Audio로 가서 Sources 아래 Microphone을 켜면 돼요.",
          "스위치 옆에 listening이 떠요. 방이 조용하면 Input gain(기본값 8)을 올려 보세요.",
        ],
        extra: "audioShots:audioIn",
      },
      {
        kicker: "매핑",
        title: "상자를 끌어 노브를 매핑해요.",
        body: [
          "콘솔의 Audio → Mapping을 보면 실시간 스펙트럼에 K1부터 K4까지 상자가 하나씩 있어요. 너비로 주파수 대역을, 높이로 소리 크기의 범위를 정해요. K1 상자를 저음 쪽으로 끌면 K1이 저음을 따라가요.",
          "바꾸는 대로 보드에 저장돼요. 껐다 켜거나 펌웨어를 업데이트해도 남아요.",
        ],
        note: "오디오 데이터를 직접 분석하는 것보다는 정밀도가 아쉽다. 아무래도 소리가 뭉쳐서 들어온다. 그래도 된다는 거에 의의를 두자. 시끄러운 정도에 반응하게만 해도 재밌다.",
        extra: "audioShots:audioInMap",
      },
      {
        kicker: "조용하다면",
        title: "Microphone 옆 상태를 확인해요.",
        body: [
          "not detected가 뜨면 데이터 핀에 신호가 없는 거예요. DAT에서 RX로, SEL에서 GND로 가는 선을 확인하세요.",
          "not answering이 뜨면 마이크가 신호를 보내다 멈춘 거예요. 노브 값은 건드리지 않아요.",
          "listening이 떠도 큰 소리에 노브 값이 안 바뀌면 Input gain을 올려 보세요. 그래도 그대로면 SEL이 GND에 이어졌는지 확인하세요.",
          "평소 음량에서 가장 높은 음역의 상자만 거의 안 움직여도 괜찮아요. 방 안 소리엔 그 음역의 에너지가 거의 없어요.",
        ],
        fix: "선이 다 맞는데도 not detected라면 ESP32 보드의 USB 칩 때문일 수 있어요. UART 포트를 비워 둬도 USB 칩이 RX를 계속 HIGH로 잡고 있어서 마이크 신호가 묻히는 보드가 있어요. 이 칩의 TXD와 RX 사이에 있는 작은 저항을 떼면 돼요. Espressif ESP32-S3-DevKitC-1 v1.1에서는 R7이고, 호환품은 번호가 다를 수 있어요. 한 제작자의 보드는 이렇게 해서 마이크가 됐어요. 떼고 나면 오른쪽 USB 포트로는 펌웨어를 못 굽고, 왼쪽 포트로는 그대로 구워요.",
        extra: "audioShots:audioInNoMic",
      },
    ],
  },
  midi: {
    title: "MIDI와 DAW",
    lede: "보드를 와이파이에 연결하면 MIDI 장치로 쓸 수 있어요. 노브 넷과 버튼 넷으로 DAW를 조절하고 DAW에서 보드를 연주해요.",
    needs: { label: "보드에 오디오 에디션이 있어야 해요", href: "#edition" },
    steps: [
      {
        kicker: "연결",
        title: "네트워크 MIDI 세션을 만들어요.",
        body: [
          "보드와 컴퓨터를 같은 와이파이에 연결하세요. 윈도우엔 네트워크 MIDI가 없으니 Tobias Erichsen의 무료 드라이버 rtpMIDI를 설치하고 열어요.",
          "My Sessions 아래 +를 누르고 Enabled에 체크하세요. Directory에서 patternflow를 골라 Connect를 누르면 Participants로 옮겨 가요.",
          "맥은 설치할 게 없어요. 오디오 MIDI 설정(Audio MIDI Setup)의 윈도우 → MIDI 스튜디오 보기 → 네트워크에서 똑같이 해요.",
        ],
        fix: "몇 초 기다려도 Directory에 patternflow가 안 보이면 Directory 아래 +를 누르고, K2를 꾹 눌러 확인한 IP 주소와 포트 5004를 넣으세요.",
        extra: "audioShots:rtpmidi",
      },
      {
        kicker: "Ableton Live",
        title: "Remote에 체크하고 노브를 매핑해요.",
        body: [
          "Live에서 Settings → Link, Tempo & MIDI를 열고, Input Ports에서 컴퓨터 이름이 적힌 세션을 찾아 Remote에 체크하세요.",
          "Ctrl-M(맥은 Cmd-M)을 누르고 Live에서 노브나 슬라이더를 클릭한 뒤 보드 노브를 돌리세요. 단축키를 다시 누르면 보드 노브를 따라 그 값이 오르내리고, 양 끝에선 멈춰요.",
          "값이 끝에 닿은 뒤 반대로 돌릴 때 부드럽게 이어지게 하려면 같은 Settings의 Takeover Mode에서 Value Scaling을 고르세요.",
        ],
        fix: "rtpMIDI에선 연결됐는데 Live에서 아무것도 안 움직인다면, Remote에 체크가 안 된 거예요.",
        extra: "audioShots:liveRemote",
      },
      {
        kicker: "맵",
        title: "노브마다 오가는 번호를 봐요.",
        body: [
          "펌웨어가 채널 1로 고정돼 있으니 DAW도 1로 맞추세요.",
          "K1을 손으로 돌리면 CC 24가 나가요. DAW에서 CC 20을 보내 K1 값을 정하면 다시 손으로 돌릴 때까지 유지돼요. 다른 노브도 표에서 해당 열을 보면 돼요.",
          "버튼을 누르면 노트가 나가고, 그 노트를 보드로 보내면 버튼이 눌려요. 패턴을 바꾸면 Program Change가 나가고, 반대로 보드로 보내면 패턴이 바뀌어요.",
          "Live에서 버튼 노트를 받으려면 Input Ports의 세션 줄에서 Track에 체크해요. 보드로 보낼 땐 Output Ports의 세션 줄에서 Track에 체크하고 MIDI 트랙의 MIDI To를 그 세션으로 맞춰요.",
        ],
        note: "OSC가 있어서 괜찮을 줄 알았다. 그래서 MIDI는 떨떠름한 기분으로 뒤늦게 추가했는데, 웬걸, 사용하기 훨씬 편하다. 전부 내장되어 있어서 따로 패치를 만들지 않아도 된다. 이제는 나조차 OSC를 쓰지 않는다.",
      },
      {
        kicker: "설정",
        title: "콘솔에서 MIDI 설정을 바꿔요.",
        body: [
          "patternflow.local이나 K2를 꾹 눌러 확인한 IP 주소로 콘솔을 열고 MIDI로 가세요. 노브를 돌릴 때 값이 얼마나 바뀔지는 Sensitivity에서 ×8부터 1/16까지 정해요. 슬라이더 네 개는 같이 움직이니, 하나씩 맞추려면 ‘move all four together’의 체크를 푸세요.",
          "Live에선 0부터 127까지의 위치를 보내는 Knob value를 고르세요. Max나 TouchDesigner처럼 끝없이 도는 엔코더를 직접 매핑하는 프로그램에는 Relative steps를 써요.",
          "펌웨어를 다시 굽지 않고 MIDI를 끄려면 Switch 아래 MIDI on this panel을 꺼요.",
        ],
        extra: "audioShots:midiPage",
      },
      {
        kicker: "계속 연결",
        title: "‘Use this computer’를 눌러요.",
        body: [
          "콘솔의 MIDI → Session에서 Use this computer를 누르면 보드에 컴퓨터 주소가 저장돼요. 보드를 켜거나 연결이 끊기면 보드가 직접 세션을 열어서 rtpMIDI를 다시 열 필요가 없어요.",
          "보드는 20초 기다렸다가 연결해요. 보드에서 먼저 연결할 수 있게 rtpMIDI의 Who may connect to me는 Anyone으로 두세요.",
        ],
        extra: "audioShots:midiSession",
      },
    ],
  },
  next: {
    title: "여러 입력을 함께 써요.",
    lede: "손으로 돌린 값이 우선이고, DAW에서 MIDI로 정한 노브 값은 손으로 돌릴 때까지 유지돼요. 브라우저 확장 프로그램이 마이크보다 우선이고 나머지 노브는 마이크가 맡아요.",
    groups: [],
    until: "다른 기능과 전체 문서도 둘러보세요:",
    links: [
      { label: "OSC", href: `${GH}docs/osc-spec.md` },
      { label: "폰 앱", href: `${GH}tools/patternflow-audio-android/README.md` },
      { label: "디렉터 쇼를 .mid로", href: `${GH}docs/director-midi.md` },
      { label: "MIDI 맵", href: `${GH}docs/midi-spec.md` },
      { label: "AUDIO_GUIDE.md", href: `${GH}docs/AUDIO_GUIDE.md` },
      { label: "Editions", href: "/editions" },
      { label: "가이드 전체", href: "/guide/ko" },
    ],
    report: { title: "stuck", where: "오디오 가이드 어딘가 (단계 없음)" },
  },
  ui: {
    editions: { label: "patternflow.work/editions 열기", href: "/editions" },
  },
};

export const AUDIO_COPY: Record<GuideLang, AudioCopy> = { en, ko };
