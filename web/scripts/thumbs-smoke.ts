// Smoke test for the feed's thumbnail queue (src/lib/community/thumbs.ts):
// one sandbox iframe nobody sees, as many jobs at a time as it says it draws,
// results cached. Fakes the iframe with a stub that answers every `pf-still`
// after a tick, so the queue discipline can be checked without a browser: jobs
// run in order, a withdrawn (aborted) job never reaches the iframe and is
// forgotten so it can be asked for again, a job already rendering finishes, the
// cache forgets its oldest entries past the cap, and a pattern that never
// finishes holds up nobody but itself. Run: npx tsx scripts/thumbs-smoke.ts

export {};

type Listener = (event: { source: unknown; data: unknown }) => void;

const listeners: Listener[] = [];
const rendered: string[] = [];
const stopped: string[] = [];
const frameStyles: string[] = [];
const framesMade = () => frameStyles.length;
let inFlight = 0;
let mostInFlight = 0;
let frameWindow: { postMessage: (msg: Record<string, unknown>) => void } | null = null;
/** What the frame says it draws at once. */
let stills: number | undefined;

function fromFrame(data: Record<string, unknown>, source: unknown = frameWindow) {
  for (const listener of [...listeners]) listener({ source, data });
}

function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

// ── minimal browser stubs the module touches ──
const fakeWindow = {
  addEventListener: (_type: string, listener: Listener) => listeners.push(listener),
  removeEventListener: (_type: string, listener: Listener) => {
    const index = listeners.indexOf(listener);
    if (index >= 0) listeners.splice(index, 1);
  },
  // The five seconds a still may take are a tenth of one here.
  setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms / 50) as unknown as number,
  clearTimeout: (id: number) => clearTimeout(id as unknown as NodeJS.Timeout),
};
const fakeDocument = {
  createElement: () => {
    const element = {
      style: { cssText: "" },
      tabIndex: 0,
      src: "",
      setAttribute() {},
      remove() {},
      contentWindow: {
        postMessage: (msg: Record<string, unknown>) => {
          if (msg.type === "pf-still-stop") {
            stopped.push(String(msg.id));
            inFlight -= 1;
            return;
          }
          // The "sandbox" renders: answer on the next tick, like a real frame.
          rendered.push(String(msg.id));
          inFlight += 1;
          mostInFlight = Math.max(mostInFlight, inFlight);
          if (String(msg.code).startsWith("stuck")) return;
          setTimeout(() => {
            inFlight -= 1;
            fromFrame({ type: "pf-still-result", id: msg.id, ok: true, dataUrl: `data:${msg.id}` }, element.contentWindow);
          }, 5);
        },
      },
    };
    frameWindow = element.contentWindow;
    return element;
  },
  body: {
    appendChild: (element: { style: { cssText: string } }) => {
      frameStyles.push(element.style.cssText);
      inFlight = 0;
      // The real frame announces itself once its document has booted.
      setTimeout(() => fromFrame({ type: "pf-ready", stills }), 5);
    },
  },
};
Object.assign(globalThis, { window: fakeWindow, document: fakeDocument });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const { renderPatternThumb } = await import("../src/lib/community/thumbs");

  // 1. Three jobs, in order, each answered.
  const a = renderPatternThumb("code-a");
  const b = renderPatternThumb("code-b");
  const c = renderPatternThumb("code-c", [0.1, 0.2, 0.3, 0.4]);
  const [ra, rb, rc] = await Promise.all([a, b, c]);
  if (!ra.ok || !rb.ok || !rc.ok) fail("all three stills should render");
  if (rendered.join(",") !== "still-1,still-2,still-3") fail(`render order: ${rendered.join(",")}`);
  if ((await renderPatternThumb("code-a")) !== ra) fail("a repeat request is served from the cache");
  if (mostInFlight !== 1) fail(`a frame that says nothing about it gets one at a time, got ${mostInFlight}`);
  console.log("  ok  sequential rendering + cache hit");

  // Chrome runs the frame's process at background priority once nothing in it
  // is on screen, and the decks page's 65 stills took 40 seconds instead of 3.
  if (/visibility:\s*hidden|display:\s*none|(?:^|;)\s*(?:width|height):\s*0/.test(frameStyles[0])) {
    fail(`the frame must stay on screen for the browser: ${frameStyles[0]}`);
  }
  console.log("  ok  the frame is clear, not hidden");

  // 2. A withdrawn job never reaches the iframe, resolves at once, and is not cached.
  rendered.length = 0;
  const controller = new AbortController();
  const slow = renderPatternThumb("code-slow");
  const withdrawn = renderPatternThumb("code-withdrawn", undefined, controller.signal);
  controller.abort();
  const rw = await withdrawn;
  if (rw.ok || rw.error !== "Cancelled.") fail(`withdrawn job should resolve cancelled, got ${JSON.stringify(rw)}`);
  await slow;
  await wait(20);
  if (rendered.includes("still-5")) fail("a withdrawn job must not reach the iframe");
  const again = await renderPatternThumb("code-withdrawn");
  if (!again.ok) fail("asking again after a withdrawal renders fresh");
  console.log("  ok  withdrawal leaves the queue, re-request renders");

  // 3. Aborting the job that is already rendering lets it finish (and stay cached).
  rendered.length = 0;
  const active = new AbortController();
  const running = renderPatternThumb("code-running", undefined, active.signal);
  await wait(1); // past pump(): it is the active job now
  active.abort();
  const rr = await running;
  if (!rr.ok) fail("an in-flight job finishes despite a late abort");
  if ((await renderPatternThumb("code-running")) !== rr) fail("its result stays cached");
  console.log("  ok  late abort does not disturb the active job");

  // 4. The cache forgets its oldest entries past the cap.
  const first = renderPatternThumb("evict-0");
  for (let index = 1; index <= 420; index++) renderPatternThumb(`evict-${index}`);
  await wait(420 * 6 + 200);
  if ((await renderPatternThumb("evict-0")) === (await first)) fail("the oldest entry should have been evicted");
  if ((await renderPatternThumb("evict-420")) !== (await renderPatternThumb("evict-420"))) fail("a recent entry is still cached");
  console.log("  ok  cache bounded");

  // 5. A frame that draws three at once gets three, and no more.
  mostInFlight = 0;
  stills = 3;
  fromFrame({ type: "pf-ready", stills });
  const five = await Promise.all([1, 2, 3, 4, 5].map((n) => renderPatternThumb(`three-${n}`)));
  if (!five.every((still) => still.ok)) fail("all five stills should render");
  if (mostInFlight !== 3) fail(`three at once, got ${mostInFlight}`);
  console.log("  ok  as many at a time as the frame draws");

  // 6. A pattern that never finishes is stopped alone, and the rest go on past it.
  rendered.length = 0;
  let stuckDone = false;
  const asked = Date.now();
  const stuck = renderPatternThumb("stuck-1").then((still) => {
    stuckDone = true;
    return still;
  });
  const past = await Promise.all([1, 2, 3, 4].map((n) => renderPatternThumb(`past-${n}`)));
  if (!past.every((still) => still.ok) || stuckDone) fail("the others finish while one is stuck");
  const timedOut = await stuck;
  if (timedOut.ok || timedOut.error !== "Pattern timed out.") fail(`a stuck job times out, got ${JSON.stringify(timedOut)}`);
  // Three share the processor, so each has three times what one alone has.
  if (Date.now() - asked < 290) fail(`a still among three has its share of time, got ${Date.now() - asked} ms`);
  if (stopped.join(",") !== rendered[0]) fail(`only the stuck one is stopped: ${stopped.join(",")}`);
  if (framesMade() !== 1) fail("the frame stays when one of several is stuck");
  console.log("  ok  a stuck pattern holds up nobody else");

  // 7. On the frame's own thread it cannot be stopped, so the frame is replaced.
  stills = undefined;
  fromFrame({ type: "pf-ready" });
  const hung = renderPatternThumb("stuck-2");
  const after = renderPatternThumb("after-the-hang");
  if ((await hung).ok) fail("a hung job times out");
  if (!(await after).ok) fail("the next one renders in a new frame");
  if (framesMade() !== 2) fail(`a hung frame is replaced once, got ${framesMade() - 1}`);
  console.log("  ok  a hung frame is replaced");

  console.log("thumbs-smoke: OK");
}

void main();
