// A Patternflow in the browser: four encoders with push, the panel, and the
// device's own screens on top of whatever pattern is running.
//
// The guide's 3D device drives this and paints its `frame` onto the LED mesh.
// It is a simulation of the FIRMWARE's behaviour, not of a pattern: the
// patterns themselves run on the lab's real runtime (PatternRuntime), and the
// screens are drawn by panelScreens.ts, ported from patternflow.ino. What this
// file owns is the part in between — which knob opens which screen, how long a
// long-press is, what a turn does while a screen is open — and every rule in
// it is one the firmware has; FIRMWARE carries the numbers and their sources.
//
// Knobs are addressed by their LOGICAL index, 0..3 = K1..K4, the numbers the
// device prints on its KNOB MAP screen. Where each one sits on the front is
// the 3D stage's business.

import { PatternRuntime, type ColorRamp, type PatternInput } from "@/lib/pattern/harness";
import { parseRampAnnotation } from "@/lib/pattern/ramp";
import { hexToRgb } from "@/lib/pattern/color";
import { knobSetupFromCode } from "@/lib/community/knobs";
import { LOGICAL_KNOB_DEFAULTS, knobUnitsPerTurn, normalizeKnob } from "@/lib/pattern/controls";
import { livePresets } from "@/lib/presets";
import { BASICS_PACK } from "@/lib/pattern/packs";
import { BUS_MAX, BUS_UNITS_PER_CLICK, DETENTS_PER_TURN, EDGES_PER_DETENT, KNOB_COUNT } from "@/lib/shared/constants";
import { BASICS_NAMES } from "./basicsNames";
import {
  brightnessPercent,
  drawOverlay,
  FIRMWARE,
  PANEL_H,
  PANEL_W,
  stepBrightness,
  stepSelect,
  wrapIndex,
  type PanelOrientation,
  type PanelOverlay,
} from "./panelScreens";

export type SimMode = "off" | "run" | "brightness" | "network" | "knobmap" | "select" | "sleep";
export type SimPack = "origin" | "basics";
/** The firmware the board runs: the default, or the Audio edition (the OSC and AUD rows on hold K2). */
export type SimEdition = "core" | "audio";
/**
 * What may drive the four lanes: the extension's editor on the Audio guide
 * (components/guide/EditorWindow), or the audio WebSocket (docs/audio-ws-spec.md).
 */
export type SimLaneSource = "editor" | "ws";

export type SimPattern = {
  slug: string;
  /** What the SELECT screen prints — the module's NAME. */
  name: string;
  code: string;
};

type Knob = {
  down: boolean;
  downAt: number;
  longFired: boolean;
  /** Set on release of a short press; consumed by the next frame. */
  clicked: boolean;
  /** A pointer may still turn the knob instead of pressing it. */
  edge: boolean | "pending";
};

type FrameInput = { detents: number[]; edges: boolean[]; clicks: boolean[]; longs: boolean[] };

/** The address the simulated board shows on its NETWORK screen; the guide's phone types the same one. */
export const SIM_IP = "192.168.0.42";

/**
 * The simulated board's own network, when it has none it knows: the shared
 * name plus the last two bytes of its MAC (src/core_hotspot.h name()).
 */
export const SIM_HOTSPOT = "patternflow-a1b2";

// The ramp a setValue() pattern gets without an @ramp line, same as the
// community sandbox, so a pattern looks here the way it does on its card.
const DEFAULT_RAMP: ColorRamp = {
  stops: [
    { position: 0.0, color: [8, 24, 64] },
    { position: 0.55, color: [255, 77, 0] },
    { position: 1.0, color: [255, 232, 154] },
  ],
  mode: "linear",
  wrap: false,
};

// Origin's knobs, as its header comment names them (lib/presets/pattern-origin.ts).
const ORIGIN_LABELS = ["hue", "speed", "tiling", "freq"];

const ORIGIN: SimPattern = (() => {
  const origin = livePresets.find((p) => p.id === "origin");
  return { slug: "origin", name: "Origin", code: origin?.code ?? "" };
})();

/** Origin first, as on a board: the firmware compiles it in, the pack adds the rest. */
function basicsPatterns(): SimPattern[] {
  const list: SimPattern[] = [ORIGIN];
  for (const slug of BASICS_PACK.order) {
    const num = BASICS_PACK.presets[slug];
    const preset = num === undefined ? undefined : livePresets.find((p) => p.num === num);
    if (!preset) continue; // built outside the repo: no JS twin to run
    list.push({ slug, name: BASICS_NAMES[slug] ?? slug, code: preset.code });
  }
  return list;
}

/** The count a board shows after the Basics pack, whether or not every module has a JS twin here. */
export const BASICS_BOARD_COUNT = 1 + BASICS_PACK.order.length;

export type SimSnapshot = {
  mode: SimMode;
  pack: SimPack;
  patternIndex: number;
  patternName: string;
  patternCount: number;
  brightness: number;
  /** Knob being turned in the last ~0.4 s, for highlights. */
  activeKnob: number | null;
  /** 0..1 progress of a hold towards a long-press, per knob. */
  hold: [number, number, number, number];
  /** Every detent each knob has turned since load, clockwise positive — the stage turns the 3D knob by it. */
  turns: [number, number, number, number];
  down: [boolean, boolean, boolean, boolean];
  /** The Audio edition's rows on the NETWORK screen, in the order K2 and K3 switch them; none on the core firmware. */
  rows: { name: string; on: boolean }[];
  /** A lane is driving this knob's value right now (the knob itself is not turning). */
  lanes: [boolean, boolean, boolean, boolean];
  /** A hand took this knob from a lane that is still being written: it is the hand's for five seconds. */
  laneHeld: [boolean, boolean, boolean, boolean];
};

/** What the device console reads off the board (ConsoleWindow's bridge). */
export type SimConsoleState = {
  /** The running pattern — not SELECT's cursor, which has not loaded yet. */
  patternIndex: number;
  patternName: string;
  patternSlug: string;
  /** The brightness byte, 5..255, and the percent the panel prints for it. */
  level: number;
  brightness: number;
  /** How somebody said the panel is mounted; only the console sets it. */
  orientation: PanelOrientation;
  sleeping: boolean;
  /** No power: nothing answers. */
  off: boolean;
  /** Detents each encoder has turned since load, clockwise positive. */
  knobs: [number, number, number, number];
};

/** The knobs as /api/status reports them (docs/rest-api.md). */
export type SimKnobState = {
  /** Clicks each encoder has made since load, after its /knobs settings. A hand's, and nothing else's. */
  knobs: [number, number, number, number];
  /** The bus, 0..1000 per channel, and which channels a remote writer holds. */
  params: [number, number, number, number];
  paramActive: [boolean, boolean, boolean, boolean];
  /** Each lane's last value, 0..1, and whether it has its knob once the bus and the hands have had theirs. */
  lanes: [number, number, number, number];
  laneActive: [boolean, boolean, boolean, boolean];
};

/** What the pattern was given on a frame, and the error it threw there. */
export type SimGiven = { input: PatternInput; error: string | null };

// The absolute parameter bus (src/core_bus.h): what the console's sliders
// write. A channel is held once written; a change of the held value reaches
// a pattern as clicks, ten bus units each, the remainder carried; a hand on
// that encoder takes it back after a grace.
export const BUS_RELEASE_GRACE_MS = 250;

// The lanes (docs/audio-ws-spec.md): what sound writes. A lane is an absolute
// 0..1 reading the pattern gets lerped into the knob's range, under the bus
// and over the encoder. It is handed back 500 ms after the last message that
// set it, and a turn by hand takes the knob for five seconds.
export const LANE_RELEASE_MS = 500;
export const LANE_HAND_HOLD_MS = 5000;
// The two rows an Audio edition board draws under NETWORK, by the features'
// short names, in the order K2 and K3 turn them (patternflow.ino:1688-1713).
const ROW_OSC = 0;
const ROW_AUD = 1;
const ROW_NAMES = ["OSC", "AUD"];

export class DeviceSim {
  /** 128×64 RGBA, landscape, y = 0 at the top — what the panel shows. */
  readonly frame = new Uint8ClampedArray(PANEL_W * PANEL_H * 4);

  private runtime = new PatternRuntime(PANEL_W, PANEL_H);
  private patterns: SimPattern[] = [ORIGIN];
  private pack: SimPack = "origin";
  private edition: SimEdition = "core";
  private laneSource: SimLaneSource | null = null;
  /** No network it knows, and its own hotspot up (setHotspot). */
  private hotspot = false;
  /** The edition's two switches, OSC and AUD: on after every setEdition. */
  private rowOn = [true, true];
  // The lanes are an overlay: read when a frame is drawn, never written into
  // `values`, so a knob is where the reader left it the moment a lane lets go.
  private laneValue = [0, 0, 0, 0];
  private laneAt = [-1e9, -1e9, -1e9, -1e9];
  /** When a hand last turned each knob. */
  private handAt = [-1e9, -1e9, -1e9, -1e9];
  private active = 0; // the pattern running
  private cursor = 0; // the pattern highlighted on SELECT
  private values = new Map<string, number[]>();
  private ranges: Array<[number, number]> = [];
  private wraps: boolean[] = [false, false, false, false];
  /** What the running pattern calls each knob (its @knobs line, or Origin's own). */
  private labels: string[] = [...ORIGIN_LABELS];

  private mode: SimMode = "run";
  private filter: ((frame: Uint8ClampedArray) => void) | null = null;
  /** The panel's brightness byte, 5..255, as the firmware keeps it. */
  private level: number = FIRMWARE.defaultBrightness;
  private orientation: PanelOrientation = "portrait";
  /** When the open screen's idle timer last restarted. */
  private idleAt = 0;
  private sleptAt = 0;
  private now = 0;
  private time = 0;

  private knobs: Knob[] = Array.from({ length: KNOB_COUNT }, () => ({
    down: false,
    downAt: 0,
    longFired: false,
    clicked: false,
    edge: false,
  }));
  private pendingDetents = [0, 0, 0, 0];
  private selectAccum = 0;
  private selectMovedAt = 0;
  private selectPending = false;
  private activeKnob: number | null = null;
  private activeKnobAt = 0;
  /** When each knob last moved a detent — KNOB MAP lights it for a while. */
  private litAt = [-1e9, -1e9, -1e9, -1e9];
  private bootAt = -1;
  /** Until when the name card stays up, after a console pick or a change of orientation (patternflow.ino contentNoticeTimer). */
  private noticeUntil = -1;
  /** A card that waits for the pattern to be back on the panel. */
  private noticeOwed = false;
  private turns: [number, number, number, number] = [0, 0, 0, 0];

  // The console's side of the board, all neutral until a console sets them.
  /** The installed modules when the console has changed them from the pack; null = the pack as shipped. */
  private moduleSlugs: string[] | null = null;
  /** Clicks per detent, signed: the /knobs page's direction and edges per click (4 edges a detent). */
  private clickScale = [1, 1, 1, 1];
  private busHeld = [false, false, false, false];
  private busHeldAt = [0, 0, 0, 0];
  private busValue = [500, 500, 500, 500];
  private busResidual = [0, 0, 0, 0];
  private busPending = [0, 0, 0, 0];

  // The sockets' side of the board (nudge, remoteButton, knobState, given).
  private clicks = [0, 0, 0, 0];
  private nudgePending = [0, 0, 0, 0];
  private remoteDown = [false, false, false, false];
  private remoteEdge = [false, false, false, false];
  private lastGiven: SimGiven | null = null;

  /** Called with the new mode whenever it changes. */
  onModeChange: ((mode: SimMode) => void) | null = null;

  constructor() {
    this.load(0);
  }

  // ── what the stage asks ────────────────────────────────────────────────────

  snapshot(): SimSnapshot {
    const hold = this.knobs.map((k) =>
      k.down && !k.longFired ? Math.min(1, (this.now - k.downAt) / FIRMWARE.longPressMs) : 0,
    ) as SimSnapshot["hold"];
    const shownIndex = this.mode === "select" ? this.cursor : this.active;
    return {
      mode: this.mode,
      pack: this.pack,
      patternIndex: shownIndex,
      patternName: this.patterns[shownIndex]?.name ?? "",
      patternCount: this.boardCount(),
      brightness: brightnessPercent(this.level),
      activeKnob: this.now - this.activeKnobAt < 400 ? this.activeKnob : null,
      hold,
      turns: [...this.turns] as SimSnapshot["turns"],
      down: this.knobs.map((k) => k.down) as SimSnapshot["down"],
      rows: this.rows(),
      lanes: [0, 1, 2, 3].map((i) => this.laneDrives(i)) as SimSnapshot["lanes"],
      laneHeld: [0, 1, 2, 3].map((i) => this.laneOpen(i) && !this.busHeld[i] && this.handHolds(i)) as SimSnapshot["laneHeld"],
    };
  }

  /** Put the board in a state, the way a scene of the guide wants to show it. */
  setPack(pack: SimPack) {
    if (pack === this.pack) return;
    this.pack = pack;
    const runningSlug = this.patterns[this.active]?.slug;
    this.patterns = pack === "basics" ? this.installed() : [ORIGIN];
    const keep = this.patterns.findIndex((p) => p.slug === runningSlug);
    this.cursor = this.active = keep >= 0 ? keep : 0;
    if (keep < 0) this.load(0);
  }

  setMode(mode: SimMode) {
    if (mode === "select") {
      this.cursor = this.active;
      this.selectAccum = 0;
    }
    if (mode === "run" && this.mode === "off") this.bootAt = this.now;
    this.enter(mode);
  }

  // ── the Audio guide ────────────────────────────────────────────────────────
  //
  // The Audio edition on the board, as far as the guide shows it: the two
  // rows on hold K2, and the lanes. The Director says the first two at every
  // step edge (stage/GuideCanvas.tsx), so a step that declares neither has
  // the core firmware and no lanes; the editor's window writes the third
  // (components/guide/EditorWindow).

  /**
   * The firmware the board runs. "audio" adds the OSC and AUD rows to the
   * NETWORK screen (K2 and K3 switch them, right on, left off); both are on
   * after every call, so each step starts from the edition as installed.
   */
  setEdition(edition: SimEdition) {
    this.edition = edition;
    this.rowOn = [true, true];
  }

  // ── the Wi-Fi ──────────────────────────────────────────────────────────────

  /**
   * The board without a network it knows, as its own Wi-Fi network: the
   * NETWORK screen reads HOTSPOT and the hotspot's name where it otherwise
   * reads CONNECTED and the address (patternflow.ino drawNetworkInfo). Off,
   * the board is on the network — what every step but Play's last card of
   * 01 Flash shows.
   */
  setHotspot(on: boolean) {
    this.hotspot = on;
  }

  /**
   * Who may drive the lanes, or null for nobody. Changing it lets every lane
   * go at once: each knob's value is what it was before a lane took it.
   */
  setLaneSource(source: SimLaneSource | null) {
    if (source === this.laneSource) return;
    this.laneSource = source;
    this.laneAt = [-1e9, -1e9, -1e9, -1e9];
    this.handAt = [-1e9, -1e9, -1e9, -1e9];
  }

  /**
   * A lane's value from its source, 0…1 across the knob's range, as the
   * board's audio lanes take it (docs/audio-ws-spec.md): the pattern reads
   * it in place of the knob's own value and the knob does not turn. Ignored
   * unless `source` is the one the step opened (setLaneSource). A lane not
   * written for 500 ms lets go; a hand on the knob has it for five seconds;
   * the AUD row switched off stops all four.
   */
  setLane(source: SimLaneSource, knob: number, value: number) {
    if (source !== this.laneSource || !Number.isInteger(knob) || knob < 0 || knob >= KNOB_COUNT || !Number.isFinite(value)) return;
    this.laneValue[knob] = clamp(value, 0, 1);
    this.laneAt[knob] = this.now;
  }

  /** off=N: the lane goes back to its encoder now, as it would 500 ms after its last write. */
  releaseLane(source: SimLaneSource, knob: number) {
    if (source === this.laneSource && isKnob(knob)) this.laneAt[knob] = -1e9;
  }

  /**
   * The guide may draw over the frame — not the firmware's doing, the page's:
   * the hub redraws the panel row by row when it shows a pattern being made
   * (components/guide/world/hubMake.ts). Called with `frame` after each
   * repaint of a lit panel; never while it is off or asleep. Null removes it.
   */
  setFrameFilter(filter: ((frame: Uint8ClampedArray) => void) | null) {
    this.filter = filter;
  }

  /** Jump to a pattern by slug (or index), as if chosen on SELECT. */
  showPattern(which: string | number) {
    const index = typeof which === "number" ? which : this.patterns.findIndex((p) => p.slug === which);
    if (index < 0 || index >= this.patterns.length) return;
    this.cursor = index;
    if (index !== this.active) this.load(index);
  }

  // ── the hands ──────────────────────────────────────────────────────────────

  /** Encoder detents, clockwise positive. */
  turn(knob: number, detents: number) {
    if (!Number.isFinite(detents) || detents === 0) return;
    // clickScale is 1 unless a console changed the knob's settings.
    const clicks = detents * this.clickScale[knob];
    this.pendingDetents[knob] += clicks;
    this.clicks[knob] += clicks;
    this.turns[knob] += detents;
    // "Hands always win": a turn takes the knob from its lane for five seconds.
    this.handAt[knob] = this.now;
    // Physical motion takes a held bus channel back (PatternflowBus::releaseAbsolute).
    if (this.busHeld[knob] && this.now - this.busHeldAt[knob] >= BUS_RELEASE_GRACE_MS) this.releaseBus(knob);
    this.activeKnob = knob;
    this.activeKnobAt = this.now;
  }

  press(knob: number, options?: { deferEdge: boolean }) {
    const k = this.knobs[knob];
    if (k.down) return;
    k.down = true;
    k.downAt = this.now;
    k.longFired = false;
    k.edge = options?.deferEdge ? "pending" : true;
  }

  release(knob: number) {
    const k = this.knobs[knob];
    if (!k.down) return;
    k.down = false;
    // A hold that crossed the threshold already fired its long-press; its
    // release is the tail of that gesture, not a click (core_encoders.h:151).
    if (!k.longFired) k.clicked = true;
  }

  /** A press that turned into a turn: let go without it counting as a click. */
  cancel(knob: number) {
    const k = this.knobs[knob];
    k.down = false;
    k.longFired = false;
    k.clicked = false;
    k.edge = false;
  }

  /** Let go of everything — the pointer left the canvas, the tab hid. */
  releaseAll() {
    this.knobs.forEach((k) => {
      k.down = false;
      k.longFired = false;
      k.clicked = false;
      k.edge = false;
    });
  }

  // ── the loop ───────────────────────────────────────────────────────────────

  /** Advance by dt seconds and repaint `frame`. */
  tick(dt: number) {
    const step = Math.min(Math.max(dt, 0), 0.1);
    this.now += step * 1000;
    this.time += step;

    const input: FrameInput = {
      detents: this.pendingDetents,
      edges: this.knobs.map((k) => {
        // Origin resets a knob on the press edge. A finger on the dial
        // starts the hold clock at once, but sends that edge only on a
        // tap or when the hold opens its screen. A turn cancels it.
        if (k.edge === "pending" && k.down && this.now - k.downAt <= FIRMWARE.longPressMs) return false;
        const e = Boolean(k.edge);
        k.edge = false;
        return e;
      }),
      clicks: this.knobs.map((k) => {
        const c = k.clicked;
        k.clicked = false;
        return c;
      }),
      // Fires while still held, once the hold passes the threshold (strict >).
      longs: this.knobs.map((k) => {
        if (k.down && !k.longFired && this.now - k.downAt > FIRMWARE.longPressMs) {
          k.longFired = true;
          return true;
        }
        return false;
      }),
    };
    this.pendingDetents = [0, 0, 0, 0];

    const toPattern = this.handle(input);
    const remote = [...this.busPending, ...this.nudgePending].some((d) => d !== 0) || this.remoteEdge.some(Boolean);
    if (remote) this.applyRemote(toPattern);
    this.render(step, toPattern);
  }

  // ── the console (ConsoleWindow bridges the demo console to these) ──────────

  /** What /api/status would say about the board right now. */
  consoleState(): SimConsoleState {
    const p = this.patterns[this.active];
    return {
      patternIndex: this.active,
      patternName: p?.name ?? "",
      patternSlug: p?.slug ?? "origin",
      level: this.level,
      brightness: brightnessPercent(this.level),
      orientation: this.orientation,
      sleeping: this.mode === "sleep",
      off: this.mode === "off",
      knobs: [...this.turns] as SimConsoleState["knobs"],
    };
  }

  /**
   * GET /api/patterns/select: switch to a pattern by slug, as the console
   * does. The board goes back to running it, closing any screen, and shows
   * its name upright for a second (patternflow.ino:1798-1808, :1891-1893).
   * False if the board cannot run it here.
   */
  selectPattern(slug: string): boolean {
    if (this.mode === "off") return false;
    if (slug !== "origin" && this.pack !== "basics") this.setPack("basics");
    const index = this.patterns.findIndex((p) => p.slug === slug);
    if (index < 0) return false;
    this.showPattern(index);
    if (this.mode !== "sleep" && this.mode !== "run") this.enter("run");
    this.noticeUntil = this.now + FIRMWARE.contentNoticeMs;
    return true;
  }

  /** GET /api/display?brightness=: the byte, 5..255, the same one K1's screen moves. */
  setBrightnessLevel(level: number) {
    if (!Number.isFinite(level)) return;
    this.level = clamp(Math.round(level), FIRMWARE.brightnessMin, FIRMWARE.brightnessMax);
  }

  /**
   * GET /api/display?orientation=: how the panel is mounted (src/core_mount.h).
   * The board answers a change with the pattern's name for a second, so you see
   * which way the words run now. Asleep, or on NETWORK or KNOB MAP, it does so
   * once the pattern is back. SELECT turns at once and needs no card. `quiet`
   * is the guide putting its board back between scenes, which nobody asked the
   * console for, so a card still waiting goes too.
   */
  setOrientation(orientation: PanelOrientation, quiet = false) {
    if (quiet) this.noticeOwed = false;
    if (orientation === this.orientation) return;
    this.orientation = orientation;
    if (quiet || this.mode === "off" || this.mode === "select") return;
    if (this.mode === "run" || this.mode === "brightness") this.noticeUntil = this.now + FIRMWARE.contentNoticeMs;
    else this.noticeOwed = true;
  }

  /** POST /api/sleep: the panel goes dark (or wakes) without a knob being touched. */
  setSleeping(on: boolean) {
    if (this.mode === "off") return;
    if (on && this.mode !== "sleep") {
      this.sleptAt = this.now;
      this.enter("sleep");
    } else if (!on && this.mode === "sleep") {
      this.enter("run");
    }
  }

  /**
   * POST /api/params pN: a console slider, 0..1000. The first write only holds
   * the channel; every later change moves a pattern by one click per ten units
   * (core_bus.h applyRemoteParam). The 3D knob does not turn — nothing did.
   */
  applyRemoteParam(knob: number, value: number) {
    if (knob < 0 || knob >= KNOB_COUNT || !Number.isFinite(value)) return;
    const v = clamp(Math.round(value), 0, BUS_MAX);
    if (this.busHeld[knob]) {
      const acc = this.busResidual[knob] + (v - this.busValue[knob]);
      const d = Math.trunc(acc / BUS_UNITS_PER_CLICK);
      this.busResidual[knob] = acc - d * BUS_UNITS_PER_CLICK;
      this.busPending[knob] += d;
    }
    this.busHeld[knob] = true;
    this.busValue[knob] = v;
    this.busHeldAt[knob] = this.now;
  }

  /** An empty MQTT param/N: the channel is let go now, grace or not (docs/mqtt-spec.md). */
  releaseRemoteParam(knob: number) {
    if (isKnob(knob)) this.releaseBus(knob);
  }

  /**
   * Clicks that no hand made: OSC's knob/N/delta, MIDI CC 24 to 27, MQTT
   * knob/N, the WebSocket's d=, POST /api/params dN. They reach the pattern
   * where a turn's would, one for one, except on a channel the bus holds,
   * which outranks them (docs/audio-ws-spec.md). The specs give a hand two
   * things these do not get: the knob back from its lane, and its bus
   * channel freed (mqtt-spec.md, midi-spec.md). They wake nothing, and
   * `knobs` does not count them.
   */
  nudge(knob: number, clicks: number) {
    if (isKnob(knob) && Number.isInteger(clicks)) this.nudgePending[knob] += clicks;
  }

  /**
   * A button no hand pressed: MIDI notes 60 to 63 (docs/midi-spec.md). Down is
   * a press edge, and the button reads as held until it is up. Only the
   * pattern is given it, so it opens no screen and wakes nothing.
   */
  remoteButton(knob: number, down: boolean) {
    if (!isKnob(knob)) return;
    if (down && !this.remoteDown[knob]) this.remoteEdge[knob] = true;
    this.remoteDown[knob] = down;
  }

  /** The fields of /api/status a socket reads: `knobs`, `params`, `paramActive`, `lanes`, `laneActive`. */
  knobState(): SimKnobState {
    return {
      knobs: [...this.clicks] as SimKnobState["knobs"],
      params: [...this.busValue] as SimKnobState["params"],
      paramActive: [...this.busHeld] as SimKnobState["paramActive"],
      lanes: [...this.laneValue] as SimKnobState["lanes"],
      laneActive: [0, 1, 2, 3].map((i) => this.laneDrives(i)) as SimKnobState["laneActive"],
    };
  }

  /** What the pattern was given on the last lit frame, and what it threw; null while the panel is dark. */
  given(): SimGiven | null {
    return this.lastGiven;
  }

  /** What a knob controls on the running pattern, for the readout beside it. */
  knobReadout(knob: number): { label: string; value: number; min: number; max: number } {
    const [min, max] = this.ranges[knob] ?? [0, 1];
    return { label: this.labels[knob] ?? "value", value: this.shownValues()[knob] ?? min, min, max };
  }

  /** The /knobs page: which way each encoder counts and how many of its 4 edges make a click. */
  setKnobSettings(invert: boolean[], edgesPerClick: number[]) {
    for (let i = 0; i < KNOB_COUNT; i++) {
      const sub = [1, 2, 4].includes(edgesPerClick[i]) ? edgesPerClick[i] : EDGES_PER_DETENT;
      this.clickScale[i] = (invert[i] ? -1 : 1) * (EDGES_PER_DETENT / sub);
    }
  }

  /** The modules installed, in device order, when a console changed them; null puts the pack back as shipped. */
  setModules(slugs: string[] | null) {
    const next = slugs && slugs.join("\n") !== BASICS_PACK.order.join("\n") ? [...slugs] : null;
    if ((next?.join("\n") ?? null) === (this.moduleSlugs?.join("\n") ?? null)) return;
    this.moduleSlugs = next;
    if (this.pack !== "basics") return;
    const runningSlug = this.patterns[this.active]?.slug;
    this.patterns = this.installed();
    const keep = this.patterns.findIndex((p) => p.slug === runningSlug);
    this.cursor = this.active = keep >= 0 ? keep : 0;
    if (keep < 0) this.load(0);
  }

  /** Origin, then the pack's modules — or the console's list of them — that have a JS twin to run. */
  private installed(): SimPattern[] {
    if (!this.moduleSlugs) return basicsPatterns();
    const all = basicsPatterns();
    const list: SimPattern[] = [ORIGIN];
    for (const slug of this.moduleSlugs) {
      const p = all.find((x) => x.slug === slug);
      if (p) list.push(p);
    }
    return list;
  }

  private releaseBus(knob: number) {
    this.busHeld[knob] = false;
    this.busPending[knob] = 0;
    this.busResidual[knob] = 0;
  }

  /** The bus's clicks, a nudge's and a remote button's press reach the pattern where a hand's would. */
  private applyRemote(toPattern: { detents: number[]; presses: boolean[] }) {
    const knobs = this.mode === "run" ? [0, 1, 2, 3] : this.mode === "brightness" ? [1, 2, 3] : [];
    const moved = [0, 0, 0, 0];
    for (const i of knobs) moved[i] = this.busPending[i] + (this.busHeld[i] ? 0 : this.nudgePending[i]);
    const edges = this.remoteEdge;
    this.busPending = [0, 0, 0, 0];
    this.nudgePending = [0, 0, 0, 0];
    this.remoteEdge = [false, false, false, false];
    if (!knobs.length) return;
    this.moveValues(moved, knobs);
    for (const i of knobs) {
      toPattern.detents[i] += moved[i];
      if (edges[i]) toPattern.presses[i] = true;
    }
    if (this.mode === "run") this.originPress(edges);
  }

  // ── firmware rules (patternflow.ino; see panelScreens.ts FIRMWARE) ──────────

  /** Applies the frame's input to the device and returns what reaches the pattern. */
  private handle(f: FrameInput): { detents: number[]; presses: boolean[] } {
    const none = () => ({ detents: [0, 0, 0, 0], presses: [false, false, false, false] });
    const any = f.detents.some((d) => d !== 0) || f.edges.some(Boolean);
    f.detents.forEach((d, i) => {
      if (d) this.litAt[i] = this.now;
    });

    if (this.mode === "off") return none();

    if (this.mode === "sleep") {
      // Any turn or press wakes it once the guard has passed; the input that
      // woke it never reaches the pattern, and held buttons are retired so
      // no long-press fires afterwards.
      if (any && this.now - this.sleptAt > FIRMWARE.wakeGuardMs) {
        this.knobs.forEach((k) => {
          if (k.down) k.longFired = true;
        });
        this.enter("run");
      }
      return none();
    }

    switch (this.mode) {
      case "brightness": {
        if (f.detents[0]) {
          const next = stepBrightness(this.level, f.detents[0]);
          if (next !== this.level) {
            this.level = next;
            this.idleAt = this.now;
          }
        }
        if (f.clicks[0] || f.longs[0]) {
          this.enter("run");
          return none();
        }
        if (f.longs[1]) return this.enterFrom("network");
        if (f.longs[2]) return this.enterFrom("knobmap");
        if (f.longs[3]) return this.enterFrom("select");
        if (this.idleFor(FIRMWARE.brightnessIdleExitMs)) this.enter("run");
        // K1 is the screen's; K2..K4 still play the pattern.
        this.moveValues(f.detents, [1, 2, 3]);
        return {
          detents: [0, f.detents[1], f.detents[2], f.detents[3]],
          presses: [false, f.edges[1], f.edges[2], f.edges[3]],
        };
      }
      case "network": {
        if (f.detents[0]) {
          this.sleptAt = this.now;
          this.enter("sleep");
          return none();
        }
        if (f.detents[1] || f.detents[2]) this.idleAt = this.now;
        // The edition's rows: K2 turns the first, K3 the second — a turn and
        // not a click, so holding K2 to leave cannot flip one. Right is on,
        // left is off (patternflow.ino:1688-1713).
        if (this.edition === "audio") {
          if (f.detents[1]) this.rowOn[ROW_OSC] = f.detents[1] > 0;
          if (f.detents[2]) this.rowOn[ROW_AUD] = f.detents[2] > 0;
        }
        if (f.longs[1] || f.clicks[1]) this.enter("run");
        else if (this.idleFor(FIRMWARE.networkIdleExitMs)) this.enter("run");
        return none();
      }
      case "knobmap": {
        if (f.detents.some((d) => d !== 0)) this.idleAt = this.now;
        if (f.longs[2] || f.clicks[2]) this.enter("run");
        else if (this.idleFor(FIRMWARE.knobmapIdleExitMs)) this.enter("run");
        return none();
      }
      case "select": {
        if (f.detents[3]) {
          const r = stepSelect(this.selectAccum, f.detents[3]);
          this.selectAccum = r.accum;
          if (r.steps !== 0) {
            this.cursor = wrapIndex(this.cursor + r.steps, this.patterns.length);
            this.selectPending = true;
            this.selectMovedAt = this.now;
          }
        }
        if (this.selectPending && this.now - this.selectMovedAt >= FIRMWARE.selectSettleMs) {
          this.selectPending = false;
          if (this.cursor !== this.active) this.load(this.cursor);
        }
        if (f.longs[3]) {
          this.selectPending = false;
          if (this.cursor !== this.active) this.load(this.cursor);
          this.enter("run");
        }
        // The preview behind the list gets neutral input.
        return none();
      }
      case "run": {
        if (f.longs[0]) this.enter("brightness");
        else if (f.longs[1]) this.enter("network");
        else if (f.longs[2]) this.enter("knobmap");
        else if (f.longs[3]) {
          this.cursor = this.active;
          this.selectAccum = 0;
          this.enter("select");
        }
        // The press edge reaches the pattern the moment the button goes down,
        // so a long-press delivers one too (patternflow.ino:1201-1205).
        this.moveValues(f.detents, [0, 1, 2, 3]);
        this.originPress(f.edges);
        return { detents: f.detents.slice(), presses: f.edges.slice() };
      }
    }
    return none();
  }

  // Origin's own click sends that knob back to its start (its update()
  // zeroes the parameter); the knob's readout follows it there.
  private originPress(edges: boolean[]) {
    if (this.patterns[this.active]?.slug !== "origin") return;
    const values = this.currentValues();
    edges.forEach((e, i) => {
      if (e) values[i] = this.ranges[i]?.[0] ?? 0;
    });
  }

  private enterFrom(mode: SimMode) {
    this.setMode(mode);
    return { detents: [0, 0, 0, 0], presses: [false, false, false, false] };
  }

  private moveValues(detents: number[], knobs: number[]) {
    const values = this.currentValues();
    for (const i of knobs) {
      const d = detents[i];
      if (!d) continue;
      const [min, max] = this.ranges[i] ?? [0, 1];
      const next = values[i] + d * (knobUnitsPerTurn([min, max]) / DETENTS_PER_TURN);
      values[i] = this.wraps[i] ? wrap(next, min, max) : clamp(next, min, max);
    }
  }

  private enter(mode: SimMode) {
    if (mode === this.mode) return;
    // SELECT clears the name card (patternflow.ino:1731), and so does a power cut.
    if (mode === "select" || mode === "off") {
      this.noticeUntil = -1;
      this.noticeOwed = false;
    }
    if ((mode === "run" || mode === "brightness") && this.noticeOwed) {
      this.noticeOwed = false;
      this.noticeUntil = this.now + FIRMWARE.contentNoticeMs;
    }
    // SELECT drops every held bus channel, so browsing never fights one (patternflow.ino).
    if (mode === "select") for (let i = 0; i < KNOB_COUNT; i++) if (this.busHeld[i]) this.releaseBus(i);
    this.mode = mode;
    this.idleAt = this.now;
    this.onModeChange?.(mode);
  }

  private idleFor(ms: number) {
    return this.now - this.idleAt > ms;
  }

  private boardCount() {
    // A pack module without a JS twin is still on the board.
    if (this.pack !== "basics") return 1;
    return this.moduleSlugs ? 1 + this.moduleSlugs.length : BASICS_BOARD_COUNT;
  }

  // ── patterns ───────────────────────────────────────────────────────────────

  private load(index: number) {
    const pattern = this.patterns[index];
    if (!pattern) return;
    this.active = index;
    const annotation = parseRampAnnotation(pattern.code);
    this.runtime.setRamp(
      annotation
        ? {
            stops: annotation.stops.map((s) => ({ position: s.position, color: hexToRgb(s.color) })),
            mode: annotation.mode,
            wrap: annotation.wrap,
          }
        : DEFAULT_RAMP,
    );
    this.runtime.recolor = Boolean(annotation?.recolor);
    this.runtime.loadCode(pattern.code);

    const setup = knobSetupFromCode(pattern.code);
    this.ranges = setup.ranges;
    // A pattern without an @knobs line gets "Knob 1".."Knob 4"; Origin's are in its header comment.
    this.labels =
      pattern.slug === "origin"
        ? [...ORIGIN_LABELS]
        : setup.labels.map((l, i) => (l === `Knob ${i + 1}` ? "value" : l.toLowerCase()));
    const annotated = setup.ranges.some(
      (r, i) => r[0] !== [0, 0.1, 0, 0][i] || r[1] !== [1, 10, 4.9, 1][i],
    );
    this.wraps = annotated ? [false, false, false, false] : [true, false, false, true];
    if (!this.values.has(pattern.slug)) {
      // Origin starts where its setup() does; anything else in the middle of
      // its ranges, as the community cards do.
      this.values.set(pattern.slug, pattern.slug === "origin" ? [...LOGICAL_KNOB_DEFAULTS] : [...setup.values]);
    }
  }

  private currentValues() {
    const slug = this.patterns[this.active]?.slug ?? "origin";
    let v = this.values.get(slug);
    if (!v) {
      v = [...LOGICAL_KNOB_DEFAULTS];
      this.values.set(slug, v);
    }
    return v;
  }

  // ── the edition's rows and the lanes ───────────────────────────────────────

  private rows(): { name: string; on: boolean }[] {
    return this.edition === "audio" ? ROW_NAMES.map((name, i) => ({ name, on: this.rowOn[i] })) : [];
  }

  /** A source is writing this knob's lane and the board is taking it. */
  private laneOpen(knob: number) {
    return (
      this.laneSource !== null &&
      this.edition === "audio" &&
      this.rowOn[ROW_AUD] &&
      this.now - this.laneAt[knob] <= LANE_RELEASE_MS
    );
  }

  private handHolds(knob: number) {
    return this.now - this.handAt[knob] < LANE_HAND_HOLD_MS;
  }

  /** The lane has the knob: open, no hand on it, and no bus channel held over it. */
  private laneDrives(knob: number) {
    return this.laneOpen(knob) && !this.handHolds(knob) && !this.busHeld[knob];
  }

  /** What the pattern is given: the knobs' own values, with a lane's in place of each one it drives. */
  private shownValues(): number[] {
    const values = this.currentValues();
    return values.map((v, i) => {
      if (!this.laneDrives(i)) return v;
      const [min, max] = this.ranges[i] ?? [0, 1];
      return min + this.laneValue[i] * (max - min);
    });
  }

  private render(dt: number, toPattern: { detents: number[]; presses: boolean[] }) {
    const out = this.frame;
    if (this.mode === "off" || this.mode === "sleep") {
      out.fill(0);
      for (let i = 3; i < out.length; i += 4) out[i] = 255;
      this.lastGiven = null;
      return;
    }

    const values = this.shownValues();
    const ranges = this.ranges;
    const input: PatternInput = {
      knobDeltas: toPattern.detents,
      knobValues: values,
      knobNormalized: values.map((v, i) => normalizeKnob(v, ranges[i] ?? [0, 1])),
      knobRanges: ranges,
      btnPressed: toPattern.presses,
      btnHeld: this.knobs.map((k, i) => this.mode === "run" && ((k.down && k.edge !== "pending") || this.remoteDown[i])),
    };
    const result = this.runtime.renderFrame(dt, this.time, input);
    this.lastGiven = { input, error: result.ok ? null : (result.error ?? "") };

    const src = this.runtime.data;
    // A short power-on: the frame fades up over the first 0.6 s after boot.
    const boot = this.bootAt < 0 ? 1 : Math.min(1, (this.now - this.bootAt) / 600);
    const gain = (this.level / 255) * boot;
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3] / 255;
      out[i] = src[i] * a * gain;
      out[i + 1] = src[i + 1] * a * gain;
      out[i + 2] = src[i + 2] * a * gain;
      out[i + 3] = 255;
    }

    // The brightness notice comes beside the name card, not in its place.
    if ((this.mode === "run" || this.mode === "brightness") && this.now < this.noticeUntil) {
      drawOverlay(out, { kind: "content", name: this.patterns[this.active]?.name ?? "", orientation: this.orientation });
    }
    const overlay = this.overlay();
    if (overlay) drawOverlay(out, overlay);
    // The driver's setUpsideDown(): patterns, names and every screen alike.
    if (this.orientation.endsWith("flipped")) new Uint32Array(out.buffer, out.byteOffset, out.length / 4).reverse();
    this.filter?.(out);
  }

  private overlay(): PanelOverlay | null {
    switch (this.mode) {
      case "brightness":
        return { kind: "brightness", percent: brightnessPercent(this.level) };
      case "network":
        // No station link and the hotspot up: the name to join, not an address.
        return this.hotspot
          ? { kind: "network", wifi: "CONNECTING", ip: "-", connected: false, hotspotName: SIM_HOTSPOT, rows: this.rows() }
          : { kind: "network", wifi: "CONNECTED", ip: SIM_IP, rows: this.rows() };
      case "knobmap":
        return {
          kind: "knobmap",
          activeKnob: null,
          activeKnobs: [0, 1, 2, 3].filter((i) => this.now - this.litAt[i] < FIRMWARE.knobmapHighlightMs),
        };
      case "select":
        return {
          kind: "select",
          rank: this.cursor + 1,
          count: this.boardCount(),
          name: this.patterns[this.cursor]?.name ?? "",
          orientation: this.orientation,
        };
      default:
        return null;
    }
  }
}

function isKnob(knob: number) {
  return Number.isInteger(knob) && knob >= 0 && knob < KNOB_COUNT;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function wrap(v: number, min: number, max: number) {
  const span = max - min;
  if (span <= 0) return min;
  const r = (((v - min) % span) + span) % span;
  // Clicks summed in floating point can come home a hair below the start,
  // which wraps to a hair below the top: nine clicks of K1 out and nine back
  // left Origin's hue at 0.9999999999999993, and its readout said "hue 1.00"
  // with a full bar where it had said 0.00. That is the start.
  return span - r < span * 1e-9 ? min : r + min;
}
