import { beforeEach, describe, expect, it, vi } from "vitest";
import { PatternRuntime } from "@/lib/pattern/harness";
import { DeviceSim, SIM_HOTSPOT, SIM_IP } from "./deviceSim";
import { drawOverlay, FIRMWARE, PANEL_H, PANEL_W } from "./panelScreens";

// The Audio guide's part of the simulated board: the Audio edition's two rows
// on the NETWORK screen (hold K2), and the lanes — what sound writes over the
// knobs' values without turning the knobs (docs/audio-ws-spec.md). And Play's
// last card of 01 Flash: the same screen while the panel is its own hotspot.

const FRAME = 1 / 60;

/** Run the board for `ms`, calling `each` before every frame (a source that keeps writing). */
function run(sim: DeviceSim, ms: number, each?: () => void) {
  const frames = Math.round(ms / 1000 / FRAME);
  for (let i = 0; i < frames; i++) {
    each?.();
    sim.tick(FRAME);
  }
}

/**
 * Leave the board alone for `ms`, in the longest step tick() takes (0.1 s).
 * Its timers count board time, not frames: fifteen seconds of NETWORK at 60
 * frames a second drew 900 screens and ran past the 5 s a test is given on a
 * busy machine.
 */
function wait(sim: DeviceSim, ms: number) {
  for (let t = 0; t < ms; t += 100) sim.tick(0.1);
}

function values(sim: DeviceSim) {
  return [0, 1, 2, 3].map((i) => sim.knobReadout(i).value);
}

function networkFrame(rows?: { name: string; on: boolean }[]) {
  const out = new Uint8ClampedArray(PANEL_W * PANEL_H * 4);
  drawOverlay(out, { kind: "network", wifi: "CONNECTED", ip: SIM_IP, rows });
  return out;
}

describe("pressing a knob", () => {
  it("sends an ordinary press to Origin on the first frame, before release", () => {
    const sim = new DeviceSim();
    sim.turn(0, 12);
    sim.tick(FRAME);
    sim.press(0);
    sim.tick(FRAME);
    expect(sim.knobReadout(0).value).toBe(0);
    expect(sim.snapshot().down[0]).toBe(true);
  });

  it("waits for the finger to lift before sending a tap", () => {
    const sim = new DeviceSim();
    sim.turn(0, 12);
    sim.tick(0);
    sim.press(0, { deferEdge: true });
    wait(sim, 500);
    expect(sim.snapshot().hold[0]).toBe(0.5);
    expect(sim.knobReadout(0).value).toBeCloseTo(0.25);
    sim.release(0);
    sim.tick(FRAME);
    expect(sim.knobReadout(0).value).toBe(0);
  });

  it.each([
    [0, "brightness"],
    [1, "network"],
    [2, "knobmap"],
    [3, "select"],
  ] as const)("opens knob %i's %s screen just past one second and stays there on release", (knob, mode) => {
    const sim = new DeviceSim();
    sim.press(knob, { deferEdge: true });
    wait(sim, 1000);
    expect(sim.snapshot().mode).toBe("run");
    sim.tick(0.001);
    expect(sim.snapshot().mode).toBe(mode);
    sim.release(knob);
    sim.tick(FRAME);
    expect(sim.snapshot().mode).toBe(mode);
  });
});

describe("the Audio edition's rows on NETWORK", () => {
  let sim: DeviceSim;

  beforeEach(() => {
    sim = new DeviceSim();
    sim.tick(FRAME);
  });

  it("has none on the core firmware, and the screen is the one Play shows", () => {
    expect(sim.snapshot().rows).toEqual([]);
    sim.setMode("network");
    sim.tick(FRAME);
    expect(Array.from(sim.frame)).toEqual(Array.from(networkFrame()));
  });

  it("draws OSC and AUD, both on, once the edition is on the board", () => {
    sim.setEdition("audio");
    expect(sim.snapshot().rows).toEqual([
      { name: "OSC", on: true },
      { name: "AUD", on: true },
    ]);
    sim.setMode("network");
    sim.tick(FRAME);
    const withRows = networkFrame([
      { name: "OSC", on: true },
      { name: "AUD", on: true },
    ]);
    expect(Array.from(sim.frame)).toEqual(Array.from(withRows));
    expect(Array.from(sim.frame)).not.toEqual(Array.from(networkFrame()));
  });

  it("K3 switches AUD and K2 switches OSC: left off, right on", () => {
    sim.setEdition("audio");
    sim.setMode("network");
    sim.turn(2, -1);
    sim.tick(FRAME);
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([true, false]);
    expect(Array.from(sim.frame)).toEqual(
      Array.from(
        networkFrame([
          { name: "OSC", on: true },
          { name: "AUD", on: false },
        ]),
      ),
    );
    // Left again: still off. A turn sets the switch, it does not flip it.
    sim.turn(2, -2);
    sim.tick(FRAME);
    expect(sim.snapshot().rows[1].on).toBe(false);
    sim.turn(2, 1);
    sim.tick(FRAME);
    expect(sim.snapshot().rows[1].on).toBe(true);

    sim.turn(1, -1);
    sim.tick(FRAME);
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([false, true]);
    sim.turn(1, 3);
    sim.tick(FRAME);
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([true, true]);
    // K2 turned is not K2 clicked: the screen is still open.
    expect(sim.snapshot().mode).toBe("network");
  });

  it("a turn keeps the screen open past its eight seconds, as it does on the board", () => {
    sim.setEdition("audio");
    sim.setMode("network");
    wait(sim, 6000);
    sim.turn(2, -1);
    wait(sim, 6000);
    expect(sim.snapshot().mode).toBe("network");
    wait(sim, 3000);
    expect(sim.snapshot().mode).toBe("run");
  });

  it("only switches them on the NETWORK screen", () => {
    sim.setEdition("audio");
    sim.turn(1, -2);
    sim.turn(2, -2);
    sim.tick(FRAME);
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([true, true]);
  });

  it("is put back as installed at every step edge, and is gone on a step without the edition", () => {
    sim.setEdition("audio");
    sim.setMode("network");
    sim.turn(1, -1);
    sim.turn(2, -1);
    sim.tick(FRAME);
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([false, false]);
    // The Director, at the next step's edge.
    sim.setEdition("audio");
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([true, true]);
    sim.setEdition("core");
    expect(sim.snapshot().rows).toEqual([]);
    sim.tick(FRAME);
    expect(Array.from(sim.frame)).toEqual(Array.from(networkFrame()));
    // …and K2 / K3 turned there switch nothing that a later step would find.
    sim.turn(2, -1);
    sim.tick(FRAME);
    sim.setEdition("audio");
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([true, true]);
  });
});

describe("the hotspot on NETWORK", () => {
  let sim: DeviceSim;

  beforeEach(() => {
    sim = new DeviceSim();
    sim.tick(FRAME);
  });

  it("names the panel's own network where the address would be, as the firmware draws it", () => {
    sim.setHotspot(true);
    sim.setMode("network");
    sim.tick(FRAME);
    const hotspot = new Uint8ClampedArray(PANEL_W * PANEL_H * 4);
    drawOverlay(hotspot, { kind: "network", wifi: "CONNECTING", ip: "-", hotspotName: SIM_HOTSPOT });
    expect(Array.from(sim.frame)).toEqual(Array.from(hotspot));
    expect(Array.from(sim.frame)).not.toEqual(Array.from(networkFrame()));
    expect(SIM_HOTSPOT).toMatch(/^patternflow-[0-9a-f]{4}$/);
  });

  it("is on the network again once the step no longer says otherwise", () => {
    sim.setHotspot(true);
    sim.setMode("network");
    sim.tick(FRAME);
    sim.setHotspot(false);
    sim.tick(FRAME);
    expect(Array.from(sim.frame)).toEqual(Array.from(networkFrame()));
  });

  it("opens on hold K2 and leaves on a press of K2, as on the network", () => {
    sim.setHotspot(true);
    sim.press(1);
    run(sim, 1100);
    sim.release(1);
    sim.tick(FRAME);
    expect(sim.snapshot().mode).toBe("network");
    sim.press(1);
    sim.tick(FRAME);
    sim.release(1);
    sim.tick(FRAME);
    expect(sim.snapshot().mode).toBe("run");
  });
});

describe("how the panel is mounted", () => {
  // Two boards run side by side and one is told. Where they differ is what the
  // setting drew.
  let told: DeviceSim;
  let other: DeviceSim;

  beforeEach(() => {
    told = new DeviceSim();
    other = new DeviceSim();
    both(FRAME);
  });

  function both(dt: number) {
    told.tick(dt);
    other.tick(dt);
  }

  function differs() {
    const at: [number, number][] = [];
    for (let i = 0; i < PANEL_W * PANEL_H; i++) {
      if ([0, 1, 2].some((c) => told.frame[i * 4 + c] !== other.frame[i * 4 + c])) at.push([i % PANEL_W, Math.floor(i / PANEL_W)]);
    }
    return at;
  }

  it("is portrait on a new board", () => {
    expect(told.consoleState().orientation).toBe("portrait");
  });

  it("answers a change with the pattern's name for a second, and turns no pattern", () => {
    told.setOrientation("landscape");
    expect(told.consoleState().orientation).toBe("landscape");
    both(FRAME);
    // "Origin" is 36 px wide: columns 46..81 and rows 28..35, on a scrim of two.
    const name = differs();
    expect(name.length).toBeGreaterThan(50);
    expect(name.every(([x, y]) => x >= 44 && x < 84 && y >= 26 && y < 38)).toBe(true);
    for (let t = 100; t < FIRMWARE.contentNoticeMs; t += 100) both(0.1);
    expect(differs().length).toBeGreaterThan(50);
    for (let i = 0; i < 2; i++) both(0.1);
    expect(differs()).toEqual([]);
    // The same word again is no change, so there is nothing to show.
    told.setOrientation("landscape");
    both(FRAME);
    expect(differs()).toEqual([]);
    // Nor is there when the guide puts its board back between scenes.
    told.setOrientation("portrait", true);
    both(FRAME);
    expect(differs()).toEqual([]);
  });

  it("shows the name once the pattern is back, when it was told asleep or on NETWORK or KNOB MAP", () => {
    let next: "landscape" | "portrait" = "landscape";
    for (const mode of ["sleep", "network", "knobmap"] as const) {
      for (const sim of [told, other]) sim.setMode(mode);
      both(FRAME);
      told.setOrientation(next);
      both(FRAME);
      expect(differs()).toEqual([]);
      for (const sim of [told, other]) sim.setMode("run");
      both(FRAME);
      expect(differs().length).toBeGreaterThan(50);
      for (let i = 0; i < 11; i++) both(0.1);
      expect(differs()).toEqual([]);
      next = next === "landscape" ? "portrait" : "landscape";
    }
  });

  it("lets a waiting name go when the guide puts its board back, or the power is cut", () => {
    for (const drop of [() => told.setOrientation("portrait", true), () => told.setMode("off")]) {
      for (const sim of [told, other]) sim.setMode("sleep");
      // Twice, so the guide finds it as it wants it.
      told.setOrientation("landscape");
      told.setOrientation("portrait");
      drop();
      for (const sim of [told, other]) sim.setMode("run");
      // The one that lost its power fades up first, for 0.6 s.
      for (let i = 0; i < 7; i++) both(0.1);
      expect(differs()).toEqual([]);
    }
  });

  it("turns SELECT with it, and has no name to show after", () => {
    for (const sim of [told, other]) sim.setMode("select");
    told.setOrientation("landscape");
    both(FRAME);
    expect(differs().length).toBeGreaterThan(100);
    for (const sim of [told, other]) sim.setMode("run");
    both(FRAME);
    expect(differs()).toEqual([]);
    for (const sim of [told, other]) sim.setMode("select");
    other.setOrientation("landscape");
    both(FRAME);
    expect(differs()).toEqual([]);
  });

  it("shows the name above the brightness notice", () => {
    for (const sim of [told, other]) sim.setMode("brightness");
    told.setOrientation("landscape");
    both(FRAME);
    const name = differs();
    expect(name.length).toBeGreaterThan(50);
    expect(name.every(([, y]) => y >= 26 && y < 38)).toBe(true);
  });

  it("turns the whole picture by 180 degrees when flipped, patterns and screens alike", () => {
    const back = (f: Uint8ClampedArray) => Array.from(new Uint32Array(f.slice().buffer).reverse());
    for (const word of ["portrait", "landscape"] as const) {
      told.setOrientation(`${word}-flipped`, true);
      other.setOrientation(word, true);
      for (const mode of ["run", "select", "network", "knobmap", "brightness"] as const) {
        for (const sim of [told, other]) sim.setMode(mode);
        both(FRAME);
        expect(differs().length).toBeGreaterThan(100);
        expect(back(told.frame)).toEqual(Array.from(new Uint32Array(other.frame.slice().buffer)));
      }
    }
  });

  it("leaves NETWORK, KNOB MAP and the brightness as they are", () => {
    told.setOrientation("landscape");
    for (let i = 0; i < 11; i++) both(0.1);
    for (const mode of ["network", "knobmap", "brightness"] as const) {
      for (const sim of [told, other]) sim.setMode(mode);
      both(FRAME);
      expect(differs()).toEqual([]);
    }
  });
});

describe("the lanes", () => {
  let sim: DeviceSim;
  let home: number[];

  /** The editor, writing all four lanes. */
  const feed = (v: number[]) => () => v.forEach((x, i) => sim.setLane("editor", i, x));

  beforeEach(() => {
    sim = new DeviceSim();
    sim.tick(FRAME);
    // Somewhere the reader left the knobs, not the defaults.
    sim.turn(0, 6);
    sim.turn(1, -3);
    sim.turn(3, 4);
    sim.tick(FRAME);
    home = values(sim);
    sim.setEdition("audio");
    sim.setLaneSource("editor");
    // The turns above were before this step: nobody has the knobs now.
  });

  it("take a knob's value across its range without turning the knob", () => {
    const turns = sim.snapshot().turns;
    run(sim, 200, feed([0.5, 0, 1, 0.25]));
    const snap = sim.snapshot();
    expect(snap.lanes).toEqual([true, true, true, true]);
    expect(snap.laneHeld).toEqual([false, false, false, false]);
    expect(snap.turns).toEqual(turns);
    [0.5, 0, 1, 0.25].forEach((v, i) => {
      const r = sim.knobReadout(i);
      expect(r.value).toBeCloseTo(r.min + v * (r.max - r.min), 9);
    });
  });

  it("reach the pattern: the panel changes with them", () => {
    run(sim, 100, feed([0, 0, 0, 0]));
    const a = Array.from(sim.frame);
    run(sim, 100, feed([0.5, 0, 0, 0]));
    expect(Array.from(sim.frame)).not.toEqual(a);
  });

  it("clamp what they are given and ignore what is not a lane", () => {
    sim.setLane("editor", 0, 7);
    sim.setLane("editor", 1, -2);
    sim.setLane("editor", 2, Number.NaN);
    sim.setLane("editor", 4, 0.5);
    sim.setLane("editor", -1, 0.5);
    sim.tick(FRAME);
    expect(sim.snapshot().lanes).toEqual([true, true, false, false]);
    expect(sim.knobReadout(0).value).toBe(sim.knobReadout(0).max);
    expect(sim.knobReadout(1).value).toBe(sim.knobReadout(1).min);
    expect(sim.knobReadout(2).value).toBe(home[2]);
  });

  it("let go 500 ms after the last write, and the knobs are where they were", () => {
    run(sim, 300, feed([0.9, 0.9, 0.9, 0.9]));
    run(sim, 400);
    expect(sim.snapshot().lanes).toEqual([true, true, true, true]);
    run(sim, 200);
    expect(sim.snapshot().lanes).toEqual([false, false, false, false]);
    expect(values(sim)).toEqual(home);
  });

  it("let go one at a time: a lane that stops being written, while the others carry on", () => {
    run(sim, 200, feed([0.9, 0.9, 0.9, 0.9]));
    run(sim, 700, () => [0, 1, 3].forEach((i) => sim.setLane("editor", i, 0.2)));
    expect(sim.snapshot().lanes).toEqual([true, true, false, true]);
    expect(sim.knobReadout(2).value).toBe(home[2]);
  });

  it("are released at once when the step has none, and Origin's values equal what they were", () => {
    run(sim, 1000, feed([0.1, 0.8, 0.6, 0.3]));
    expect(values(sim)).not.toEqual(home);
    // The Director, at the edge of a step that declares no lanes.
    sim.setLaneSource(null);
    expect(sim.snapshot().lanes).toEqual([false, false, false, false]);
    expect(values(sim)).toEqual(home);
    // A late frame from the window changes nothing.
    feed([1, 1, 1, 1])();
    sim.tick(FRAME);
    expect(values(sim)).toEqual(home);
  });

  it("are not taken before a step opens them, or on the core firmware", () => {
    const fresh = new DeviceSim();
    fresh.tick(FRAME);
    const before = [0, 1, 2, 3].map((i) => fresh.knobReadout(i).value);
    fresh.setLane("editor", 0, 0.7);
    fresh.tick(FRAME);
    expect(fresh.snapshot().lanes).toEqual([false, false, false, false]);
    // Lanes opened, but the board runs the core firmware: nothing listens.
    fresh.setLaneSource("editor");
    fresh.setLane("editor", 0, 0.7);
    fresh.tick(FRAME);
    expect(fresh.snapshot().lanes).toEqual([false, false, false, false]);
    expect([0, 1, 2, 3].map((i) => fresh.knobReadout(i).value)).toEqual(before);
  });

  it("a hand on a knob has it for five seconds; the other three keep following", () => {
    const write = feed([0.5, 0.5, 0.5, 0.5]);
    run(sim, 300, write);
    write();
    sim.turn(0, 2);
    sim.tick(FRAME);
    let snap = sim.snapshot();
    expect(snap.lanes).toEqual([false, true, true, true]);
    expect(snap.laneHeld).toEqual([true, false, false, false]);
    // The hand moved the knob's own value, from where the knob was — not from the lane's.
    const r = sim.knobReadout(0);
    expect(r.value).toBeCloseTo(home[0] + 2 / 48, 6);
    const held = r.value;

    run(sim, 4800, write);
    snap = sim.snapshot();
    expect(snap.lanes[0]).toBe(false);
    expect(sim.knobReadout(0).value).toBe(held);

    // Keep streaming and the lane resumes when the hold expires.
    run(sim, 400, write);
    snap = sim.snapshot();
    expect(snap.lanes).toEqual([true, true, true, true]);
    expect(snap.laneHeld).toEqual([false, false, false, false]);
    expect(sim.knobReadout(0).value).toBeCloseTo(0.5, 9);

    // …and when the lanes go, the knob is where the hand left it.
    sim.setLaneSource(null);
    expect(sim.knobReadout(0).value).toBe(held);
    expect(values(sim).slice(1)).toEqual(home.slice(1));
  });

  it("every turn starts the five seconds again", () => {
    const write = feed([0.5, 0.5, 0.5, 0.5]);
    write();
    sim.turn(1, 1);
    run(sim, 4000, write);
    write();
    sim.turn(1, 1);
    run(sim, 4000, write);
    expect(sim.snapshot().lanes[1]).toBe(false);
    run(sim, 1200, write);
    expect(sim.snapshot().lanes[1]).toBe(true);
  });

  it("stop when the AUD row is switched off, and come back with it", () => {
    const write = feed([0.2, 0.4, 0.6, 0.8]);
    run(sim, 200, write);
    sim.setMode("network");
    write();
    sim.turn(2, -1);
    sim.tick(FRAME);
    expect(sim.snapshot().rows[1].on).toBe(false);
    expect(sim.snapshot().lanes).toEqual([false, false, false, false]);
    // K3 was turned on the NETWORK screen: the knob's own value did not move.
    expect(values(sim)).toEqual(home);

    // OSC off is not the lanes' switch.
    write();
    sim.turn(2, 1);
    sim.turn(1, -1);
    sim.tick(FRAME);
    expect(sim.snapshot().rows.map((r) => r.on)).toEqual([false, true]);
    // K2 and K3 were just turned by hand: those two are the hand's for five seconds.
    expect(sim.snapshot().lanes).toEqual([true, false, false, true]);
    run(sim, 5100, write);
    expect(sim.snapshot().lanes).toEqual([true, true, true, true]);
  });

  it("give way to the absolute bus on that knob", () => {
    const write = feed([0.5, 0.5, 0.5, 0.5]);
    run(sim, 200, write);
    sim.applyRemoteParam(3, 500);
    write();
    sim.tick(FRAME);
    expect(sim.snapshot().lanes).toEqual([true, true, true, false]);
    expect(sim.knobReadout(3).value).toBe(home[3]);
  });

  it("leave the board as Play expects it: nothing of a visit to the editor's step is left", () => {
    const play = new DeviceSim();
    play.tick(FRAME);
    const origin = [0, 1, 2, 3].map((i) => play.knobReadout(i).value);
    const frames = (s: DeviceSim) => {
      // Same pattern clock in both: compare what the knobs are, and the screen on hold K2.
      s.setMode("network");
      s.tick(FRAME);
      return Array.from(s.frame);
    };

    const visited = new DeviceSim();
    visited.tick(FRAME);
    // The editor's step…
    visited.setEdition("audio");
    visited.setLaneSource("editor");
    for (let i = 0; i < 120; i++) {
      [0, 1, 2, 3].forEach((k) => visited.setLane("editor", k, (i % 10) / 10));
      visited.tick(FRAME);
    }
    // …and then a step of Play's: neither declared.
    visited.setEdition("core");
    visited.setLaneSource(null);
    expect([0, 1, 2, 3].map((i) => visited.knobReadout(i).value)).toEqual(origin);
    expect(visited.snapshot().rows).toEqual([]);
    expect(visited.snapshot().turns).toEqual([0, 0, 0, 0]);
    expect(frames(visited)).toEqual(frames(play));
  });
});

// What a socket of the virtual panel reads off the board, and what it writes
// that no hand did.
describe("the sockets", () => {
  let sim: DeviceSim;
  const none = [false, false, false, false];

  beforeEach(() => {
    sim = new DeviceSim();
    sim.tick(FRAME);
  });

  it("read the knobs as /api/status does: a hand's clicks, the bus, the lanes", () => {
    expect(sim.knobState()).toEqual({
      knobs: [0, 0, 0, 0],
      params: [500, 500, 500, 500],
      paramActive: none,
      lanes: [0, 0, 0, 0],
      laneActive: none,
    });
    // Two edges a click on K2 (the /knobs page): its detent is two clicks.
    sim.setKnobSettings(none, [4, 2, 4, 4]);
    sim.turn(0, 3);
    sim.turn(1, -1);
    sim.applyRemoteParam(2, 750);
    sim.setEdition("audio");
    sim.setLaneSource("ws");
    sim.setLane("ws", 3, 0.25);
    sim.tick(FRAME);
    expect(sim.knobState()).toEqual({
      knobs: [3, -2, 0, 0],
      params: [500, 500, 750, 500],
      paramActive: [false, false, true, false],
      lanes: [0, 0, 0, 0.25],
      laneActive: [false, false, false, true],
    });
  });

  it("drive the lanes from the WebSocket, and the editor writes nothing then", () => {
    sim.setEdition("audio");
    sim.setLaneSource("ws");
    sim.setLane("editor", 0, 0.9);
    sim.setLane("ws", 1, 0.9);
    sim.tick(FRAME);
    expect(sim.knobState().laneActive).toEqual([false, true, false, false]);
  });

  it("let one lane go on off=N, and the next write takes it again", () => {
    sim.setEdition("audio");
    sim.setLaneSource("ws");
    const home = values(sim);
    run(sim, 100, () => [0, 1, 2, 3].forEach((i) => sim.setLane("ws", i, 0.9)));
    sim.releaseLane("editor", 2);
    sim.releaseLane("ws", 1);
    sim.tick(FRAME);
    expect(sim.knobState().laneActive).toEqual([true, false, true, true]);
    expect(sim.knobReadout(1).value).toBe(home[1]);
    sim.setLane("ws", 1, 0.9);
    sim.tick(FRAME);
    expect(sim.knobState().laneActive[1]).toBe(true);
  });

  it("let one bus channel go on an empty param/N, inside the 250 ms a hand waits out", () => {
    sim.applyRemoteParam(0, 800);
    sim.applyRemoteParam(1, 800);
    sim.tick(FRAME);
    sim.turn(0, 1);
    sim.releaseRemoteParam(1);
    sim.tick(FRAME);
    expect(sim.knobState().paramActive).toEqual([true, false, false, false]);
  });

  it("move a knob by clicks no hand made, one for one, and knobs counts none of them", () => {
    const hand = new DeviceSim();
    hand.tick(FRAME);
    hand.turn(1, 3);
    hand.tick(FRAME);
    sim.nudge(1, 3);
    sim.tick(FRAME);
    expect(values(sim)).toEqual(values(hand));
    expect(sim.given()?.input.knobDeltas).toEqual([0, 3, 0, 0]);
    expect(sim.knobState().knobs).toEqual([0, 0, 0, 0]);
    expect(sim.snapshot().turns).toEqual([0, 0, 0, 0]);
  });

  it("leave a nudged knob on its lane, and its bus channel held and in charge", () => {
    sim.setEdition("audio");
    sim.setLaneSource("ws");
    sim.applyRemoteParam(3, 800);
    run(sim, 300, () => sim.setLane("ws", 0, 0.5));
    const held = values(sim)[3];
    sim.setLane("ws", 0, 0.5);
    sim.nudge(0, 2);
    sim.nudge(3, 2);
    sim.tick(FRAME);
    expect(sim.knobState().laneActive[0]).toBe(true);
    expect(sim.snapshot().laneHeld[0]).toBe(false);
    expect(sim.knobState().paramActive[3]).toBe(true);
    expect(values(sim)[3]).toBe(held);
    expect(sim.given()?.input.knobDeltas).toEqual([2, 0, 0, 0]);
  });

  it("give the pattern a remote button's press once, and held until it is up, with no screen", () => {
    sim.turn(2, 4);
    sim.tick(FRAME);
    expect(sim.knobReadout(2).value).toBeGreaterThan(sim.knobReadout(2).min);
    sim.remoteButton(2, true);
    sim.tick(FRAME);
    expect(sim.given()?.input.btnPressed).toEqual([false, false, true, false]);
    // Origin's press, as a hand's: K3 is back at its start.
    expect(sim.knobReadout(2).value).toBe(sim.knobReadout(2).min);
    sim.remoteButton(2, true);
    run(sim, 2000);
    expect(sim.given()?.input.btnPressed).toEqual(none);
    expect(sim.given()?.input.btnHeld).toEqual([false, false, true, false]);
    // A hand held this long opens KNOB MAP.
    expect(sim.snapshot().mode).toBe("run");
    sim.remoteButton(2, false);
    sim.tick(FRAME);
    expect(sim.given()?.input.btnHeld).toEqual(none);
  });

  it("wake nothing: asleep, a nudge and a remote button are lost", () => {
    sim.setSleeping(true);
    run(sim, 1000);
    sim.nudge(0, 5);
    sim.remoteButton(0, true);
    sim.tick(FRAME);
    expect(sim.snapshot().mode).toBe("sleep");
    expect(sim.given()).toBeNull();
    sim.remoteButton(0, false);
    sim.setSleeping(false);
    sim.tick(FRAME);
    expect(sim.given()?.input.knobDeltas).toEqual([0, 0, 0, 0]);
    expect(sim.given()?.input.btnPressed).toEqual(none);
  });

  it("read what the pattern threw, frame by frame", () => {
    const spy = vi.spyOn(PatternRuntime.prototype, "renderFrame").mockReturnValueOnce({ ok: false, error: "boom" });
    sim.tick(FRAME);
    expect(sim.given()?.error).toBe("boom");
    sim.tick(FRAME);
    expect(sim.given()?.error).toBeNull();
    spy.mockRestore();
  });
});
