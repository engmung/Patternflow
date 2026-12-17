import type { ClosingCopy, OpeningCopy, SceneCopy } from "../copy";
import type { GuideLang } from "../store";
import type { CheckCard, LinkCard } from "../build/cards";

// Build (/guide/build) — every word of the guide, in both languages: for
// someone who solders a Patternflow from bare parts. Its title for search and
// sharing, the opening, the chapters, the end, and the words on the cards
// inside its steps (build/BuildCards.tsx). The chapters line up with
// scenes/build.ts by id, and their steps one-to-one (pages.test.ts checks
// both). The small print every guide shares — "Stuck here?" — is copy.ts's
// `ui`.
//
// The written sources are the truth: BUILD_GUIDE.md (the v3.9 board), the BOM
// (hardware/bom/bom_v3.9.csv), hardware/**/README.md. The parts list on the
// page is the CSV itself (build/bom.ts); what is here is only what a card
// says about a line, keyed by its reference (build/build.test.ts checks every
// line has one). The list is made to be scanned: a quantity, a part, its
// reference and a few words. What to order it by, alternates and sourcing
// notes are behind the line, or left to the file and BUILD_GUIDE §1, which
// the card links. One line says more, because it is the one that goes wrong:
// the LED panel, with the listing BUILD_GUIDE §1 recommends and the way to
// docs/panel-compatibility.md. The board's known issues are BUILD_GUIDE.md
// §10: link there, don't restate them. The board has one power input, J4, the
// screw terminal: USB-C is never power. Firmware is the Play guide's 01 Flash,
// not repeated here: the step that sends a builder there says only the order
// that chapter goes in, so nobody starts at the button. BOOT and RST first,
// every first flash; then Flash Patternflow; the Wi-Fi step that usually
// doesn't appear after it (RST, then Connect to Wi-Fi from the flasher again);
// the panel's own network as the way round, once it is lit. The hand-off card
// stops the builder at that chapter's Power step, because seating the DevKit
// and the first power are this guide's; First light then names the step
// after it, the panel's own network, for whoever skipped the Wi-Fi. There
// are no kits.
//
// No multimeter, anywhere: the maker cut the short check, the continuity
// check and the 5 V measurement as steps nobody needs. After the wiring the
// build goes straight on to the firmware, the DevKit and first light; what a
// builder checks before power is what they can see, the +5v marks
// (build/build.test.ts keeps the meter out).
//
// The LED panel goes into the frame from the FRONT and stops on the twelve
// tabs inside it. The tabs are part of the frame (encloser.stl's frame halves,
// the .blend's 0904_v3.9 body; docs/build-guide/images/v3/02, 11–13), and the
// M4 screws go in from behind, through the tabs, into the panel's own
// threads. Only for_other_panels/ has a separate mounting part.
//
// The board's two faces are "the printed side" (all its lettering, the
// sockets, J1, J3, J4 and C11 — KiCad's F side) and "the plain side" (where
// the encoders' bodies sit). Not "front" and "back": the docs use "back" for
// both the encoder side and J4's, which are opposite faces.
//
// The two covers are named as the Play guide names them, because a builder
// is sent into its 01 Flash mid-build: "the back panel" is the big snap-fit
// plate, "the back cover" the small one that slides over the board.

export type BuildLink = { label: string; href: string };

/** The words on the cards inside the steps (build/BuildCards.tsx). */
export type BuildCardsCopy = {
  bom: {
    /**
     * The few words on a line, by its reference ("SW1-SW4") — or, for a part
     * with none, its name. Every line has them but the LED panel, whose line
     * is `panel`.
     */
    tips: Record<string, string>;
    /** A line's name where the file's English one is not what a reader would call it (Korean). The file's own name is then behind the line. */
    names?: Record<string, string>;
    /** Behind a line: an alternate, a sourcing note. A sentence or two, for the lines that have one. */
    more: Record<string, string>;
    /** Behind a line: what its rows are called — the file's name for it, its spec, the part number to order by. */
    labels: { name: string; spec: string; mpn: string };
    /** The LED panel's line: the listing BUILD_GUIDE §1 recommends, a word on that link, and the way to the compatibility doc. */
    panel: { listing: BuildLink; note: string; other: BuildLink };
    /** The link to the file under the list. */
    source: string;
    /** Beside it: the sourcing notes, BUILD_GUIDE §1. */
    guide: BuildLink;
    /** In place of the list when the page was built without the file. */
    missing: string;
  };
  tools: {
    items: { label: string; where: string; href: string }[];
    /** Under the list: where the ticks are kept. */
    kept: string;
  };
  figures: { value: string; label: string }[];
  caseFiles: {
    head: [bed: string, file: string, note: string];
    rows: { bed: string; file: string; href: string; note: string }[];
    settingsLabel: string;
    settings: string[];
    links: BuildLink[];
  };
  order: {
    /** Sockets, J1/J3/J4, C11, the encoders — the chapter's steps 1–4. */
    steps: [string, string, string, string];
    video: BuildLink;
    /** The video's note: the v3.0 board's USB-C part, which v3.9 doesn't have. */
    skip: string;
  };
  terminals: {
    /** How the drawing is seen. */
    seen: string;
    red: string;
    black: string;
    /** The DevKit's end, at the bottom edge. */
    usb: string;
    /** What each terminal is for. */
    j4: string;
    j3: string;
  };
  checks: Record<CheckCard, string[]>;
  handoff: { label: string; href: string; line: string };
  /** The long-press screens, K1..K4. */
  knobMap: { screens: [string, string, string, string] };
  links: Record<LinkCard, BuildLink[]>;
};

export type BuildCopy = {
  meta: { title: string; description: string };
  /** The guide's name: in the hub, and where a "Stuck here?" issue says the reader was. */
  name: string;
  opening: OpeningCopy;
  /** The chapters, in order: each one's id (its scene in scenes/build.ts, its #anchor) and words. */
  chapters: { id: string; copy: SceneCopy }[];
  next: ClosingCopy;
  cards: BuildCardsCopy;
};

const REPO = "https://github.com/engmung/Patternflow";
export const BUILD_GUIDE_MD = `${REPO}/blob/main/BUILD_GUIDE.md`;
const BLOB = `${REPO}/blob/main`;
const TREE = `${REPO}/tree/main`;
const PCBWAY = "https://www.pcbway.com/project/shareproject/Patternflow_An_LED_synthesizer_776d796c.html";
const MAKERWORLD = "https://makerworld.com/en/models/3072492-patternflow-open-source-led-synthesizer-case#profileId-3459015";
const SOLDER_VIDEO = "https://youtu.be/NZCjMBCsDAc";
const ASSEMBLY_VIDEO = "https://youtu.be/J9C9bZgkNKs";
// BUILD_GUIDE.md by section. Not §5: the GPIO0 note is at that section's far
// end, and what a reader lands on at its top is the multimeter pass this guide
// does not have. The note's substance is issue #16, and §10 lists it.
const GUIDE_SECTION = {
  bom: `${BUILD_GUIDE_MD}#1-bill-of-materials-bom`,
  tools: `${BUILD_GUIDE_MD}#what-you-also-need-not-in-bom`,
  print: `${BUILD_GUIDE_MD}#4-3d-printing`,
  case: `${BUILD_GUIDE_MD}#6-case-assembly`,
  issues: `${BUILD_GUIDE_MD}#10-known-issues--design-notes`,
};
const ISSUE_16 = `${REPO}/issues/16`;
const PANEL_DOC = `${BLOB}/docs/panel-compatibility.md`;
/** The panel BUILD_GUIDE §1 recommends: the one the case is measured around (build/build.test.ts keeps the two in step). */
export const PANEL_LISTING = "https://s.click.aliexpress.com/e/_c3SVdcQr";
const GERBER = `${BLOB}/hardware/pcb/gerber/patternflow_v3.9_gerber.zip`;
const KICAD = `${TREE}/hardware/pcb/kicad`;
const CASE_256 = `${BLOB}/hardware/case/bed_256mm/encloser.stl`;
const CASE_330 = `${BLOB}/hardware/case/bed_330mm/encloser.stl`;
const CASE_OTHER = `${TREE}/hardware/case/bed_256mm/for_other_panels`;
const CASE_DIR = `${TREE}/hardware/case`;
const THREE_MF = `${BLOB}/hardware/case/bed_256mm/patternflow_v3.3mf`;

const en: BuildCopy = {
  meta: {
    title: "Build a Patternflow",
    description:
      "The Build guide: a Patternflow soldered from bare parts — the parts list, the board order, the printed case, soldering, putting it together and first light — shown on the real v3.9 hardware in 3D.",
  },
  name: "Build",
  opening: {
    kicker: "The guide · Build",
    title: "Build one from scratch.",
    lede: "Order the board and print the case. Once the parts arrive, soldering and assembly take about an hour.",
    scroll: "Scroll",
    chapters: ["Gather", "Order & print", "Solder", "Into the case", "Wire", "Firmware", "Check & close"],
    back: { label: "All guides", to: "hub" },
  },
  chapters: [
    {
      id: "gather",
      copy: {
        num: "01",
        title: "Gather the parts",
        lede: "Everything is on the parts list. Order first: shipping is the slow part.",
        steps: [
          {
            kicker: "On the board",
            title: "Seven lines on the parts list.",
            body: [
              "Tap a row for its part number. Order from Mouser, DigiKey or another supplier. All soldering is through-hole.",
            ],
            extra: "build:bomBoard",
          },
          {
            kicker: "Off the board",
            title: "A panel, screws, a cable, a power bank.",
            body: [
              "Order the LED panel from the linked listing. The case fits its screw holes. The ribbon and power cable come with it.",
            ],
            warn: "Check the driver IC before buying another panel. “HUB75E” alone is no guarantee. S-PWM video walls stay dark with any firmware.",
            extra: "build:bomOff",
          },
          {
            kicker: "On the bench",
            title: "Check your tools.",
            body: ["Tick off what you already have."],
            extra: "build:tools",
          },
          {
            kicker: "Budget and time",
            title: "Budget US$100–200.",
            body: [
              "Order early. Shipping, minimum orders and a reprint or two add up. Treat $100 as the low end.",
            ],
            extra: "build:figures",
          },
        ],
      },
    },
    {
      id: "print",
      copy: {
        num: "02",
        title: "Order the board, print the case",
        lede: "The board comes from a PCB fab. The case and the knobs come off your printer.",
        steps: [
          {
            kicker: "The board",
            title: "Order the v3.9 board.",
            body: [
              "The PCBWay project needs no upload and supports Patternflow. For any other fab, upload the v3.9 Gerber zip. JLCPCB is usually cheapest.",
            ],
            warn: "Order v3.x only. The v2.1 board won't fit these cases. Files in gerber/experiment/ are unverified.",
            extra: "build:linksPcb",
          },
          {
            kicker: "The case",
            title: "Match the file to your print bed.",
            body: [
              "Print the body in white PLA. Allow about 10 hours. Bambu owners can use the tuned MakerWorld profiles or the same four-plate project below.",
            ],
            extra: "build:caseFiles",
          },
          {
            kicker: "Knobs",
            title: "Print the knobs separately.",
            body: [
              "Print all four in black PLA on one plate. For the BOM's 20 mm shafts, use knobs_20mm.stl. For 15 mm shafts, use knobs_15mm.stl.",
              "Black knobs on a white case give Patternflow its look.",
            ],
          },
          {
            kicker: "256 mm only",
            title: "Glue the halves right away.",
            body: [
              "Skip this step for the one-piece 330 mm body.",
              "Glue the 256 mm frame halves together with CA as soon as they're off the bed. Do the same for the back panel. Use masking tape to hold each pair while the glue cures. Solder while you wait.",
              "A hairline gap in the light is normal. Fill it with putty or baking soda and CA.",
            ],
          },
        ],
      },
    },
    {
      id: "solder",
      copy: {
        num: "03",
        title: "Solder the board",
        lede: "Every joint is big and through-hole. Four steps, the encoders last.",
        steps: [
          {
            kicker: "Sockets",
            title: "Sockets first, on the printed side.",
            body: [
              "On the side with lettering, fit both 1×22 sockets into the U1 rows. Keep them straight and flush. Solder all 44 pins on the plain side.",
              "The DevKit plugs in later. Never solder it.",
            ],
            extra: "build:order",
          },
          {
            kicker: "J1 · J3 · J4",
            title: "Fit the header and both terminals.",
            body: [
              "Printed side up, encoder holes at the top. Fit J1, the 2×8 box header, beside the right socket row. Face the notch toward the sockets at the hole! mark.",
              "Bottom left, fit J4 with wire openings down. Bottom right, fit J3 with openings up. J4 is the board's only power input.",
              "Seat each flush. Solder on the plain side. J1 has 16 pins, J3 and J4 two each.",
            ],
            extra: "build:order",
          },
          {
            kicker: "C11",
            title: "Fit C11 just above J4.",
            body: [
              "Fit the 1000 µF electrolytic capacitor on the printed side. The + hole is nearer the sockets. The stripe (−) faces the edge.",
              "Solder on the plain side, then trim the leads.",
            ],
            warn: "Check the long lead is in + before soldering. Reversing C11 ruins it.",
            extra: "build:order",
          },
          {
            kicker: "SW1–SW4",
            title: "Encoders last, on the plain side.",
            body: [
              "Flip the board. Fit all four bodies on the plain side.",
              "Solder the pins on the printed side. It says ENCODER FACING OTHER SIDE four times.",
            ],
            warn: "Double-check the side before soldering each encoder. On the wrong side its shaft won't reach the case front, and it's hard to remove.",
            extra: "build:order",
          },
        ],
      },
    },
    {
      id: "case",
      copy: {
        num: "04",
        title: "Into the case",
        lede: "The panel first, then the board — with its power lead already through the case.",
        steps: [
          {
            kicker: "The panel",
            title: "From the front, IN toward the top.",
            body: [
              "Once the glue has cured, find HUB-75E IN on the panel's back. Keep IN at the knob end so the ribbon reaches J1.",
              "With the LEDs facing out, slide the panel in from the front until it rests on all 12 tabs.",
            ],
            warn: "There's almost no clearance. Press slowly. Forcing it can crack the frame.",
          },
          {
            kicker: "M4 screws",
            title: "Screw it in from behind.",
            body: [
              "Turn the case over. Drive M4 screws through the tabs into the panel's threaded holes. Fill all 12 holes or spread six screws across the corners and middle for a firm hold.",
              "For a different panel, match its screws and check the adjustable mount in for_other_panels.",
            ],
          },
          {
            kicker: "Power lead",
            title: "The lead goes in before the board.",
            body: [
              "Cut the USB cable. Keep the power-bank plug. Strip only red (+5 V) and black (GND).",
              "From the power-bank bay, feed the cut end up through the small cable hole below J4. Not the wide opening beside it, if your case has one.",
              "With the board outside, face the lettering toward you, encoders up. Clamp black on J4's left (GND), red on its right (+5v). Tug each wire.",
            ],
            warn: "Only J4 powers the board. Never use the DevKit's USB ports for power.",
            extra: "build:j4",
          },
          {
            kicker: "The board",
            title: "Slide the board in from behind.",
            body: [
              "Keep the printed side facing you. Guide all four encoder shafts through the front holes. Feed the J4 lead in with the board. The sockets and terminals face the open back.",
            ],
          },
          {
            kicker: "Nuts",
            title: "Tighten the nuts from the front.",
            body: [
              "Thread the supplied nut onto each encoder shaft. Tighten with pliers or a wrench to hold the board against the case front.",
              "Save the knobs for the last step of chapter 07.",
            ],
          },
        ],
      },
    },
    {
      id: "wire",
      copy: {
        num: "05",
        title: "Wiring",
        lede: "Two cables from the panel to the board: the ribbon, then the power pair.",
        steps: [
          {
            kicker: "Ribbon",
            title: "From J1 to the panel's IN.",
            body: [
              "Plug the HUB75 ribbon into J1 and the panel's top connector, IN. Match the key on each plug to the notch in its header.",
              "Leave OUT at the bottom empty.",
            ],
          },
          {
            kicker: "J3",
            title: "Connect the panel's power lead to J3.",
            body: [
              "Plug the cable into the 4-pin header just below the middle of the panel's back. Clamp red to +5v and black to GND on J3.",
              "From behind, follow the +5v marks. J3 has +5v on the left, J4 on the right.",
            ],
            warn: "Reversing J3 can destroy the panel. Double-check polarity before powering up.",
            extra: "build:j3",
          },
        ],
      },
    },
    {
      id: "firmware",
      copy: {
        num: "06",
        title: "Firmware and first light",
        lede: "The DevKit gets its firmware on its own, then goes in.",
        steps: [
          {
            kicker: "Flash",
            title: "Flash the DevKit in Play 01.",
            body: [
              "Keep the DevKit out, antenna up and ports toward you. Connect the left port marked USB to your computer with a USB-C data cable.",
              "Open desktop Chrome or Edge. Hold BOOT, tap RST and release BOOT. Press Flash Patternflow.",
              "No Wi-Fi prompt? That's normal. Tap RST, press Flash Patternflow again and pick the port. Choose Connect to Wi-Fi (2.4 GHz) or skip it. If the panel can't connect, it starts its own network.",
            ],
            extra: "build:handoff",
          },
          {
            kicker: "Seat it",
            title: "Seat the DevKit, power off.",
            body: [
              "Unplug the USB cable. Keep the power bank unplugged until the next step.",
              "Point the USB-C ports toward USB at the bottom edge and the antenna toward the encoders. Press straight into the sockets. Check all 44 pins. Neither row should be off by one.",
            ],
          },
          {
            kicker: "First light",
            title: "Plug in the power bank.",
            body: [
              "Slide in the power bank and connect the J4 lead. Origin lights up in 1–2 seconds. One pattern is normal. Add the Basics pack in Play 03.",
              "Skipped Wi-Fi or couldn't connect? Wait 15 seconds after power-on. Hold K2 (top left from the front) for one second. The panel shows HOTSPOT and its network name. Play 01's last step shows how to join.",
            ],
            extra: "build:linksPlay03",
          },
        ],
      },
    },
    {
      id: "check",
      copy: {
        num: "07",
        title: "Check and close",
        lede: "Every knob, every screen, one power cycle. Then the back goes on, and the knobs last.",
        steps: [
          {
            kicker: "Turn and click",
            title: "Turn and click each shaft.",
            body: [
              "Turn each shaft both ways. The pattern should visibly change. Click each once. On Origin, this resets just that knob.",
              "From the front, left to right, it's K2 and K1 above K4 and K3.",
            ],
            extra: "build:checkKnobs",
          },
          {
            kicker: "Hold",
            title: "Hold each knob for a second.",
            body: [
              "Each opens its own screen. K4 opens the pattern list. Turn to browse, hold again to close.",
            ],
            extra: "build:knobMap",
          },
          {
            kicker: "Power cycle",
            title: "Restart without pressing RST.",
            body: [
              "Unplug the J4 lead from the power bank and plug it back in. Origin should start on its own. If you need RST, see issue #16 for the fix.",
            ],
            extra: "build:linksGpio0",
          },
          {
            kicker: "Close the back",
            title: "Hook the right edge in first.",
            body: [
              "Keep the cables clear of the edges. Hook in the right edge of the large back panel and press along the snap-fit until it clicks.",
              "Slide the small back cover over the board bay.",
            ],
            extra: "build:linksBack",
          },
          {
            kicker: "Last",
            title: "Cover shut, knobs on.",
            body: [
              "Slide the power-bank cover shut. Press the four black knobs onto the shafts.",
              "That's a Patternflow, built.",
            ],
          },
        ],
      },
    },
  ],
  next: {
    title: "It's alive. Now play it.",
    lede: "The next guide is what comes after first light: the four knobs, more patterns, and the device's own console.",
    groups: [{ label: "The next guide", items: ["Knobs — turn, press, hold", "Patterns — 33 more, over Wi-Fi", "Console — every setting, in a browser"], to: "play" }],
    until: "Something not right? The board's known issues are written down:",
    links: [
      { label: "Known issues · BUILD_GUIDE §10", href: GUIDE_SECTION.issues },
      { label: "Soldering video", href: SOLDER_VIDEO },
      { label: "Assembly video", href: ASSEMBLY_VIDEO },
      { label: "BUILD_GUIDE.md", href: BUILD_GUIDE_MD },
    ],
    report: { title: "stuck", where: "The Build guide, somewhere not listed" },
  },
  cards: {
    bom: {
      tips: {
        U1: "Plugs in, never soldered.",
        "U1 (sockets)": "Two rows of 22 pins for the DevKit.",
        "SW1-SW4": "20 mm shaft, to match the knobs.",
        J1: "For the panel's ribbon.",
        J3: "+5 V out to the panel.",
        J4: "The only power input.",
        C11: "The long lead is +. The stripe marks −.",
        "M4 screw": "About 10 mm. 12 is the exact fit, 6 hold it.",
        "USB cable (sacrificial)": "One you can cut: it becomes the power lead.",
        "USB power bank": "5 V. Has to fit the case's compartment.",
      },
      more: {
        U1: "Espressif's own is the reference part. AliExpress modules usually work too.",
        "SW1-SW4": "Pick a 5-pin EC11 with a push switch that fits the PCB and case. Cheap packs fail more often. 15 mm shafts take knobs_15mm.stl.",
        "M4 screw": "Sized for the linked panel. Another panel takes whatever screws its own holes do.",
        "USB power bank": "Look for a power bank that can supply a couple of amps at 5 V.",
      },
      labels: { name: "In the BOM", spec: "Spec", mpn: "Order by" },
      panel: {
        listing: { label: "Recommended listing", href: PANEL_LISTING },
        note: "An affiliate link: it supports Patternflow at no extra cost.",
        other: { label: "Panel compatibility", href: PANEL_DOC },
      },
      source: "The full BOM",
      guide: { label: "Sourcing notes · BUILD_GUIDE §1", href: GUIDE_SECTION.bom },
      missing: "The parts list is the BOM file:",
    },
    tools: {
      items: [
        { label: "A 3D printer with a 256 mm bed or bigger", where: "§4", href: GUIDE_SECTION.print },
        { label: "White PLA for the body, black PLA for the knobs", where: "§4", href: GUIDE_SECTION.print },
        { label: "Soldering iron, solder, flux, tweezers", where: "§1", href: GUIDE_SECTION.tools },
        { label: "Wire cutters, a Phillips screwdriver, a small flathead for the terminals", where: "§1", href: GUIDE_SECTION.tools },
        { label: "CA glue and masking tape, for bonding the printed halves", where: "§4", href: GUIDE_SECTION.print },
        { label: "Putty, or baking soda with CA, for the seams (optional)", where: "§4", href: GUIDE_SECTION.print },
        { label: "Pliers or a wrench, for the encoder nuts", where: "§6", href: GUIDE_SECTION.case },
      ],
      kept: "Your ticks stay in this browser.",
    },
    figures: [
      { value: "~2 weeks", label: "for the parts to arrive" },
      { value: "~10 h", label: "of printing" },
      { value: "~1 h", label: "of soldering and assembly" },
    ],
    caseFiles: {
      head: ["Your bed", "Print", ""],
      rows: [
        { bed: "256 mm · P1S, X1C, A1", file: "bed_256mm/encloser.stl", href: CASE_256, note: "In halves you glue." },
        { bed: "330 mm+ · H2S", file: "bed_330mm/encloser.stl", href: CASE_330, note: "One piece, no gluing. Its DevKit opening is for data, never power." },
        { bed: "Another panel", file: "bed_256mm/for_other_panels/", href: CASE_OTHER, note: "Instead of the 256 mm file: its panel mount adjusts to other hole layouts." },
      ],
      settingsLabel: "Print settings",
      settings: ["0.4 mm nozzle", "0.2 mm layers", "standard supports, not tree", "brim off", "aux fan ~20%"],
      links: [
        { label: "MakerWorld", href: MAKERWORLD },
        { label: "patternflow_v3.3mf", href: THREE_MF },
        { label: "All the case files", href: CASE_DIR },
      ],
    },
    order: {
      steps: ["Sockets", "J1 · J3 · J4", "C11", "Encoders"],
      video: { label: "The soldering, start to finish", href: SOLDER_VIDEO },
      skip: "Filmed on a v3.0 board: skip 11:00–15:18, the USB-C part. v3.9 has no USB-C footprint.",
    },
    terminals: {
      seen: "The printed side, encoders up: how you see the board through the open back.",
      red: "red",
      black: "black",
      usb: "USB",
      j4: "power in",
      j3: "out to the panel",
    },
    checks: {
      checkKnobs: ["K1 turns and clicks", "K2 turns and clicks", "K3 turns and clicks", "K4 turns and clicks"],
    },
    handoff: {
      label: "Flash the DevKit in Play 01",
      href: "/guide/play#flash-2",
      line: "Play opens in a new tab. Stop before the Power step. Come back here to seat the DevKit and switch on.",
    },
    knobMap: { screens: ["Brightness", "Network: Wi-Fi and IP, or HOTSPOT", "Each knob's number", "Pattern select"] },
    links: {
      linksPcb: [
        { label: "PCBWay shared project", href: PCBWAY },
        { label: "Gerber zip, v3.9", href: GERBER },
        { label: "KiCad source", href: KICAD },
      ],
      linksWiring: [{ label: "The wiring at 06:57 in the assembly video", href: `${ASSEMBLY_VIDEO}?t=417` }],
      linksPlay03: [{ label: "More patterns: Play 03", href: "/guide/play#patterns" }],
      linksGpio0: [
        { label: "Issue #16 · RST needed at power-up", href: ISSUE_16 },
        { label: "Known issues · BUILD_GUIDE §10", href: GUIDE_SECTION.issues },
      ],
      linksBack: [{ label: "Closing the back at 09:11 in the assembly video", href: `${ASSEMBLY_VIDEO}?t=551` }],
    },
  },
};

const ko: BuildCopy = {
  meta: {
    title: "패턴플로우 조립하기",
    description:
      "부품 주문부터 기판 발주, 케이스 출력, 납땜과 조립, 첫 점등까지. 패턴플로우를 직접 만드는 전 과정을 실제 v3.9 하드웨어 3D 모델로 보여줘요.",
  },
  name: "조립",
  opening: {
    kicker: "가이드 · 조립",
    title: "처음부터 직접 만들어요.",
    lede: "기판을 주문하고 케이스를 출력해요. 부품을 다 모으면 납땜과 조립에 한 시간쯤 걸려요.",
    scroll: "스크롤",
    chapters: ["부품", "주문과 출력", "납땜", "케이스", "배선", "펌웨어", "점검과 마무리"],
    back: { label: "가이드 전체", to: "hub" },
  },
  chapters: [
    {
      id: "gather",
      copy: {
        num: "01",
        title: "부품 모으기",
        lede: "필요한 건 부품 목록에 다 있어요. 배송이 제일 오래 걸리니 주문부터 해 두세요.",
        steps: [
          {
            kicker: "기판 위",
            title: "기판에 쓸 부품 일곱 가지예요.",
            body: [
              "항목을 눌러 부품 번호를 보고 Mouser나 DigiKey 등에서 주문해요. 납땜은 모두 스루홀이에요.",
            ],
            extra: "build:bomBoard",
          },
          {
            kicker: "기판 밖",
            title: "패널, 나사, 케이블, 보조배터리.",
            body: [
              "아래 링크의 LED 패널에 맞춰 케이스를 설계했어요. 이 패널을 주문하면 리본 케이블과 전원선도 함께 와요.",
            ],
            warn: "다른 패널은 주문 전에 드라이버 IC를 확인해요. ‘HUB75E’만으론 몰라요. S-PWM 비디오 월 패널은 펌웨어를 바꿔도 켜지지 않아요.",
            extra: "build:bomOff",
          },
          {
            kicker: "작업대 위",
            title: "공구를 챙겨요.",
            body: ["이미 준비한 것부터 체크해요."],
            extra: "build:tools",
          },
          {
            kicker: "예산과 시간",
            title: "예산은 미화 100~200달러예요.",
            body: [
              "배송이 가장 오래 걸리니 부품부터 주문해요. 100달러는 최소 비용이에요. 배송비나 최소 주문 수량, 한두 번 더 뽑는 비용까지 생각해 두세요.",
            ],
            extra: "build:figures",
          },
        ],
      },
    },
    {
      id: "print",
      copy: {
        num: "02",
        title: "기판 주문, 케이스 출력",
        lede: "기판은 제작 업체에 주문하고 케이스와 노브는 3D 프린터로 직접 뽑아요.",
        steps: [
          {
            kicker: "기판",
            title: "v3.9 기판을 주문해요.",
            body: [
              "PCBWay 공유 프로젝트로 주문하면 파일을 올릴 필요가 없고 패턴플로우 개발에도 보탬이 돼요. 다른 업체엔 v3.9 거버 압축 파일을 올려요. 대개 JLCPCB가 가장 저렴해요.",
            ],
            warn: "v3.x만 주문해요. v2.1은 크기가 달라 이 케이스에 안 맞아요. gerber/experiment/ 파일은 검증 전이니 주문하지 마세요.",
            extra: "build:linksPcb",
          },
          {
            kicker: "케이스",
            title: "베드 크기에 맞는 파일을 골라요.",
            body: [
              "본체는 흰색 PLA로 뽑아요. 10시간쯤 걸려요. 뱀부 프린터용 설정은 MakerWorld에 있어요. 같은 4플레이트 프로젝트 파일을 아래에서도 받을 수 있어요.",
            ],
            extra: "build:caseFiles",
          },
          {
            kicker: "노브",
            title: "노브는 검은색으로 따로 뽑아요.",
            body: [
              "검정 PLA로 한 판에 네 개를 뽑아요. BOM의 20 mm 축에는 knobs_20mm.stl을, 15 mm 축에는 knobs_15mm.stl을 써요.",
              "하얀 본체에 까만 노브. 이 대비가 패턴플로우의 인상을 만들어요.",
            ],
          },
          {
            kicker: "256 mm만",
            title: "출력한 위아래 조각을 바로 붙여요.",
            body: [
              "330 mm 일체형은 이 단계를 건너뛰어요.",
              "256 mm용은 프레임과 뒤판이 각각 위아래로 나뉘어요. 베드에서 떼자마자 짝을 맞춰 순간접착제(CA)로 붙여요. 마스킹 테이프로 고정하고 굳는 동안 납땜해요.",
              "뒤에서 빛을 비추면 접합선에 실틈이 보여요. 원래 그래요. 퍼티로 메우거나 베이킹소다를 채우고 순간접착제를 떨어뜨려요.",
            ],
          },
        ],
      },
    },
    {
      id: "solder",
      copy: {
        num: "03",
        title: "기판 납땜",
        lede: "부품이 전부 큼직한 스루홀이라 납땜하기 편해요. 네 단계로 나뉘고 엔코더는 맨 마지막에 달아요.",
        steps: [
          {
            kicker: "소켓",
            title: "소켓부터 글씨 있는 면에 꽂아요.",
            body: [
              "U1 구멍 두 줄에 1×22 소켓을 하나씩 꽂아요. 두 줄 모두 들뜨지 않게 똑바로 맞추고 글씨 없는 면에서 44핀을 납땜해요.",
              "DevKit은 나중에 소켓에 꽂아요. 절대 납땜하지 않아요.",
            ],
            extra: "build:order",
          },
          {
            kicker: "J1 · J3 · J4",
            title: "헤더와 나사 단자 두 개를 꽂아요.",
            body: [
              "글씨가 보이게 엔코더 구멍을 위로 놓아요. 오른쪽 소켓 옆에 2×8 박스 헤더 J1을 꽂아요. 홈은 소켓 쪽 hole! 표시에 맞춰요.",
              "왼쪽 아래 J4는 전선 입구가 아래로, 오른쪽 아래 J3는 위로 가게 꽂아요. J4가 기판의 유일한 전원 입력이에요.",
              "기판에 바짝 붙이고 글씨 없는 면에서 J1은 16핀, J3와 J4는 2핀씩 납땜해요.",
            ],
            extra: "build:order",
          },
          {
            kicker: "C11",
            title: "J4 바로 위에 C11을 꽂아요.",
            body: [
              "글씨 있는 면에 1000 µF 전해 커패시터를 꽂아요. + 구멍은 소켓 쪽, 몸통의 띠(−)는 기판 가장자리 쪽이에요.",
              "글씨 없는 면에서 납땜하고 니퍼로 다리를 잘라요.",
            ],
            warn: "납땜 전에 긴 다리가 + 구멍에 있는지 봐요. 거꾸로 꽂으면 C11이 망가져요.",
            extra: "build:order",
          },
          {
            kicker: "SW1–SW4",
            title: "엔코더 몸통은 글씨 없는 면에 둬요.",
            body: [
              "마지막으로 기판을 뒤집고 엔코더 네 개를 꽂아요.",
              "다리가 나온 글씨 있는 면에서 납땜해요. ENCODER FACING OTHER SIDE라고 네 번 적힌 쪽이에요.",
            ],
            warn: "납땜 전에 몸통이 글씨 없는 면에 있는지 두 번 확인해요. 거꾸로 달면 축이 앞으로 안 나오고 빼기도 힘들어요.",
            extra: "build:order",
          },
        ],
      },
    },
    {
      id: "case",
      copy: {
        num: "04",
        title: "케이스에 넣기",
        lede: "패널을 먼저 앉히고 기판을 넣어요. 전원선은 기판을 넣기 전에 미리 케이스 안으로 빼 둬야 해요.",
        steps: [
          {
            kicker: "패널",
            title: "앞쪽에서 끼우고 IN은 위로 둬요.",
            body: [
              "접착제가 굳으면 패널 뒷면의 HUB-75E IN을 찾아요. IN이 노브 쪽에 있어야 리본 케이블이 J1에 닿아요.",
              "LED가 바깥을 향하게 잡고 프레임 앞쪽에서 패널을 넣어요. 뒷면이 안쪽 고정 탭 12개에 닿으면 멈춰요.",
            ],
            warn: "틈이 거의 없어요. 억지로 밀면 프레임이 갈라질 수 있으니 조금씩 눌러요.",
          },
          {
            kicker: "M4 나사",
            title: "뒤에서 나사로 고정해요.",
            body: [
              "케이스를 뒤집어요. 탭 구멍에 M4 나사를 넣고 패널의 나사산에 조여요. 12개를 다 채우면 가장 좋고 모서리와 가운데에 6개만 고루 조여도 단단해요.",
              "다른 패널은 구멍에 맞는 나사를 쓰고 for_other_panels 폴더의 조절식 고정부가 맞는지 봐요.",
            ],
          },
          {
            kicker: "전원선",
            title: "기판보다 전원선을 먼저 넣어요.",
            body: [
              "보조배터리 쪽 플러그를 남기고 USB 케이블을 잘라요. 겉피복을 벗기고 빨간 선(+5 V)과 검은 선(GND)만 끝을 까요.",
              "자른 끝을 보조배터리 칸에서 J4 아래 작은 케이블 구멍으로 밀어 올려요. 옆에 넓은 구멍이 있는 케이스도 있는데, 거기가 아니에요.",
              "기판은 케이스 밖에 둬요. 글씨가 보이고 엔코더가 위에 오면 J4 왼쪽(GND)에 검은 선, 오른쪽(+5v)에 빨간 선을 물려요. 나사를 조이고 한 가닥씩 당겨 봐요.",
            ],
            warn: "전원은 J4로만 넣어요. DevKit의 USB 포트로는 절대 넣지 않아요.",
            extra: "build:j4",
          },
          {
            kicker: "기판",
            title: "케이스 뒤쪽에서 기판을 넣어요.",
            body: [
              "글씨 있는 면이 내 쪽을 향하게 잡고 엔코더 축 네 개를 앞쪽 구멍에 맞춰요. J4 전원선도 함께 밀어 넣어요. 소켓과 단자는 열린 뒤쪽을 향해요.",
            ],
          },
          {
            kicker: "너트",
            title: "앞에서 너트를 조여 고정해요.",
            body: [
              "앞으로 나온 축 네 개에 동봉된 너트를 하나씩 끼워요. 펜치나 렌치로 조이면 기판이 케이스 앞면에 밀착돼요.",
              "노브는 07장 마지막에 끼워요.",
            ],
          },
        ],
      },
    },
    {
      id: "wire",
      copy: {
        num: "05",
        title: "배선",
        lede: "패널과 기판을 케이블 두 개로 연결해요. 리본 케이블을 먼저 꽂고 이어서 전원선을 물려요.",
        steps: [
          {
            kicker: "리본 케이블",
            title: "J1에서 패널의 IN으로.",
            body: [
              "패널에 딸려 온 HUB75 리본 케이블을 기판의 J1과 패널 위쪽 IN에 꽂아요. 양쪽 플러그의 돌기를 각각 헤더 홈에 맞춰 끝까지 눌러요.",
              "아래쪽 OUT은 비워 둬요.",
            ],
          },
          {
            kicker: "J3",
            title: "패널 전원선은 J3에 물려요.",
            body: [
              "패널 뒷면 중앙 바로 아래 4핀 단자에 전원선을 꽂아요. 반대쪽은 J3에 물려요. 빨간 선은 +5v, 검은 선은 GND예요.",
              "뒤에서 보면 +5v는 J3의 왼쪽, J4의 오른쪽이에요. 기판의 +5v 표시에 맞춰요.",
            ],
            warn: "J3 극성이 반대면 패널이 탈 수 있어요. 전원을 넣기 전에 두 번 확인해요.",
            extra: "build:j3",
          },
        ],
      },
    },
    {
      id: "firmware",
      copy: {
        num: "06",
        title: "펌웨어와 첫 점등",
        lede: "DevKit에 먼저 펌웨어를 구운 뒤에 기판 소켓에 꽂아요.",
        steps: [
          {
            kicker: "굽기",
            title: "연주 가이드 01장에서 구워요.",
            body: [
              "DevKit은 기판에 꽂지 말고 안테나를 위로, 포트를 내 쪽으로 둬요. 왼쪽 USB 포트와 컴퓨터를 USB-C 데이터 케이블로 연결해요.",
              "데스크톱 크롬이나 엣지를 열어요. BOOT를 누른 채 RST를 한 번 눌렀다 떼요. BOOT를 떼고 Flash Patternflow를 눌러요.",
              "와이파이 창이 안 떠도 정상이에요. RST를 누르고 Flash Patternflow를 다시 눌러요. 포트를 골라 Connect to Wi-Fi로 2.4 GHz에 연결해요. 건너뛰어도 돼요. 연결이 안 되면 패널이 켜진 뒤 핫스팟을 열어요.",
            ],
            extra: "build:handoff",
          },
          {
            kicker: "꽂기",
            title: "전원을 뺀 채로 DevKit을 꽂아요.",
            body: [
              "컴퓨터에 연결한 USB 케이블을 빼요. 보조배터리는 다음 단계에서 연결해요.",
              "USB-C 포트는 기판 아래쪽 USB 표시로, 안테나는 엔코더 쪽으로 향하게 해요. 소켓 두 줄에 수직으로 눌러 꽂고 44핀이 한 칸도 밀리지 않았는지 봐요.",
            ],
          },
          {
            kicker: "첫 점등",
            title: "보조배터리를 연결해요.",
            body: [
              "보조배터리를 수납칸에 넣고 J4 전원선을 꽂아요. 1~2초 안에 Origin이 켜져요. 처음엔 패턴이 하나예요. Basics 팩은 연주 03장에서 넣어요.",
              "와이파이를 건너뛰었거나 연결이 안 됐나요? 켠 지 15초 뒤 앞에서 왼쪽 위 축 K2를 1초간 눌러요. HOTSPOT과 네트워크 이름이 떠요. 접속 방법은 연주 01장 마지막 단계에 있어요.",
            ],
            extra: "build:linksPlay03",
          },
        ],
      },
    },
    {
      id: "check",
      copy: {
        num: "07",
        title: "점검과 마무리",
        lede: "축 네 개와 길게 누르기 화면을 하나씩 확인하고 전원을 한 번 껐다 켜 봐요. 이상이 없으면 뒤판을 닫고 마지막에 노브를 끼워요.",
        steps: [
          {
            kicker: "돌리고 누르기",
            title: "축을 하나씩 돌리고 눌러 봐요.",
            body: [
              "축 네 개를 하나씩 좌우로 돌려요. 돌릴 때마다 패턴이 바뀌어야 해요. 이어서 한 번씩 짧게 눌러요. Origin에선 누른 축의 값만 초기화돼요.",
              "앞에서 왼쪽부터 윗줄은 K2와 K1, 아랫줄은 K4와 K3예요.",
            ],
            extra: "build:checkKnobs",
          },
          {
            kicker: "꾹 누르기",
            title: "축마다 1초씩 꾹 눌러 봐요.",
            body: ["축마다 다른 화면이 열려요. K4는 패턴 목록이에요. 돌려서 둘러보고 다시 꾹 눌러 닫아요."],
            extra: "build:knobMap",
          },
          {
            kicker: "껐다 켜기",
            title: "RST 없이 다시 켜지는지 봐요.",
            body: [
              "보조배터리에서 J4 전원선을 뺐다가 다시 꽂아요. Origin이 저절로 켜져야 해요. RST를 눌러야 켜진다면 이슈 #16에 해결법이 있어요.",
            ],
            extra: "build:linksGpio0",
          },
          {
            kicker: "뒤판 닫기",
            title: "뒤판 오른쪽부터 걸어요.",
            body: [
              "케이블이 가장자리에 끼지 않게 정리해요. 큰 뒤판 오른쪽을 홈에 걸고 딸깍 소리가 날 때까지 스냅핏을 따라 눌러요.",
              "작은 뒷면 덮개를 기판 칸 위로 밀어 닫아요.",
            ],
            extra: "build:linksBack",
          },
          {
            kicker: "마지막",
            title: "덮개를 닫고 노브를 끼워요.",
            body: [
              "보조배터리 칸 덮개를 밀어 닫아요. 마지막으로 검은 노브 네 개를 축에 맞춰 끝까지 눌러 끼워요.",
              "드디어 패턴플로우 완성이에요.",
            ],
          },
        ],
      },
    },
  ],
  next: {
    title: "불이 켜졌네요. 이제 연주해 봐요.",
    lede: "전원이 켜진 뒤의 이야기는 다음 가이드에 이어져요. 노브 네 개 다루기, 새 패턴 설치하기, 웹 콘솔 쓰는 법을 알아봐요.",
    groups: [{ label: "다음 가이드", items: ["노브 — 돌리고 누르고 길게 누르기", "패턴 — 와이파이로 33개 더", "콘솔 — 모든 설정을 브라우저에서"], to: "play" }],
    until: "잘 안 되는 부분이 있다면 기판의 알려진 문제 목록을 먼저 확인해 보세요:",
    links: [
      { label: "알려진 문제 · BUILD_GUIDE §10", href: GUIDE_SECTION.issues },
      { label: "납땜 영상", href: SOLDER_VIDEO },
      { label: "조립 영상", href: ASSEMBLY_VIDEO },
      { label: "BUILD_GUIDE.md", href: BUILD_GUIDE_MD },
    ],
    report: { title: "stuck", where: "조립 가이드 어딘가 (단계 없음)" },
  },
  cards: {
    bom: {
      tips: {
        U1: "소켓에 꽂아 써요. 납땜하지 않아요.",
        "U1 (sockets)": "DevKit을 꽂을 22핀 소켓 두 줄.",
        "SW1-SW4": "축 길이 20 mm. 기본 노브와 맞아요.",
        J1: "패널 리본 케이블을 꽂는 자리.",
        J3: "패널로 +5 V 전원을 내보내는 단자.",
        J4: "기판의 유일한 전원 입력 단자.",
        C11: "긴 다리가 +예요. 극성에 주의해요.",
        "M4 screw": "10 mm쯤. 12개면 다 채우고 6개도 단단해요.",
        "USB cable (sacrificial)": "잘라서 J4 전원선으로 만들어 쓸 케이블.",
        "USB power bank": "5 V 출력. 케이스 수납칸에 들어가야 해요.",
      },
      names: {
        "U1 (sockets)": "핀 소켓",
        "SW1-SW4": "로터리 엔코더",
        J1: "박스 헤더",
        J3: "나사 단자",
        J4: "나사 단자",
        C11: "전해 커패시터",
        "LED matrix panel": "LED 매트릭스 패널",
        "M4 screw": "M4 나사",
        "USB cable (sacrificial)": "USB 케이블 (절단용)",
        "USB power bank": "USB 보조배터리",
      },
      more: {
        U1: "에스프레시프 정품이 기준 부품이지만 알리익스프레스 호환 모듈도 대개 잘 돌아가요.",
        "SW1-SW4": "푸시 스위치가 달린 5핀 EC11 중 기판과 케이스에 맞는 걸 골라요. 너무 싼 묶음은 불량이 잦아요. 15 mm 축엔 knobs_15mm.stl을 뽑아요.",
        "M4 screw": "추천 링크의 패널에 맞는 나사예요. 다른 패널을 쓴다면 패널 나사산에 맞는 규격으로 준비해요.",
        "USB power bank": "5 V에서 2 A 정도를 낼 수 있는지 봐요.",
      },
      labels: { name: "BOM 표기", spec: "규격", mpn: "부품 번호" },
      panel: {
        listing: { label: "추천 판매 페이지", href: PANEL_LISTING },
        note: "제휴 링크라 추가 비용 없이 패턴플로우에 보탬이 돼요.",
        other: { label: "패널 호환성", href: PANEL_DOC },
      },
      source: "BOM 전체",
      guide: { label: "부품 구매 팁 · BUILD_GUIDE §1", href: GUIDE_SECTION.bom },
      missing: "부품 목록 원본은 BOM 파일에 있어요:",
    },
    tools: {
      items: [
        { label: "베드 크기 256 mm 이상인 3D 프린터", where: "§4", href: GUIDE_SECTION.print },
        { label: "본체용 흰색 PLA, 노브용 검정 PLA 필라멘트", where: "§4", href: GUIDE_SECTION.print },
        { label: "인두기, 땜납, 플럭스, 핀셋", where: "§1", href: GUIDE_SECTION.tools },
        { label: "니퍼, 십자 드라이버, 단자용 작은 일자 드라이버", where: "§1", href: GUIDE_SECTION.tools },
        { label: "분할 출력물을 붙일 순간접착제(CA)와 마스킹 테이프", where: "§4", href: GUIDE_SECTION.print },
        { label: "접합선 메우기용 퍼티 또는 베이킹소다와 순간접착제 (선택)", where: "§4", href: GUIDE_SECTION.print },
        { label: "엔코더 너트용 펜치나 렌치", where: "§6", href: GUIDE_SECTION.case },
      ],
      kept: "체크한 내역은 이 브라우저에 남아요.",
    },
    figures: [
      { value: "~2주", label: "부품 배송" },
      { value: "~10시간", label: "출력" },
      { value: "~1시간", label: "납땜과 조립" },
    ],
    caseFiles: {
      head: ["프린터 베드", "출력할 파일", ""],
      rows: [
        { bed: "256 mm · P1S, X1C, A1", file: "bed_256mm/encloser.stl", href: CASE_256, note: "위아래 두 조각으로 나와서 붙여요." },
        { bed: "330 mm 이상 · H2S", file: "bed_330mm/encloser.stl", href: CASE_330, note: "붙일 것 없는 일체형이에요. DevKit 쪽 구멍은 데이터용이지 전원용이 아니에요." },
        { bed: "다른 패널", file: "bed_256mm/for_other_panels/", href: CASE_OTHER, note: "256 mm 파일 대신 뽑아요. 나사 구멍 배치가 다른 패널에 맞출 수 있어요." },
      ],
      settingsLabel: "출력 설정",
      settings: ["노즐 0.4 mm", "레이어 0.2 mm", "일반 서포트 (트리 아님)", "브림 끔", "보조 팬 ~20%"],
      links: [
        { label: "MakerWorld", href: MAKERWORLD },
        { label: "patternflow_v3.3mf", href: THREE_MF },
        { label: "케이스 파일 전체", href: CASE_DIR },
      ],
    },
    order: {
      steps: ["소켓", "J1 · J3 · J4", "C11", "엔코더"],
      video: { label: "납땜 전 과정 영상", href: SOLDER_VIDEO },
      skip: "v3.0 기판으로 찍은 영상이라 11:00–15:18의 USB-C 납땜 구간은 건너뛰세요. v3.9 기판엔 USB-C 자리가 아예 없어요.",
    },
    terminals: {
      seen: "엔코더를 위쪽에 두고 케이스의 열린 뒤쪽에서 바라본 글씨 있는 면이에요.",
      red: "빨강",
      black: "검정",
      usb: "USB",
      j4: "전원 입력",
      j3: "패널 전원 출력",
    },
    checks: {
      checkKnobs: ["K1 돌리고 누르기", "K2 돌리고 누르기", "K3 돌리고 누르기", "K4 돌리고 누르기"],
    },
    handoff: {
      label: "펌웨어 굽기 — 연주 01",
      href: "/guide/play/ko#flash-2",
      line: "연주 가이드가 새 탭에서 열려요. ‘전원’ 단계 전에 이 탭으로 돌아오세요. DevKit을 꽂고 전원을 켜는 건 여기서 해요.",
    },
    knobMap: { screens: ["밝기", "네트워크: 와이파이와 IP, 또는 HOTSPOT", "노브 번호 안내", "패턴 고르기"] },
    links: {
      linksPcb: [
        { label: "PCBWay 공유 프로젝트", href: PCBWAY },
        { label: "거버 zip, v3.9", href: GERBER },
        { label: "KiCad 원본", href: KICAD },
      ],
      linksWiring: [{ label: "조립 영상 06:57, 배선", href: `${ASSEMBLY_VIDEO}?t=417` }],
      linksPlay03: [{ label: "패턴 더 넣기: 연주 03", href: "/guide/play/ko#patterns" }],
      linksGpio0: [
        { label: "이슈 #16 · 켤 때마다 RST가 필요하다면", href: ISSUE_16 },
        { label: "알려진 문제 · BUILD_GUIDE §10", href: GUIDE_SECTION.issues },
      ],
      linksBack: [{ label: "조립 영상 09:11, 뒤판 닫기", href: `${ASSEMBLY_VIDEO}?t=551` }],
    },
  },
};

export const BUILD_COPY: Record<GuideLang, BuildCopy> = { en, ko };
