/**
 * Sandbox clock smoke — `npm run check:sandbox`.
 *
 * Drives the REAL tick()/step()/wake() out of public/pattern-sandbox.html with
 * a controlled clock. The script text is taken verbatim; the page exposes its
 * `live` state as globalThis.__pfLive for exactly this.
 *
 * What this guards, and why it needs a fake clock rather than a browser: the
 * live preview turns wall-clock time into simulation time, and getting that
 * wrong is invisible in every way a normal test looks. dt used to be clamped to
 * 50 ms and handed over once per frame, so a preview rendering at 10fps
 * advanced the simulation 50 ms per 100 ms of real time — a flocking pattern
 * moved at half speed on the wall and full speed on its own page, and nothing
 * errored. The numbers below are the arithmetic that made it visible.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const SANDBOX = path.join(process.cwd(), "public", "pattern-sandbox.html");
const script = fs.readFileSync(SANDBOX, "utf8").match(/<script>([\s\S]*)<\/script>/)?.[1];
if (!script) {
  console.error("Could not find the sandbox script block in", SANDBOX);
  process.exit(1);
}

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(
    `${ok ? "  ok  " : "FAIL  "}${label}${ok ? "" : `\n        got ${JSON.stringify(actual)}\n        want ${JSON.stringify(expected)}`}`,
  );
}

type Posted = {
  type?: string; id?: unknown; ok?: boolean; error?: string; dataUrl?: string; stills?: number;
};

/** What a browser does when this page asks it for a worker. */
type Workers = "none" | "work" | "say nothing" | "are refused" | "fail";

type Harness = {
  live: () => { runtime: { params: Record<string, number> } };
  send: (data: unknown) => void;
  /** Advance the wall clock and run the pending frame, if one is scheduled. */
  frame: (ms: number) => void;
  asleep: () => boolean;
  /** What the pattern reported: accumulated dt, as seconds. */
  simSeconds: () => number | null;
  /** The pixels last put on a canvas, live or still. */
  pixels: () => string | null;
  /** Everything posted back to the parent. */
  posted: Posted[];
  /** The workers it started, oldest first. */
  workers: FakeWorker[];
  /** What becomes of the workers it asks for from now on. */
  setWorkers: (has: Workers) => void;
  /** Run the page's own setTimeout()s. */
  timeUp: () => void;
  /** The page's global object. */
  page: Record<string, unknown>;
};

/** A worker of the page's: the script again, in a context with no document. */
type FakeWorker = {
  /** Hand the page what it has said so far. */
  start: () => void;
  /** Do what it was sent, and hand the page that. */
  run: () => void;
  fail: () => void;
  stopped: boolean;
};

function boot(has: Workers = "none"): Harness {
  let painted: Uint8ClampedArray | null = null;
  let pending: ((now: number) => void) | null = null;
  let handler: ((event: { data: unknown }) => void) | null = null;
  let clock = 1000;
  const posted: Posted[] = [];
  const workers: FakeWorker[] = [];
  const timers: Array<() => void> = [];

  class PageWorker {
    onmessage?: (event: { data: unknown }) => void;
    onerror?: () => void;
    private readonly said: unknown[] = [];
    private readonly sent: unknown[] = [];
    private readonly entry: FakeWorker;
    constructor(source: string) {
      if (has === "are refused") throw new Error("SecurityError");
      const inside: Record<string, unknown> = {
        console,
        postMessage: (data: unknown) => this.said.push(data),
      };
      inside.globalThis = inside;
      vm.createContext(inside);
      if (has === "work") vm.runInContext(source, inside);
      this.entry = {
        stopped: false,
        start: () => {
          for (const data of this.said.splice(0)) if (!this.entry.stopped) this.onmessage?.({ data });
        },
        run: () => {
          const handle = inside.onmessage as ((event: { data: unknown }) => void) | undefined;
          for (const data of this.sent.splice(0)) handle?.({ data });
          this.entry.start();
        },
        fail: () => this.onerror?.(),
      };
      workers.push(this.entry);
    }
    postMessage(data: unknown) { this.sent.push(data); }
    terminate() { this.entry.stopped = true; }
  }

  const ctx = {
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img: { data: Uint8ClampedArray }) => { painted = img.data.slice(); },
    drawImage: () => {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  };
  const canvas = () => ({ width: 128, height: 64, getContext: () => ctx, toDataURL: () => "data:," });

  const sandbox: Record<string, unknown> = {
    document: { getElementById: canvas, createElement: canvas },
    parent: { postMessage: (m: Posted) => posted.push(m) },
    performance: { now: () => clock },
    requestAnimationFrame: (fn: (now: number) => void) => { pending = fn; return 1; },
    cancelAnimationFrame: () => { pending = null; },
    window: {
      addEventListener: (type: string, fn: (event: { data: unknown }) => void) => {
        if (type === "message") handler = fn;
      },
      setTimeout: (fn: () => void) => timers.push(fn),
    },
    console,
  };
  if (has !== "none") {
    Object.assign(sandbox.document as object, { currentScript: { textContent: script } });
    Object.assign(sandbox, {
      navigator: { hardwareConcurrency: 8 },
      Blob: class { constructor(readonly parts: string[]) {} },
      URL: { createObjectURL: (blob: { parts: string[] }) => blob.parts[0] },
      Worker: PageWorker,
    });
  }
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(script as string, sandbox);

  return {
    live: () => sandbox.__pfLive as Harness extends never ? never : { runtime: { params: Record<string, number> } },
    send: (data) => handler?.({ data }),
    frame: (ms) => { clock += ms; const fn = pending; pending = null; fn?.(clock); },
    asleep: () => pending === null,
    simSeconds: () => {
      if (!painted) return null;
      let lit = 0;
      for (let i = 0; i < painted.length; i += 4) if (painted[i] > 128) lit += 1;
      return Number((lit / 100).toFixed(2));
    },
    pixels: () => (painted ? Array.from(painted).join(",") : null),
    posted,
    workers,
    setWorkers: (kind) => { has = kind; },
    timeUp: () => { for (const fn of timers.splice(0)) fn(); },
    page: sandbox,
  };
}

/** Reports the dt it was handed, as one lit pixel per 10 ms. */
const PROBE = `
// @matrix 128x64
export function setup(p){ p.t = 0; p.turns = 0; }
export function update(dt, input, p){
  p.t += dt;
  if (input.knobDeltas && input.knobDeltas[0]) p.turns += 1;
}
export function draw(display, p, time){
  const lit = Math.round(p.t * 100);
  for (let i = 0; i < lit && i < 128*64; i++) display.setPixel(i % 128, (i/128)|0, 255,255,255);
}`;

const load = (s: Harness, running: boolean) =>
  s.send({
    type: "pf-load", code: PROBE, running,
    knobValues: [0.5, 0.5, 0.5, 0.5], knobRanges: [[0, 1], [0, 1], [0, 1], [0, 1]],
    knobWrap: [false, false, false, false], knobUnitsPerTurn: [1, 1, 1, 1],
  });

// ── A paused preview schedules nothing ──────────────────────────────────────
// The wall mounts one sandbox per nearby card. They used to re-arm rAF forever
// and bail out inside the callback — cheap per call, and thirteen documents
// holding a live animation callback sharing the budget with the one card the
// cursor is on.
{
  const s = boot();
  load(s, false);
  check("a paused load wakes once", s.asleep(), false);
  s.frame(16);
  check("…paints that frame", s.simSeconds() !== null, true);
  check("…then stops scheduling entirely", s.asleep(), true);
  s.frame(16);
  check("…and stays asleep", s.asleep(), true);

  s.send({ type: "pf-run", running: true });
  check("running wakes it", s.asleep(), false);
  s.frame(16);
  check("…and it keeps itself going", s.asleep(), false);

  s.send({ type: "pf-run", running: false });
  s.frame(16);
  check("pausing settles, then sleeps", s.asleep(), true);

  s.send({ type: "pf-knobs", values: [0.7, 0.5, 0.5, 0.5], ranges: [[0, 1], [0, 1], [0, 1], [0, 1]] });
  check("a knob turn wakes a paused preview", s.asleep(), false);
  s.frame(16);
  check("…for exactly one repaint", s.asleep(), true);
}

// ── Wall-clock time reaches the pattern at any frame rate ───────────────────
// Before the catch-up stepping these read 3.00 / 3.00 / 3.00 / 2.25 / 1.50 /
// 0.90 — i.e. below 20fps the pattern ran in slow motion, proportionally.
for (const [label, frameMs, frames] of [
  ["60fps", 16.667, 180],
  ["30fps", 33.333, 90],
  ["20fps", 50, 60],
  ["15fps", 66.667, 45],
  ["10fps", 100, 30],
  ["6fps", 166.667, 18],
] as const) {
  const s = boot();
  load(s, true);
  s.frame(0); // the wake frame carries no elapsed time
  for (let i = 0; i < frames; i += 1) s.frame(frameMs);
  check(`${label}: 3s of wall clock is 3s of simulation`, s.simSeconds(), 3);
}

// ── …but a genuine stall is dropped, never fast-forwarded ───────────────────
{
  const s = boot();
  load(s, true);
  s.frame(0);
  s.frame(60_000); // a minute in a background tab
  check("a 60s stall advances at most MAX_CATCHUP", s.simSeconds(), 0.25);
}

// ── A knob turn is one event, not one per catch-up step ─────────────────────
{
  const s = boot();
  load(s, true);
  s.frame(0);
  s.send({ type: "pf-knobs", values: [0.9, 0.5, 0.5, 0.5], ranges: [[0, 1], [0, 1], [0, 1], [0, 1]] });
  s.frame(250); // 250ms behind — five catch-up steps in the one frame
  check("a knob turn is seen once, not once per substep", s.live().runtime.params.turns, 1);
}

// ── The still path is untouched, and never runs the live clock ──────────────
// Thumbnails step at a fixed 1/fps with no clamp. A still must also not wake
// the animation loop: every card's still is drawn by the same page, and one
// that left a frame scheduled would keep it busy for good.
{
  const s = boot();
  load(s, false);
  s.frame(16);                       // settle the paused load, then sleep
  check("paused before the still", s.asleep(), true);

  s.send({
    type: "pf-still", id: "x", code: PROBE,
    knobValues: [0.5, 0.5, 0.5, 0.5], knobRanges: [[0, 1], [0, 1], [0, 1], [0, 1]],
    seconds: 0.9, fps: 15,
  });
  const result = s.posted.find((m) => m.type === "pf-still-result");
  check("a still comes back", result?.ok, true);
  check("…carrying an image", typeof result?.dataUrl === "string", true);
  check("…and schedules no frame of its own", s.asleep(), true);
}

// ── A still and the view that takes over from it are one run ─────────────────
// Slack Water scatters itself with Math.random() and sets only the pixels it
// lights. Its card showed the still's river through the gaps of the live one:
// two loads, two scatters. The page now sends its still's length with the
// load, and the first live frame has to be the still, pixel for pixel.
{
  const SCATTER = `
// @matrix 128x64
const first = Math.random();
export function setup(p){ p.at = [first]; for (let i = 0; i < 40; i++) p.at.push(Math.random()); }
export function update(dt, input, p){ p.at = p.at.map((v) => (v + dt * 0.3 + Math.random() * 0.02) % 1); }
export function draw(display, p, time){
  p.at.forEach((v, i) => display.setPixel(Math.floor(v * 128), i, 255, Math.floor(time * 100), 0));
}`;
  const knobs = {
    knobValues: [0.5, 0.5, 0.5, 0.5], knobRanges: [[0, 1], [0, 1], [0, 1], [0, 1]],
    knobWrap: [false, false, false, false], knobUnitsPerTurn: [1, 1, 1, 1],
  };
  const STILL = { seconds: 0.9, fps: 15 };
  const still = boot();
  still.send({ type: "pf-still", id: "x", code: SCATTER, ...knobs, ...STILL });
  const picture = still.pixels();

  const s = boot();
  s.send({ type: "pf-load", code: SCATTER, running: false, still: STILL, ...knobs });
  const blank = s.pixels();
  s.frame(16);
  check("a view waiting behind its still draws nothing", s.pixels() === blank, true);
  check("…and sleeps", s.asleep(), true);
  s.send({ type: "pf-knobs", values: knobs.knobValues, ranges: knobs.knobRanges });
  s.frame(16);
  check("…through a knob message too", s.pixels() === blank && s.asleep(), true);
  check("…and has not said it is live", s.posted.some((m) => m.type === "pf-live"), false);

  s.send({ type: "pf-run", running: true });
  s.frame(16);
  check("its first live frame is the still", s.pixels() === picture, true);
  check("…and says so once", s.posted.filter((m) => m.type === "pf-live").length, 1);
  s.frame(16);
  check("the next frame moves on from it", s.pixels() === picture, false);
  s.send({ type: "pf-run", running: false });
  s.frame(16);
  const stopped = s.pixels();
  s.send({ type: "pf-run", running: true });
  s.frame(0);
  check("stopped and started, it goes on from where it stopped", s.pixels() === picture, false);
  check("…with its last frame left up in between", stopped === picture || stopped === null, false);

  // A pattern's own page has no still, and there every visit is a new run.
  const page = () => {
    const own = boot();
    own.send({ type: "pf-load", code: SCATTER, running: true, ...knobs });
    own.frame(0);
    own.frame(16);
    return own.pixels();
  };
  check("a page with no still runs its own scatter", page() === page(), false);
}

// ── Stills are drawn in workers, several at once ────────────────────────────
// One after another on the page's thread, a heavy pattern held up every card
// after it.
{
  const ask = (s: Harness, id: string, code = PROBE) =>
    s.send({
      type: "pf-still", id, code, seconds: 0.9, fps: 15,
      knobValues: [0.5, 0.5, 0.5, 0.5], knobRanges: [[0, 1], [0, 1], [0, 1], [0, 1]],
    });
  const answers = (s: Harness) =>
    s.posted.filter((m) => m.type === "pf-still-result").map((m) => `${m.id}:${m.ok}`).join(" ");
  const ready = (s: Harness) => s.posted.filter((m) => m.type === "pf-ready").map((m) => m.stills);

  const alone = boot();
  ask(alone, "a");
  check("with no workers it draws on its own thread", [answers(alone), ready(alone)], ["a:true", [undefined]]);

  const s = boot("work");
  ask(s, "a");
  check("the parent is not told of several before a worker starts", ready(s), [undefined]);
  s.workers[0].start();
  check("…and then it is half the processor's threads", ready(s), [undefined, 4]);
  ask(s, "b");
  check("two are under way at once", [s.workers.length, answers(s)], [2, ""]);
  s.workers[1].run();
  s.workers[0].run();
  check("…and come back as each is done", answers(s), "b:true a:true");
  check("…their workers gone", s.workers.every((w) => w.stopped), true);
  check("a worker's still is the page's own, pixel for pixel", s.pixels() === alone.pixels(), true);

  const RUDE = `globalThis.leaked = 1; export function draw(){ throw new Error("mine"); }`;
  ask(s, "c", RUDE);
  s.workers[2].run();
  check("a pattern that throws is an answer", answers(s).endsWith("c:false"), true);
  check("…with its own message", s.posted.at(-1)?.error?.includes("mine"), true);
  check("…and never touched the page", "leaked" in s.page, false);

  ask(s, "stuck");
  ask(s, "d");
  s.send({ type: "pf-still-stop", id: "stuck" });
  s.workers[4].run();
  check("one can be stopped alone", [s.workers[3].stopped, answers(s).endsWith("c:false d:true")], [true, true]);

  ask(s, "e");
  s.workers[5].fail();
  check("a worker that dies later is one failed still", answers(s).endsWith("e:false"), true);
  s.setWorkers("are refused");
  ask(s, "f", RUDE);
  check("so is one there was no memory for", answers(s).endsWith("f:false"), true);
  check("…and its pattern does not run on the page", "leaked" in s.page, false);
  s.timeUp();
  check("the limit on starting means nothing by then", ready(s), [undefined, 4]);

  // Nobody has opened this in Safari yet. A browser that starts no worker in a
  // sandboxed page gets its stills the way every browser did, one after another.
  for (const [how, kind, happens] of [
    ["never starts", "say nothing", (h: Harness) => { h.workers[0].run(); h.timeUp(); }],
    ["is refused", "are refused", () => {}],
    ["fails to load", "fail", (h: Harness) => h.workers[0].fail()],
  ] as const) {
    const h = boot(kind);
    ask(h, "a");
    if (kind === "say nothing") check("a worker that says nothing is waited for", answers(h), "");
    happens(h);
    const asked = h.workers.length;
    ask(h, "b");
    check(`where the first worker ${how}, the page draws`, answers(h), "a:true b:true");
    check("…one at a time, and asks for no more workers", [ready(h), h.workers.length], [[undefined], asked]);
  }
}

// ── A fine knob range reads as the Lab reads it ─────────────────────────────
// The page divided by no less than 0.001 where the Lab divides by 0.0001, so a
// 0.0001..0.0004 knob in the middle of its range reached the pattern as 0.15.
{
  const s = boot();
  s.send({
    type: "pf-load", running: true,
    code: `
// @matrix 128x64
export function update(dt, input, p){ p.n0 = input.knobNormalized[0]; p.n1 = input.knobNormalized[1]; }
export function draw(display, p, time){}`,
    knobValues: [0.00025, 0.0015, 0.5, 0.5], knobRanges: [[0.0001, 0.0004], [0.001, 0.002], [0, 1], [0, 1]],
    knobWrap: [false, false, false, false], knobUnitsPerTurn: [1, 1, 1, 1],
  });
  s.frame(0);
  s.frame(16);
  const params = s.live().runtime.params;
  check("the middle of 0.0001..0.0004 reaches the pattern as 0.5", Number(params.n0?.toFixed(9)), 0.5);
  check("the middle of 0.001..0.002 reaches the pattern as 0.5", Number(params.n1?.toFixed(9)), 0.5);
}

console.log(failures === 0 ? "\nAll sandbox checks passed." : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
