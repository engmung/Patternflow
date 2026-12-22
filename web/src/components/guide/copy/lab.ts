import type { SceneCopy } from "../copy";
import type { GuideLang } from "../store";

// Make · 02 Pattern Lab — every word of the chapter, in both languages. Layers,
// Graphic Export and Director are steps in here, not chapters. Step N here
// is shown while step N of scenes/lab.ts is on the desk, and the pointer
// plays step N of tutorials/lab.ts; the lists must be the same length. The
// chapter's name on the rail and in the opening's list is copy/make.ts's
// opening.chapters[1].
//
// Step 0's kicker, title and extra are fixed ("Open the Lab.", labWindow).
//
// A step says what to do and what to watch for. On a screen big enough for
// the desk (desk/query.ts — a matter of window size, not of computer or
// phone) the reader does it in their own, real Lab beside the words (with a
// practice AI that gives set answers standing in for theirs); below that the
// same step shows the Lab's screens instead (LabShots.tsx), so the words
// never say "the window on the left", and say "on a wide screen", never "on
// a computer".
//
// Every claim is the code's: web/src/app/pattern-lab/** (PatternLabClient,
// HardwareModal, panels/*), web/src/lib/lab/**, and for Apply, publishing
// and the pattern page web/src/components/community/** (SendModuleModal,
// PublishModal) and app/community/p/[id]. UI words are quoted as the UI says
// them, in English in both languages. The "From the maker" notes only
// restate what the maker wrote in web/content/journal/how-to-use-part-two.mdx.
//
// Steps stay short: beside the desk the words are a column about 330–410 px
// wide, and a reader who has to scroll it loses sight of the title.

const en: SceneCopy = {
  num: "02",
  title: "Your own pattern",
  lede: "Get a pattern from an AI, pick its colours and knob ranges in your browser, then send it to your board.",
  steps: [
    {
      kicker: "Pattern Lab",
      title: "Open the Lab.",
      body: [
        "Open patternflow.work/pattern-lab. No install or sign-in needed, and your work saves in this browser.",
        "On a wide screen, follow the pointer in the Lab beside the guide. Preview is on the left, Code in the middle, Knobs and Color Ramp on the right.",
        "On a phone, the tabs sit below Preview. Use Panels ▾ to find a tab.",
      ],
      warn: "Already have a draft? Press Recent ▾, then Park this and start fresh to keep it.",
      fix: "If Code is empty, press + Add code layer.",
      extra: "labWindow",
    },
    {
      kicker: "The name",
      title: "Name your pattern first.",
      body: [
        "In the name this pattern box, type the name for your board’s list. Leave it blank and the board uses a layer name like Code 1.",
        "Your draft saves as you work, in this browser only. Look for Saved locally below the name.",
      ],
      extra: "labShots",
    },
    {
      kicker: "Ask an AI",
      title: "Get a pattern from your AI.",
      body: [
        "Select a JS row in Layers, press Copy prompt in Code, and send it to ChatGPT, Claude or Gemini. It asks for five variations; the practice AI on wide screens gives one.",
        "Copy one JavaScript block, press Paste in the Lab and check Preview for the new pattern.",
      ],
      warn: "Paste replaces the selected layer’s code. Allow clipboard access or paste into the box the Lab opens and press OK.",
      extra: "labShots",
    },
    {
      kicker: "Color Ramp",
      title: "Add colour.",
      body: [
        "The pattern starts in black and white. The prompt asks for a v-field, a value from 0 to 1 for each pixel, and the layer’s Color Ramp turns those values into colours.",
        "Press Random ramp until you like the colours, or click the bar to add a colour stop. The ramp goes to the board with your pattern.",
      ],
      extra: "labShots",
    },
    {
      kicker: "Knobs",
      title: "Set the knob ranges.",
      body: [
        "Drag one of the four sliders in Knobs and watch Preview. K1 is at the top. All layers share the same four knobs.",
        "The // @knobs line in the code sets their names and starting ranges. Double-click a box at either end of a slider, type a number and press Enter. The board uses the new range too.",
      ],
      extra: "labShots",
    },
    {
      kicker: "To hardware",
      title: "Convert the pattern to C++.",
      body: [
        "Press To hardware, then Copy the conversion prompt. Send it to your AI to turn the Lab’s JavaScript into a C++ header for the board. Copy the .h it writes.",
        "The practice AI gives you a preset .h with the example’s original colours and knob ranges.",
      ],
      extra: "labShots",
    },
    {
      kicker: "Apply",
      title: "Install your pattern.",
      body: [
        "Paste the .h under Copy the conversion prompt. It should start with #pragma once. When you see Looks like a header ✓, press Next →.",
        "Check that it’s your pattern’s .h, then press ↗ Apply to my Patternflow and sign in if asked. The community server builds the module.",
        "Press Send over Wi-Fi. Your board’s Patterns page opens and installs the module.",
        "Hold K4 and find your pattern by name.",
      ],
      warn: "Connect your phone or computer to the same Wi-Fi as the board. On Android, hold K2 and enter the IP from the NETWORK screen in Device address before sending.",
      extra: "labShots",
    },
    {
      kicker: "Layers",
      title: "Stack two layers.",
      body: [
        "In Layers, press + Code for a pattern with its own ramp, or + Pixel for pixel art or an image, then adjust Opacity and Blend.",
        "Tick masks layer below. Bright parts of a code layer or painted pixels reveal the layer directly below. To hardware gives you a prompt for each code layer.",
      ],
      note: "I made layers for pixel art. Code is bad at drawing one particular picture, and I thought a picture with a few things moving on it would be fun enough. With masks, it's a bit like compositing.",
      extra: "labShots",
    },
    {
      kicker: "Graphic Export",
      title: "Save a picture or video.",
      body: [
        "In Graphic Export, choose a size up to 4096 px per side, then press Save PNG for a picture or ● Record for an MP4 or WebM video. Both run in your browser.",
      ],
      note: "The pictures on my business card came out of Graphic Export, and so did a high-res entry to a media-art competition. It didn't get in.",
      extra: "labShots",
    },
    {
      kicker: "Director",
      title: "Animate a knob.",
      body: [
        "In Director, double-click two spots a little apart in the same knob lane. A curve joins the two keyframes. Press ▶ to watch the knob value follow it.",
        "Press .pfs for a board with the Performance edition, .mid for Ableton, or Render… for a video.",
      ],
      note: "It sets knob moves up ahead of time. With Graphic Export you could bake them to a piece of sound and play the video out beside it, but that isn't live, so it isn't for me. Where it really pays off is the Performance edition.",
      extra: "labShots",
    },
    {
      kicker: "Publish",
      title: "Share your pattern.",
      body: [
        "To share it with the .h for other boards, open To hardware, press Next →, then Upload to the community.",
        "Share at the top leaves the .h out. Both need a sign-in, and a pattern made from someone else’s goes up as a fork.",
        "For a JS-only pattern from 01, make its .h here and propose it on the original page with Port this pattern (.h).",
      ],
      note: "A Director show can go on someone's pattern the same way, as a performance. I should make one and put it up too; I keep putting it off.",
      extra: "labShots",
    },
  ],
};

const ko: SceneCopy = {
  num: "02",
  title: "내 패턴",
  lede: "AI에게 패턴을 받아 브라우저에서 색과 노브 범위를 정한 뒤 내 보드로 보내요.",
  steps: [
    {
      kicker: "Pattern Lab",
      title: "랩을 열어요.",
      body: [
        "patternflow.work/pattern-lab을 열어요. 설치나 로그인은 필요 없고, 작업은 이 브라우저에 저장돼요.",
        "화면이 넓으면 가이드 옆 랩에서 포인터를 따라 해 보세요. 왼쪽은 Preview, 가운데는 Code, 오른쪽은 Knobs와 Color Ramp예요.",
        "폰에선 Preview 아래에 탭이 모여 있어요. 안 보이는 탭은 Panels ▾에서 찾아요.",
      ],
      warn: "기존 작업을 남겨 두려면 Recent ▾에서 Park this and start fresh를 누르세요.",
      fix: "Code 탭이 비었으면 + Add code layer를 누르세요.",
      extra: "labWindow",
    },
    {
      kicker: "이름",
      title: "이름부터 지어요.",
      body: [
        "name this pattern 자리에 보드 목록에 띄울 이름을 적어요. 비워 두면 Code 1 같은 레이어 이름이 떠요.",
        "작업은 이 브라우저에만 자동으로 저장돼요. 저장되면 이름 아래에 Saved locally라고 떠요.",
      ],
      extra: "labShots",
    },
    {
      kicker: "AI에게",
      title: "프롬프트로 새 패턴을 받아요.",
      body: [
        "Layers에서 JS가 붙은 줄을 고르고 Code 탭에서 Copy prompt를 눌러요. ChatGPT나 Claude, Gemini에 붙여넣어 패턴 다섯 가지를 요청해요. 넓은 화면에선 연습용 AI가 예제 하나를 줘요.",
        "마음에 드는 자바스크립트 코드 하나를 복사해 랩에서 Paste를 누르고, Preview에서 새 패턴을 확인하세요.",
      ],
      warn: "Paste를 누르면 선택한 레이어의 코드를 덮어써요. 클립보드 읽기를 허용하거나, 입력창이 뜨면 붙여넣고 확인을 눌러요.",
      extra: "labShots",
    },
    {
      kicker: "Color Ramp",
      title: "색을 입혀요.",
      body: [
        "처음엔 흑백이에요. 프롬프트로 요청한 v-field에는 픽셀마다 0에서 1 사이의 값이 하나씩 있고, 색은 레이어의 Color Ramp에서 그 값에 맞춰 입혀요.",
        "Random ramp를 누를 때마다 미리보기 색이 바뀌고, 색 막대를 누르면 새 색을 넣을 지점이 생겨요. 보드로 보낼 때 색도 함께 들어가요.",
      ],
      extra: "labShots",
    },
    {
      kicker: "노브",
      title: "노브의 범위를 정해요.",
      body: [
        "Knobs에서 슬라이더를 하나 끌면서 미리보기를 보세요. 맨 위가 K1이에요. 노브 네 개를 모든 레이어에서 같이 써요.",
        "코드의 // @knobs 줄에 노브 이름과 처음 범위가 있어요. 슬라이더 양끝의 숫자를 두 번 클릭해 새 값을 적고 Enter를 누르세요. 보드에서도 노브 값이 이 범위 안에서 바뀌어요.",
      ],
      extra: "labShots",
    },
    {
      kicker: "To hardware",
      title: "패턴을 보드용 C++로 바꿔요.",
      body: [
        "To hardware를 누르고 Copy the conversion prompt로 복사한 프롬프트를 내 AI에게 보내세요. 자바스크립트 패턴을 보드용 C++ 헤더로 바꿔 주면 그 .h를 복사해요.",
        "연습용 AI는 미리 준비한 .h를 줘요. 색과 노브 범위는 예제의 원래 값 그대로예요.",
      ],
      extra: "labShots",
    },
    {
      kicker: "Apply",
      title: "내 패턴을 보드에 올려요.",
      body: [
        "Copy the conversion prompt 아래에 #pragma once로 시작하는 .h를 붙여넣어요. Looks like a header ✓가 뜨면 Next →를 눌러요.",
        "내 패턴의 .h인지 확인하고 ↗ Apply to my Patternflow를 눌러요. 로그인 창이 뜨면 로그인하세요. 커뮤니티 서버에서 모듈을 만들어요.",
        "Send over Wi-Fi를 눌러요. 보드의 Patterns 페이지가 열리고 패턴이 설치돼요.",
        "K4를 꾹 눌러 목록에서 내 패턴 이름을 찾아요.",
      ],
      warn: "폰이나 컴퓨터를 보드와 같은 와이파이에 연결하세요. 안드로이드라면 보내기 전에 K2를 꾹 눌러 NETWORK 화면에 뜬 IP를 Device address에 넣어요.",
      extra: "labShots",
    },
    {
      kicker: "레이어",
      title: "레이어를 겹쳐요.",
      body: [
        "Layers에서 + Code를 누르면 색을 따로 정할 패턴이 위에 생겨요. 픽셀아트나 이미지는 + Pixel로 올려요. Opacity로 불투명도를, Blend로 색을 섞는 방식을 정해요.",
        "masks layer below에 체크하면 코드 레이어의 밝은 곳이나 직접 칠한 픽셀에만 바로 아래 레이어가 보여요. 보드로 보낼 땐 코드 레이어마다 프롬프트가 하나씩 있어요.",
      ],
      note: "레이어는 픽셀아트를 넣고 싶어서 만들었다. 코드만으로 구체적인 그림을 그리기는 어렵고, 그림 위로 몇 가지만 움직여도 꽤 재밌겠다 싶었다. 마스크까지 쓰면 컴포지팅하는 기분도 난다.",
      extra: "labShots",
    },
    {
      kicker: "Graphic Export",
      title: "그림이나 영상으로 저장해요.",
      body: [
        "Graphic Export에서 크기(한 변 최대 4096px)를 고른 뒤 그림은 Save PNG로, MP4나 WebM 영상은 ● Record로 저장하세요. 둘 다 브라우저에서 만들어요.",
      ],
      note: "내 명함에 들어간 그림을 Graphic Export로 만들었다. 고해상도로 뽑아 미디어아트 공모전에도 냈는데, 결과는 탈락.",
      extra: "labShots",
    },
    {
      kicker: "Director",
      title: "노브 움직임을 미리 정해요.",
      body: [
        "Director에서 노브 하나를 골라 같은 줄에 간격을 두고 두 곳을 더블클릭하면 키프레임 두 개가 곡선으로 이어져요. ▶를 누르면 곡선을 따라 노브 값이 바뀌어요.",
        "퍼포먼스 에디션 보드에는 .pfs를, 에이블톤에는 .mid를 써요. 영상으로 저장하려면 Render…를 눌러요.",
      ],
      note: "노브 움직임을 미리 짜 두는 기능이다. Graphic Export랑 엮으면 어떤 소리에 맞춰 구운 영상을 같이 틀 수도 있겠지만, 라이브가 아니라서 나랑은 안 맞는다. 제일 빛을 보는 건 퍼포먼스 에디션에서다.",
      extra: "labShots",
    },
    {
      kicker: "공유",
      title: "내 패턴을 커뮤니티에 올려요.",
      body: [
        "To hardware에서 Next →를 누르고 Upload to the community를 고르면 .h까지 올라가서 다른 사람도 보드에 설치할 수 있어요.",
        "맨 위 Share로 올리면 .h는 빠져요. 둘 다 로그인해야 하고 다른 사람의 패턴을 고쳤다면 원본과 연결된 포크로 올라가요.",
        "01장에서 본 JS만 있는 패턴에 .h를 보태려면 여기서 만든 뒤 원본 페이지의 Port this pattern (.h)로 제안하세요.",
      ],
      note: "디렉터로 만든 쇼도 같은 식으로 남의 패턴에 퍼포먼스로 붙일 수 있다. 나도 하나 만들어 올려야 하는데, 계속 미루는 중이다.",
      extra: "labShots",
    },
  ],
};

export const LAB_COPY: Record<GuideLang, SceneCopy> = { en, ko };
