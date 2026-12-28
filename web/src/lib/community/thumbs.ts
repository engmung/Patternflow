"use client";

import { knobSetupFromCode } from "./knobs";
import { PATTERN_SANDBOX_URL } from "./sandboxUrl";

// Feed thumbnails: one sandboxed iframe nobody sees renders the stills, as many
// at a time as it says it can (a worker each, src/sandbox/sandbox.ts).
// Supports custom knob values so card thumbnails retain user-modified states.
//
// Both the queue and the cache are module-scoped on purpose (the iframe lives
// outside React, so it survives the feed's remounts and a back navigation
// reuses every still it already made), which is exactly why both are bounded:
// a request can be withdrawn while it is still waiting (a card scrolled away,
// a knob turned again before its still was drawn), and the cache forgets its
// oldest entries past a cap. Without either, a few seconds of wheel-scrolling
// on one card queued a hundred renders at five seconds' timeout each — every
// other card sat at "rendering…" and the backlog outlived the page.

export type StillResult = { ok: boolean; dataUrl?: string; error?: string };

type Job = {
  id: string;
  key: string;
  code: string;
  customKnobValues?: number[];
  resolve: (result: StillResult) => void;
};

/**
 * How far into a pattern its still is taken. SandboxPreview sends the same
 * numbers with a live view that takes over from a still, so the two are one
 * run of the pattern.
 *
 * Not frame zero. A still at t=0 is the pattern before anything has happened
 * in it (particles unspawned, trails empty, most of the screen dark), so the
 * card advertised a picture the pattern never shows. Thirteen steps are enough
 * for a pattern to become itself and few enough to stay cheap.
 *
 * It was 0.9 until b3419cd changed it to 0.0 inside a large unrelated commit
 * that never mentions thumbnails.
 */
export const STILL = { seconds: 0.9, fps: 15 } as const;

/** For one still drawn alone. Several at once share the processor, and get as many times this. */
const STILL_TIMEOUT_MS = 5000;
/** Stills kept: a 128×64 PNG is a few KB, so this is a few hundred KB at most. */
const CACHE_MAX = 400;

const cache = new Map<string, Promise<StillResult>>();
const queue: Job[] = [];
/** The jobs the frame is drawing now, each with its own time limit. */
const active = new Map<string, { job: Job; timeout: number }>();
let frame: HTMLIFrameElement | null = null;
let frameReady = false;
/** How many stills the frame draws at once: one, until a worker has started in it. */
let lanes = 1;
let jobCounter = 0;

function handleMessage(event: MessageEvent) {
  if (!frame || event.source !== frame.contentWindow) return;
  const msg = event.data as {
    type?: string;
    stills?: number;
    id?: string;
    ok?: boolean;
    dataUrl?: string;
    error?: string;
  };
  if (!msg || typeof msg.type !== "string") return;

  if (msg.type === "pf-ready") {
    frameReady = true;
    lanes = msg.stills ?? 1;
    pump();
    return;
  }
  const running = msg.type === "pf-still-result" ? active.get(msg.id ?? "") : undefined;
  if (running) {
    window.clearTimeout(running.timeout);
    active.delete(running.job.id);
    running.job.resolve(
      msg.ok
        ? { ok: true, dataUrl: msg.dataUrl }
        : { ok: false, error: msg.error ?? "Render failed." },
    );
    pump();
  }
}

// Clear, and still "on screen" to the browser. It was visibility:hidden until
// 29 December 2026. Chrome keeps sandboxed frames in a process of their own and
// runs a process with nothing visible in it at background priority. The wall
// has live previews in that process, so nobody noticed there. The decks page
// has none: its 65 stills took 40 seconds, and 3 with the frame like this.
const FRAME_STYLE =
  "position:fixed;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;";

function ensureFrame() {
  if (frame) return;
  frameReady = false;
  const element = document.createElement("iframe");
  element.setAttribute("sandbox", "allow-scripts");
  element.src = PATTERN_SANDBOX_URL;
  element.style.cssText = FRAME_STYLE;
  element.setAttribute("aria-hidden", "true");
  element.tabIndex = -1;
  document.body.appendChild(element);
  frame = element;
  window.addEventListener("message", handleMessage);
}

function destroyFrame() {
  window.removeEventListener("message", handleMessage);
  frame?.remove();
  frame = null;
  frameReady = false;
}

function pump() {
  if (queue.length === 0) return;
  ensureFrame();
  if (!frameReady) return; // pf-ready will re-pump
  while (active.size < lanes) {
    const job = queue.shift();
    if (!job) return;
    send(job);
  }
}

function send(job: Job) {
  const setup = knobSetupFromCode(job.code);
  const knobValues = job.customKnobValues ?? setup.values;

  frame?.contentWindow?.postMessage(
    {
      type: "pf-still",
      id: job.id,
      code: job.code,
      knobValues,
      knobRanges: setup.ranges,
      ...STILL,
    },
    "*",
  );

  const timeout = window.setTimeout(() => {
    active.delete(job.id);
    // A worker is stopped alone. A pattern looping on the frame's own thread
    // never lets it read a message, so there the frame goes.
    if (lanes > 1) frame?.contentWindow?.postMessage({ type: "pf-still-stop", id: job.id }, "*");
    else destroyFrame();
    job.resolve({ ok: false, error: "Pattern timed out." });
    pump();
  }, STILL_TIMEOUT_MS * lanes);
  active.set(job.id, { job, timeout });
}

function remember(key: string, promise: Promise<StillResult>) {
  // Re-inserting moves the key to the end, so eviction is oldest-first.
  cache.delete(key);
  cache.set(key, promise);
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/**
 * Render a thumbnail for pattern code (optionally with custom knob values).
 *
 * Pass an AbortSignal to withdraw the request: a job that has not reached the
 * iframe yet leaves the queue and resolves `{ ok: false }` at once (and is
 * forgotten, so asking again later renders it fresh). A job already rendering
 * finishes, and its still is kept.
 */
export function renderPatternThumb(
  code: string,
  customKnobValues?: number[],
  signal?: AbortSignal,
): Promise<StillResult> {
  const cacheKey = customKnobValues ? `${code}::${customKnobValues.join(",")}` : code;
  const cached = cache.get(cacheKey);
  if (cached) {
    remember(cacheKey, cached);
    return cached;
  }
  if (signal?.aborted) return Promise.resolve({ ok: false, error: "Cancelled." });

  const promise = new Promise<StillResult>((resolve) => {
    const job: Job = { id: `still-${++jobCounter}`, key: cacheKey, code, customKnobValues, resolve };
    queue.push(job);
    signal?.addEventListener(
      "abort",
      () => {
        const index = queue.indexOf(job);
        if (index < 0) return; // already rendering (or done) — let it finish
        queue.splice(index, 1);
        if (cache.get(cacheKey) === promise) cache.delete(cacheKey);
        resolve({ ok: false, error: "Cancelled." });
      },
      { once: true },
    );
    pump();
  });
  remember(cacheKey, promise);
  return promise;
}
