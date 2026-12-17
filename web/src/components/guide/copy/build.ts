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
      "Build a Patternflow from bare parts: BOM, PCB order, 3D-printed case, soldering, wiring and first power-on on the v3.9 hardware.",
  },
  name: "Build",
  opening: {
    kicker: "The guide · Build",
    title: "Build one from scratch.",
    lede: "Order the board and parts, print the case, then spend about an hour soldering and putting it together.",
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
        lede: "Order the parts first. Shipping takes the longest.",
        steps: [
          {
            kicker: "On the board",
            title: "Order the seven board parts.",
            body: [
              "Tap any row for its part number, then order from Mouser, DigiKey or another supplier. Every joint is through-hole.",
            ],
            extra: "build:bomBoard",
          },
          {
            kicker: "Off the board",
            title: "Order the panel, screws, cable and power bank.",
            body: [
              "Buy the LED panel from the linked listing so its screw holes match the case. It ships with the ribbon and power cable.",
            ],
            warn: "Using another panel? Check its driver IC first. “HUB75E” in the title is not enough, and S-PWM video wall panels stay dark on any firmware.",
            extra: "build:bomOff",
          },
          {
            kicker: "On the bench",
            title: "Gather your tools.",
            body: [
              "No 3D printer? You can order the printed case from a print service or use a laser-cut remix from the Build tab.",
            ],
            extra: "build:tools",
          },
          {
            kicker: "Budget and time",
            title: "Budget US$100–200.",
            body: [
              "$100 is the minimum if nothing goes wrong. Shipping, minimum order quantities and a reprint or two usually push it higher.",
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
        lede: "Order the v3.9 PCB and print the case while parts are on the way.",
        steps: [
          {
            kicker: "The board",
            title: "Order the v3.9 board.",
            body: [
              "The PCBWay shared project skips the Gerber upload and supports Patternflow. For another fab, upload the v3.9 Gerber zip below (JLCPCB is usually cheapest).",
            ],
            warn: "Order v3.x only. The v2.1 board is a different size and won't fit this case, and gerber/experiment/ is unverified.",
            extra: "build:linksPcb",
          },
          {
            kicker: "The case",
            title: "Print the case for your bed size.",
            body: [
              "Print the body in white PLA (~10 hours total). On a Bambu printer, MakerWorld has ready-to-print profiles; the same four-plate 3MF is linked below.",
            ],
            extra: "build:caseFiles",
          },
          {
            kicker: "Knobs",
            title: "Print the four knobs in black.",
            body: [
              "Print all four knobs on one plate in black PLA. Use knobs_20mm.stl for the BOM's 20 mm shafts, or knobs_15mm.stl for 15 mm shafts.",
            ],
          },
          {
            kicker: "256 mm only",
            title: "Glue the 256 mm halves right away.",
            body: [
              "Skip this step if you printed the one-piece 330 mm body.",
              "The 256 mm print splits the frame and back panel into top and bottom halves. Glue each pair with CA glue as soon as they come off the bed, hold them with masking tape, and let them cure while you solder.",
              "A hairline seam gap under backlight is normal. Fill it with putty or baking soda and CA glue.",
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
        lede: "Four steps, all through-hole. Solder the encoders last.",
        steps: [
          {
            kicker: "Sockets",
            title: "Solder the U1 sockets first.",
            body: [
              "Insert both 1×22 sockets into the U1 rows from the printed side (the side with lettering). Keep both rows straight and flush, then solder all 44 pins on the plain side.",
              "The DevKit plugs in later. Never solder it.",
            ],
            extra: "build:order",
          },
          {
            kicker: "J1 · J3 · J4",
            title: "Solder the header and screw terminals.",
            body: [
              "Keep the printed side up with the encoder holes at the top. Place J1 (2×8 box header) beside the right socket row with its notch facing the hole! mark.",
              "Place J4 at the bottom left with its wire openings facing down, and J3 at the bottom right with its openings facing up. J4 is the board's only power input.",
              "Seat all three flush and solder from the plain side: 16 pins for J1, 2 pins each for J3 and J4.",
            ],
            extra: "build:order",
          },
          {
            kicker: "C11",
            title: "Solder C11 above J4.",
            body: [
              "Insert the 1000 µF electrolytic capacitor on the printed side above J4. Put the long lead in the + hole nearer the sockets, with the − stripe facing the edge.",
              "Solder on the plain side, then trim the leads.",
            ],
            warn: "Verify the long lead is in + before soldering. Reversing C11 will ruin it.",
            extra: "build:order",
          },
          {
            kicker: "SW1–SW4",
            title: "Solder the encoders last, from the plain side.",
            body: [
              "Flip the board over and insert all four encoders from the plain side.",
              "Solder the pins on the printed side, where the board reads ENCODER FACING OTHER SIDE four times.",
            ],
            warn: "Check the side twice before soldering each encoder. On the wrong side the shaft cannot reach the case front, and removing a soldered encoder is difficult.",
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
        lede: "Seat the LED panel first, route the power lead, then mount the board.",
        steps: [
          {
            kicker: "The panel",
            title: "Insert the panel from the front, IN at the top.",
            body: [
              "Find HUB-75E IN on the panel and orient it toward the knob end so the ribbon reaches J1.",
              "With the LEDs facing out, slide the panel in from the front until it rests against all 12 internal tabs.",
            ],
            warn: "Clearance is very tight. Press evenly and slowly so you don't crack the frame.",
          },
          {
            kicker: "M4 screws",
            title: "Fasten the panel from behind.",
            body: [
              "Turn the case over and drive M4 screws through the tabs into the panel's threaded holes. Use all 12, or spread 6 across the corners and middle.",
              "If you bought a different panel, match its screw size and check the adjustable mount in for_other_panels.",
            ],
          },
          {
            kicker: "Power lead",
            title: "The lead goes in before the board.",
            body: [
              "Cut the USB cable, keep the power-bank plug, and strip only the red (+5 V) and black (GND) wires.",
              "Feed the cut end from the power-bank bay up through the small cable hole below J4. Not the wide opening beside it, if your case has one.",
              "With the board still outside the case (lettering facing you, encoders up), clamp black to J4's left (GND) and red to its right (+5v), then tug both wires to confirm they hold.",
            ],
            warn: "Only J4 powers the board. Never power it through the DevKit's USB ports.",
            extra: "build:j4",
          },
          {
            kicker: "The board",
            title: "Set the board into the case.",
            body: [
              "From behind, with the printed side facing you, guide the four encoder shafts through the front holes while feeding the J4 lead in with the board. The sockets and terminals face the open back.",
            ],
          },
          {
            kicker: "Nuts",
            title: "Tighten the encoder nuts.",
            body: [
              "On the front, thread the included nut onto each encoder shaft and tighten with pliers or a wrench to lock the board in place.",
              "Leave the knobs off until the final check.",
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
        lede: "Connect the ribbon cable first, then the panel power lead.",
        steps: [
          {
            kicker: "Ribbon",
            title: "Connect J1 to the panel's IN header.",
            body: [
              "Plug the HUB75 ribbon into J1 on the board and the top IN connector on the panel, aligning each plug key with the header notch.",
              "Leave the bottom OUT connector empty.",
            ],
          },
          {
            kicker: "J3",
            title: "Wire the panel power lead to J3.",
            body: [
              "Plug the power cable into the 4-pin header just below the center of the panel, then clamp red to +5v and black to GND on J3.",
              "Follow the +5v labels on the board rather than left and right: from behind, J3 has +5v on the left while J4 has it on the right.",
            ],
            warn: "Reversing J3 can destroy the panel. Check polarity twice before connecting power.",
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
        lede: "Flash the DevKit on its own before seating it in the sockets.",
        steps: [
          {
            kicker: "Flash",
            title: "Flash the DevKit in Play 01.",
            body: [
              "Keep the DevKit off the board and connect its left USB-C port (marked USB, antenna up) to your computer with a data cable.",
              "Open Play 01 in desktop Chrome or Edge: hold BOOT, tap RST, release BOOT, then click Flash Patternflow.",
              "For Wi-Fi, pick whichever is easier: set it up over USB now (press RST, click Flash Patternflow again, then Connect to Wi-Fi on 2.4 GHz), or skip it and connect from your phone via the panel's K2 hotspot after powering on.",
            ],
            extra: "build:handoff",
          },
          {
            kicker: "Seat it",
            title: "Seat the DevKit with power off.",
            body: [
              "Unplug the USB cable and leave the power bank disconnected.",
              "Point the USB-C ports toward the USB mark at the bottom edge and the antenna toward the encoders, then press straight into both sockets so all 44 pins line up with neither row shifted.",
            ],
          },
          {
            kicker: "First light",
            title: "Connect the power bank.",
            body: [
              "Slide the power bank into its bay and plug in the J4 lead. Origin lights up within 1–2 seconds; shipping with one pattern is normal, and you add the Basics pack in Play 03.",
              "Setting up Wi-Fi via hotspot? Wait 15 seconds, then hold K2 (top-left shaft from the front) for one second to view HOTSPOT and the network name. Play 01's last step covers joining it.",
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
        lede: "Test all four knobs and a power cycle, then close the case and press on the knobs.",
        steps: [
          {
            kicker: "Turn and click",
            title: "Test turning and clicking each shaft.",
            body: [
              "Turn each shaft both ways and confirm the pattern responds, then press each once to reset that knob's value on Origin.",
              "From the front, left to right: K2 and K1 on top, K4 and K3 below.",
            ],
            extra: "build:checkKnobs",
          },
          {
            kicker: "Hold",
            title: "Hold each shaft for one second.",
            body: [
              "Each shaft opens its own overlay. K4 opens the pattern list: turn to browse and hold again to close.",
            ],
            extra: "build:knobMap",
          },
          {
            kicker: "Power cycle",
            title: "Confirm it restarts without RST.",
            body: [
              "Unplug the J4 lead from the power bank and plug it back in. Origin should boot on its own without pressing RST. If it needs RST, see issue #16 for the fix.",
            ],
            extra: "build:linksGpio0",
          },
          {
            kicker: "Close the back",
            title: "Snap the back panel shut.",
            body: [
              "Tuck the cables clear of the edges, hook the right side of the back panel in first, then press along the snap-fit until it clicks.",
              "Slide the small back cover shut over the board bay.",
            ],
            extra: "build:linksBack",
          },
          {
            kicker: "Last",
            title: "Close the battery cover and press on the knobs.",
            body: [
              "Slide the power-bank cover shut, then press the four black knobs firmly onto the encoder shafts.",
              "If a knob feels loose on the shaft, wrap a small strip of tape around the shaft before pressing it on.",
            ],
          },
        ],
      },
    },
  ],
  next: {
    title: "Ready to play.",
    lede: "Move on to the Play guide to learn the four knobs and install the Basics pattern pack.",
    groups: [{ label: "Next guide", items: ["Knobs: controls and screens", "Patterns: 33 more over Wi-Fi", "Console: settings in a browser"], to: "play" }],
    until: "Something not working? Check the known issues:",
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
        "SW1-SW4": "20 mm shaft, matches the default knobs.",
        J1: "For the panel's ribbon.",
        J3: "+5 V out to the panel.",
        J4: "The only power input.",
        C11: "Long lead is +, stripe marks −.",
        "M4 screw": "About 10 mm. 12 is exact, 6 hold it.",
        "USB cable (sacrificial)": "Cut to make the J4 power lead.",
        "USB power bank": "5 V. Must fit the case compartment.",
      },
      more: {
        U1: "Espressif's own is the reference part. AliExpress modules usually work too.",
        "SW1-SW4": "Pick a 5-pin EC11 with a push switch that fits the PCB and case. Cheap packs fail more often. 15 mm shafts take knobs_15mm.stl.",
        "M4 screw": "Sized for the linked panel. Another panel takes whatever screws its own holes do.",
        "USB power bank": "Look for a power bank that can supply at least 2 A at 5 V.",
      },
      labels: { name: "In the BOM", spec: "Spec", mpn: "Order by" },
      panel: {
        listing: { label: "Recommended listing", href: PANEL_LISTING },
        note: "An affiliate link that supports Patternflow at no extra cost.",
        other: { label: "Panel compatibility", href: PANEL_DOC },
      },
      source: "The full BOM",
      guide: { label: "Sourcing notes · BUILD_GUIDE §1", href: GUIDE_SECTION.bom },
      missing: "The parts list is the BOM file:",
    },
    tools: {
      items: [
        { label: "3D printer with a 256 mm bed or larger", where: "§4", href: GUIDE_SECTION.print },
        { label: "White PLA for the body, black PLA for the knobs", where: "§4", href: GUIDE_SECTION.print },
        { label: "Soldering iron, solder, flux, tweezers", where: "§1", href: GUIDE_SECTION.tools },
        { label: "Wire cutters, Phillips screwdriver, small flathead for the terminals", where: "§1", href: GUIDE_SECTION.tools },
        { label: "CA glue and masking tape for bonding printed halves", where: "§4", href: GUIDE_SECTION.print },
        { label: "Putty or baking soda with CA for the seams (optional)", where: "§4", href: GUIDE_SECTION.print },
        { label: "Pliers or wrench for the encoder nuts", where: "§6", href: GUIDE_SECTION.case },
      ],
      kept: "Your ticks stay in this browser.",
    },
    figures: [
      { value: "~2 weeks", label: "parts shipping" },
      { value: "~10 h", label: "3D printing" },
      { value: "~1 h", label: "soldering and assembly" },
    ],
    caseFiles: {
      head: ["Your bed", "Print", ""],
      rows: [
        { bed: "256 mm · P1S, X1C, A1", file: "bed_256mm/encloser.stl", href: CASE_256, note: "Printed in halves you glue." },
        { bed: "330 mm+ · H2S", file: "bed_330mm/encloser.stl", href: CASE_330, note: "One piece, no gluing. DevKit opening is for data, never power." },
        { bed: "Another panel", file: "bed_256mm/for_other_panels/", href: CASE_OTHER, note: "Replaces the 256 mm file; adjustable mount for other hole layouts." },
      ],
      settingsLabel: "Print settings",
      settings: ["0.4 mm nozzle", "0.2 mm layers", "standard supports, not tree", "brim off", "aux fan ~20%"],
      links: [
        { label: "MakerWorld", href: MAKERWORLD },
        { label: "patternflow_v3.3mf", href: THREE_MF },
        { label: "All case files", href: CASE_DIR },
      ],
    },
    order: {
      steps: ["Sockets", "J1 · J3 · J4", "C11", "Encoders"],
      video: { label: "Full soldering video", href: SOLDER_VIDEO },
      skip: "Filmed on v3.0: skip 11:00–15:18 (USB-C). v3.9 has no USB-C footprint.",
    },
    terminals: {
      seen: "Printed side, encoders up, as viewed through the open back.",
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
      line: "Opens in a new tab. Stop before the Power step and return here to seat the DevKit and switch on.",
    },
    knobMap: { screens: ["Brightness", "Network: Wi-Fi and IP, or HOTSPOT", "Each knob's number", "Pattern select"] },
    links: {
      linksPcb: [
        { label: "PCBWay shared project", href: PCBWAY },
        { label: "Gerber zip, v3.9", href: GERBER },
        { label: "KiCad source", href: KICAD },
      ],
      linksWiring: [{ label: "Wiring at 06:57 in the assembly video", href: `${ASSEMBLY_VIDEO}?t=417` }],
      linksPlay03: [
        { label: "More patterns: Play 03", href: "/guide/play#patterns" },
        { label: "K2 hotspot setup: Play 01", href: "/guide/play#flash-8" },
      ],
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
      "부품 준비부터 기판 주문, 케이스 출력, 납땜, 배선, 첫 점등까지. v3.9 하드웨어로 패턴플로우를 직접 조립하는 가이드예요.",
  },
  name: "조립",
  opening: {
    kicker: "가이드 · 조립",
    title: "처음부터 직접 만들어요.",
    lede: "기판과 부품을 주문하고 케이스를 출력하세요. 준비가 끝나면 납땜과 조립은 1시간쯤 걸려요.",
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
        lede: "배송이 제일 오래 걸리니 부품부터 주문하세요.",
        steps: [
          {
            kicker: "기판 위",
            title: "기판 부품 7가지를 주문해요.",
            body: [
              "항목을 누르면 부품 번호가 나와요. Mouser나 DigiKey 등에서 주문하면 되고, 납땜은 전부 스루홀이에요.",
            ],
            extra: "build:bomBoard",
          },
          {
            kicker: "기판 밖",
            title: "패널, 나사, 케이블, 보조배터리를 준비해요.",
            body: [
              "LED 패널은 아래 링크 제품으로 주문하세요. 케이스 나사 구멍이 이 패널에 맞춰져 있고, 리본 케이블과 전원선도 같이 와요.",
            ],
            warn: "다른 패널을 고를 땐 상품명의 ‘HUB75E’가 아니라 드라이버 IC를 먼저 확인하세요. S-PWM 비디오 월 패널은 어떤 펌웨어로도 켜지지 않아요.",
            extra: "build:bomOff",
          },
          {
            kicker: "작업대 위",
            title: "공구를 준비해요.",
            body: [
              "3D 프린터가 없다면 출력을 맡기거나 빌드 탭의 레이저컷 케이스를 쓸 수 있어요.",
            ],
            extra: "build:tools",
          },
          {
            kicker: "예산과 시간",
            title: "예산은 $100–200 정도예요.",
            body: [
              "$100는 문제없이 끝났을 때의 최소 비용이에요. 배송비와 최소 주문 수량, 재출력 비용까지 합치면 보통 더 들어요.",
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
        lede: "부품 배송을 기다리는 동안 v3.9 기판을 주문하고 케이스를 출력하세요.",
        steps: [
          {
            kicker: "기판",
            title: "v3.9 기판을 주문해요.",
            body: [
              "PCBWay 공유 프로젝트로 주문하면 거버 파일을 따로 올리지 않아도 되고 패턴플로우 개발에도 보탬이 돼요. 다른 업체엔 아래 v3.9 거버 압축 파일을 올리면 되고, 대개 JLCPCB가 가장 저렴해요.",
            ],
            warn: "v3.x만 주문하세요. v2.1 기판은 크기가 달라 케이스에 안 맞고, gerber/experiment/ 파일은 검증 전이에요.",
            extra: "build:linksPcb",
          },
          {
            kicker: "케이스",
            title: "베드 크기에 맞춰 케이스를 출력해요.",
            body: [
              "본체는 흰색 PLA로 출력하며 약 10시간 걸려요. 뱀부 프린터는 MakerWorld 프로필을 바로 쓰면 되고, 같은 4플레이트 3MF 파일도 아래에 있어요.",
            ],
            extra: "build:caseFiles",
          },
          {
            kicker: "노브",
            title: "노브 네 개를 검은색으로 출력해요.",
            body: [
              "검정 PLA로 한 판에 네 개를 따로 출력하세요. BOM의 20 mm 축에는 knobs_20mm.stl을, 15 mm 축에는 knobs_15mm.stl을 쓰면 돼요.",
            ],
          },
          {
            kicker: "256 mm만",
            title: "256 mm 분할 조각을 바로 붙여요.",
            body: [
              "330 mm 일체형을 출력했다면 이 단계는 건너뛰세요.",
              "256 mm 파일은 프레임과 뒤판이 위아래 두 조각으로 나뉘어요. 출력이 끝나면 바로 순간접착제(CA)로 붙이고 마스킹 테이프로 고정해 둔 채 기판 납땜을 진행하세요.",
              "뒤에서 빛을 비추면 접합선에 실틈이 보일 수 있어요. 원래 그러니 퍼티나 베이킹소다와 순간접착제로 메우면 돼요.",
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
        lede: "전부 스루홀 부품이라 납땜이 어렵지 않아요. 네 단계로 진행하고 엔코더는 마지막에 달아요.",
        steps: [
          {
            kicker: "소켓",
            title: "소켓부터 글씨 있는 면에 꽂아 납땜해요.",
            body: [
              "글씨가 인쇄된 면에서 U1 두 줄 구멍에 1×22 소켓 두 개를 꽂으세요. 비뚤어지거나 들뜨지 않게 맞춘 뒤 글씨 없는 면에서 44핀을 납땜해요.",
              "DevKit은 나중에 꽂기만 해요. 절대 납땜하지 마세요.",
            ],
            extra: "build:order",
          },
          {
            kicker: "J1 · J3 · J4",
            title: "헤더와 나사 단자 두 개를 납땜해요.",
            body: [
              "글씨가 보이고 엔코더 구멍이 위로 오게 두세요. 오른쪽 소켓 옆에 2×8 박스 헤더 J1을 꽂고, 옆면 홈이 소켓 쪽 hole! 표시를 향하게 맞춰요.",
              "왼쪽 아래 J4는 전선 입구가 아래로, 오른쪽 아래 J3는 위로 향하게 꽂아요. J4가 기판의 유일한 전원 입력이에요.",
              "기판에 밀착시킨 뒤 글씨 없는 면에서 J1 16핀, J3와 J4 각 2핀을 납땜해요.",
            ],
            extra: "build:order",
          },
          {
            kicker: "C11",
            title: "J4 위에 커패시터 C11을 납땜해요.",
            body: [
              "글씨 있는 면의 J4 바로 위에 1000 µF 전해 커패시터를 꽂으세요. 긴 다리를 소켓 쪽 + 구멍에 넣고, 몸통의 띠(−)가 기판 가장자리를 향하게 맞춰요.",
              "글씨 없는 면에서 납땜한 뒤 남은 다리는 니퍼로 잘라요.",
            ],
            warn: "납땜 전에 긴 다리가 + 구멍에 들어갔는지 확인하세요. 반대로 꽂으면 C11이 망가져요.",
            extra: "build:order",
          },
          {
            kicker: "SW1–SW4",
            title: "엔코더를 마지막에 반대 면에서 납땜해요.",
            body: [
              "기판을 뒤집어 글씨 없는 면에서 엔코더 네 개를 꽂으세요.",
              "다리가 올라온 글씨 있는 면(ENCODER FACING OTHER SIDE라고 네 번 적힌 쪽)에서 납땜해요.",
            ],
            warn: "하나씩 납땜하기 전에 몸통이 글씨 없는 면에 있는지 두 번 확인하세요. 거꾸로 달면 축이 케이스 앞으로 못 나오고 떼어내기도 매우 힘들어요.",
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
        lede: "패널을 먼저 고정하고 전원선을 빼 둔 뒤 기판을 넣어요.",
        steps: [
          {
            kicker: "패널",
            title: "패널을 앞에서 넣고 IN을 위로 맞춰요.",
            body: [
              "패널의 HUB-75E IN 커넥터가 위쪽(노브 쪽)으로 가게 방향을 잡아야 리본 케이블이 J1에 닿아요.",
              "LED가 바깥을 향하게 두고 프레임 앞쪽에서 천천히 밀어 안쪽 고정 탭 12개에 닿을 때까지 넣으세요.",
            ],
            warn: "틈이 거의 없어 아주 빡빡해요. 억지로 누르면 프레임이 갈라질 수 있으니 조금씩 고르게 밀어 넣으세요.",
          },
          {
            kicker: "M4 나사",
            title: "뒤에서 M4 나사로 고정해요.",
            body: [
              "케이스를 뒤집어 고정 탭 구멍을 통해 패널 나사산에 M4 나사를 조이세요. 12개를 다 채우면 가장 좋고, 모서리와 가운데에 6개만 고르게 조여도 단단해요.",
              "다른 패널을 썼다면 해당 나사 규격에 맞추고 for_other_panels 폴더의 조절식 마운트를 확인하세요.",
            ],
          },
          {
            kicker: "전원선",
            title: "기판보다 전원선을 먼저 연결해요.",
            body: [
              "보조배터리 쪽 플러그를 남기고 USB 케이블을 자른 뒤, 빨간 선(+5 V)과 검은 선(GND) 두 가닥만 피복을 벗기세요.",
              "자른 끝을 보조배터리 칸에서 J4 아래의 작은 케이블 구멍으로 먼저 밀어 올리세요. 옆에 넓은 구멍이 있는 케이스도 있는데, 거기가 아니에요.",
              "기판을 케이스에 넣기 전에 글씨가 보이고 엔코더가 위로 오게 둔 상태에서 J4 왼쪽(GND)에 검은 선, 오른쪽(+5v)에 빨간 선을 물리고 살짝 당겨 빠지지 않는지 확인하세요.",
            ],
            warn: "전원은 J4로만 넣어요. DevKit의 USB 포트로는 절대 전원을 넣지 마세요.",
            extra: "build:j4",
          },
          {
            kicker: "기판",
            title: "뒤쪽에서 기판을 끼워 넣어요.",
            body: [
              "글씨 있는 면이 내 쪽을 향하게 잡고 엔코더 축 네 개를 앞면 구멍에 맞춰 넣으세요. J4 전원선도 같이 안으로 정리하고, 소켓과 단자가 열린 뒤쪽을 향하게 둬요.",
            ],
          },
          {
            kicker: "너트",
            title: "앞에서 너트를 조여 고정해요.",
            body: [
              "앞쪽으로 나온 축 네 개에 동봉된 너트를 끼우고 펜치나 렌치로 단단히 조여 기판을 고정하세요.",
              "노브는 모든 점검이 끝난 뒤 마지막에 끼워요.",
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
        lede: "리본 케이블을 먼저 꽂고 패널 전원선을 연결해요.",
        steps: [
          {
            kicker: "리본 케이블",
            title: "J1과 패널의 IN을 리본 케이블로 연결해요.",
            body: [
              "패널에 동봉된 HUB75 리본 케이블을 기판의 J1과 패널 위쪽 IN 커넥터에 꽂으세요. 플러그 돌기를 헤더 홈에 맞춰 끝까지 눌러야 해요.",
              "아래쪽 OUT 커넥터는 비워 둬요.",
            ],
          },
          {
            kicker: "J3",
            title: "패널 전원선을 J3에 물려요.",
            body: [
              "패널 뒷면 중앙 아래 4핀 단자에 전원선을 꽂고, 반대쪽 빨간 선은 J3의 +5v, 검은 선은 GND에 물리세요.",
              "뒤에서 볼 때 J3는 왼쪽이 +5v, J4는 오른쪽이 +5v로 반대예요. 좌우로 외우지 말고 기판의 +5v 표시를 보고 맞추세요.",
            ],
            warn: "J3 극성을 거꾸로 물리면 패널이 망가질 수 있어요. 전원을 넣기 전에 꼭 두 번 확인하세요.",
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
        lede: "DevKit을 소켓에 꽂기 전에 먼저 펌웨어를 구워요.",
        steps: [
          {
            kicker: "굽기",
            title: "연주 가이드 01장에서 펌웨어를 구워요.",
            body: [
              "DevKit을 기판에 꽂지 않은 채 안테나가 위로 가게 잡고, 왼쪽 USB 포트를 USB-C 데이터 케이블로 컴퓨터에 연결하세요.",
              "데스크톱 크롬이나 엣지에서 연주 가이드 01장을 열고, BOOT를 누른 채 RST를 눌렀다 뗀 뒤 BOOT에서 손을 떼고 Flash Patternflow를 누르세요.",
              "와이파이는 편한 쪽으로 하세요. USB로 바로 넣으려면 RST를 누른 뒤 Flash Patternflow를 다시 눌러 2.4 GHz 와이파이를 연결하면 되고, 건너뛰고 전원을 켠 뒤 K2 핫스팟으로 폰에서 연결해도 돼요.",
            ],
            extra: "build:handoff",
          },
          {
            kicker: "꽂기",
            title: "전원을 뺀 상태로 DevKit을 꽂아요.",
            body: [
              "컴퓨터 USB 케이블을 빼고 보조배터리도 아직 연결하지 마세요.",
              "USB-C 포트가 기판 아래쪽 USB 표시를, 안테나가 엔코더 쪽을 향하게 맞춰 소켓 두 줄에 수직으로 눌러 꽂으세요. 44핀이 한 칸도 밀리지 않았는지 확인해요.",
            ],
          },
          {
            kicker: "첫 점등",
            title: "보조배터리를 연결해요.",
            body: [
              "보조배터리를 수납칸에 넣고 J4 전원선을 꽂으면 1~2초 안에 Origin 패턴이 켜져요. 처음에 패턴이 하나만 들어 있는 게 정상이고, Basics 팩은 연주 03장에서 추가해요.",
              "K2 핫스팟으로 와이파이를 설정하려면 전원을 켠 지 15초쯤 뒤 앞면 왼쪽 위 축(K2)을 1초간 길게 누르세요. 화면에 HOTSPOT과 네트워크 이름이 뜨고, 접속 방법은 연주 01장 마지막 단계에 나와 있어요.",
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
        lede: "노브 네 개와 전원 재부팅을 확인한 뒤 뒤판을 닫고 노브를 끼워요.",
        steps: [
          {
            kicker: "돌리고 누르기",
            title: "축 네 개를 돌리고 눌러 봐요.",
            body: [
              "축을 하나씩 좌우로 돌려 패턴이 바뀌는지 확인하고, 한 번씩 짧게 눌러 보세요. Origin에서는 누른 축의 값만 초기화돼요.",
              "앞에서 볼 때 윗줄은 왼쪽부터 K2, K1이고 아랫줄은 K4, K3예요.",
            ],
            extra: "build:checkKnobs",
          },
          {
            kicker: "꾹 누르기",
            title: "축마다 1초간 길게 눌러 봐요.",
            body: ["축마다 다른 설정 화면이 열려요. K4는 패턴 목록이며, 돌려 고른 뒤 다시 길게 누르면 닫혀요."],
            extra: "build:knobMap",
          },
          {
            kicker: "껐다 켜기",
            title: "전원을 뺐다 꽂아 자동 부팅을 확인해요.",
            body: [
              "보조배터리에서 J4 전원선을 뺐다가 다시 꽂으세요. RST를 누르지 않아도 Origin이 바로 다시 켜져야 해요. RST를 눌러야 켜진다면 이슈 #16의 해결법을 확인하세요.",
            ],
            extra: "build:linksGpio0",
          },
          {
            kicker: "뒤판 닫기",
            title: "뒤판을 오른쪽부터 걸어 닫아요.",
            body: [
              "케이블이 가장자리에 끼지 않게 정리한 뒤, 큰 뒤판 오른쪽을 먼저 홈에 걸고 딸깍 소리가 날 때까지 스냅핏을 따라 눌러 닫으세요.",
              "이어서 작은 뒷면 덮개를 기판 칸 위로 밀어 닫아요.",
            ],
            extra: "build:linksBack",
          },
          {
            kicker: "마지막",
            title: "덮개를 닫고 노브를 끼워요.",
            body: [
              "보조배터리 칸 덮개를 밀어 닫고, 마지막으로 검은 노브 네 개를 엔코더 축에 맞춰 끝까지 눌러 끼우세요.",
              "노브가 헐렁하면 축에 작은 테이프를 한 겹 감고 끼우면 딱 맞아요.",
            ],
          },
        ],
      },
    },
  ],
  next: {
    title: "조립 끝. 이제 연주해요.",
    lede: "연주 가이드에서 노브 사용법과 패턴 추가 방법을 이어서 볼 수 있어요.",
    groups: [{ label: "다음 가이드", items: ["노브: 조작과 설정 화면", "패턴: 와이파이로 33개 추가", "콘솔: 브라우저에서 설정"], to: "play" }],
    until: "문제가 생기면 알려진 문제 목록부터 확인하세요:",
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
        C11: "긴 다리가 +, 띠가 −예요.",
        "M4 screw": "10 mm쯤. 12개면 다 채우고 6개도 단단해요.",
        "USB cable (sacrificial)": "잘라서 J4 전원선으로 쓸 케이블.",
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
        "USB power bank": "5 V에서 2 A 이상 출력되는 제품을 고르세요.",
      },
      labels: { name: "BOM 표기", spec: "규격", mpn: "부품 번호" },
      panel: {
        listing: { label: "추천 판매 페이지", href: PANEL_LISTING },
        note: "제휴 링크예요. 추가 비용 없이 패턴플로우 개발에 보탬이 돼요.",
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
        { bed: "330 mm 이상 · H2S", file: "bed_330mm/encloser.stl", href: CASE_330, note: "일체형이라 붙일 필요 없어요. DevKit 쪽 구멍은 데이터용이며 전원용이 아니에요." },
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
      skip: "v3.0 기판으로 찍은 영상이라 11:00–15:18의 USB-C 납땜 구간은 건너뛰세요. v3.9에는 USB-C 자리가 없어요.",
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
      label: "연주 01에서 펌웨어 굽기",
      href: "/guide/play/ko#flash-2",
      line: "새 탭에서 열려요. ‘전원’ 단계 직전까지만 진행하고 여기로 돌아와 DevKit을 꽂고 전원을 켜세요.",
    },
    knobMap: { screens: ["밝기", "네트워크: 와이파이와 IP, 또는 HOTSPOT", "노브 번호 안내", "패턴 고르기"] },
    links: {
      linksPcb: [
        { label: "PCBWay 공유 프로젝트", href: PCBWAY },
        { label: "거버 zip, v3.9", href: GERBER },
        { label: "KiCad 원본", href: KICAD },
      ],
      linksWiring: [{ label: "조립 영상 06:57, 배선", href: `${ASSEMBLY_VIDEO}?t=417` }],
      linksPlay03: [
        { label: "패턴 더 넣기: 연주 03", href: "/guide/play/ko#patterns" },
        { label: "K2 핫스팟 연결: 연주 01", href: "/guide/play/ko#flash-8" },
      ],
      linksGpio0: [
        { label: "이슈 #16 · 켤 때마다 RST가 필요하다면", href: ISSUE_16 },
        { label: "알려진 문제 · BUILD_GUIDE §10", href: GUIDE_SECTION.issues },
      ],
      linksBack: [{ label: "조립 영상 09:11, 뒤판 닫기", href: `${ASSEMBLY_VIDEO}?t=551` }],
    },
  },
};

export const BUILD_COPY: Record<GuideLang, BuildCopy> = { en, ko };
