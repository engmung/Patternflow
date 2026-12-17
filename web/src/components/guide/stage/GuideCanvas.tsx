"use client";

/* eslint-disable react-hooks/immutability --
   The camera and the simulated board are imperative objects driven from the
   frame loop; that is their API and it never feeds back into React. */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import Device from "./Device";
import Explode from "./Explode";
import Fx from "./Fx";
import { MicLabels, micFrame, type MicProjection } from "./MicLabels";
import StageHand from "./StageHand";
import { loadBench } from "./loadBench";
import { smoothDamp, type Damp } from "./damp";
import { explodeWanted, subscribeBuildApart } from "./explodeParts";
import { MODEL_OFFSET, MODEL_SCALE } from "./geometry";
import { hand } from "./hand";
import { HUB_VIEWS } from "./hubViews";
import { stageFocus } from "./look/focus";
import { settingsFor, useTier } from "./look/quality";
import { PanelAir, PanelLights, StageFloor } from "./look/StageLight";
import StagePost from "./look/StagePost";
import { setStageFiltering } from "./look/textures";
import { stageSlot } from "./viewport";
import { VIEWS } from "./views";
import { getSim, useGuideStore } from "../store";
import { playView, stepOf, type DemoAction } from "../scenes";
import { micReseatStep } from "../scenes/audio";
import { buildClock, kitState } from "../timing";
import { playMenuOpen } from "../ui/playPad";
import { beatIndex, beatStill } from "./build/beats";
import { buildView, detailFor } from "./build/details";
import { subscribeTouch } from "./build/touchState";
import { awayFraming, hubFraming, type Framing, type Free } from "../world/framing";

// The stage: one canvas behind the whole guide. It is mounted once, above
// the pages (world/GuideWorld, from app/guide/layout.tsx), and stays up while
// the reader goes between the hub, Build and Play, in either language: the
// board, the camera and the loaded models carry over, and what changes from
// page to page — the script (store.page), the framing (world/framing.ts) —
// is eased into. It never scrolls; the page scrolls over it and the Director
// below turns the scroll position into what the device does and where the
// camera stands. On Make, which has a desk instead, the device stands far
// back, the canvas fades (Guide.module.css) and the frame loop rests.

// The Build guide's bench, plates and assembly (build/BuildStage): loaded
// only on that page, after the device, which it takes over and adds to.
const BuildStage = lazy(loadBench);

function Director() {
  const last = useRef({ page: "", scene: "", step: -1, clock: 0, fired: new Set<number>() });

  useFrame((_, dt) => {
    const sim = getSim();
    const { scene, step, handsOn, page } = useGuideStore.getState();
    const s = stepOf(scene, step);
    const d = last.current;

    // Another page's opening is another step, though both are "opening", 0:
    // the board is put in the new page's state (the hub's is lit, Build's dark).
    if (d.page !== page || d.scene !== scene || d.step !== step) {
      d.page = page;
      d.scene = scene;
      d.step = step;
      d.clock = 0;
      d.fired.clear();
      sim.releaseAll();
      sim.setPack(s.pack);
      // The Audio guide's two (scenes.ts Step): said at every edge, so a
      // step that declares neither — all of Play, Build and the hub — has
      // the core firmware and no lanes, whatever the step before it had.
      sim.setEdition(s.edition ?? "core");
      sim.setLaneSource(s.lanes ?? null);
      if (!s.power) sim.setMode("off");
      else if (s.mode) sim.setMode(s.mode === "off" ? "run" : s.mode);
      else sim.setMode("run");
    }

    // The scripted demo: each action once per loop, paused while the reader
    // has the knobs.
    //
    // Its clock is the board's own: the simulator never takes more than a
    // tenth of a second in a frame (deviceSim tick), so on a slow frame — the
    // page still loading, on a link straight to a step — a clock run on real
    // time got ahead of it, and a scripted one-second hold came out shorter
    // than a long press. The board took it for a click and the rest of the
    // loop played against the wrong screen.
    //
    // On the Build guide a demo also waits for the build to get to its step:
    // the stage runs its timeline there from wherever it was, the panel dark
    // until the power bank goes in (BuildStage), and presses made meanwhile
    // went to a board that was off.
    const building = page === "build" && s.build !== undefined && Math.floor(buildClock.t) !== beatIndex(s.build);
    if (s.demo && !handsOn && !building) {
      const period = s.period ?? 4000;
      const before = d.clock;
      d.clock += Math.min(Math.max(dt, 0), 0.1) * 1000;
      if (Math.floor(before / period) !== Math.floor(d.clock / period)) d.fired.clear();
      const local = d.clock % period;
      s.demo.forEach((a: DemoAction, i) => {
        if (d.fired.has(i) || local < a.at) return;
        d.fired.add(i);
        if ("press" in a) sim.press(a.press);
        else if ("release" in a) sim.release(a.release);
        else if ("turn" in a) sim.turn(a.turn, a.detents);
        else if ("mode" in a) sim.setMode(a.mode);
      });
    }

    sim.tick(dt);
  });

  return null;
}

// ── the camera ──────────────────────────────────────────────────────────────
//
// Views are positions, but the camera never travels between them in a straight
// line: a straight line from the front to the back of the device goes through
// it, and for a few frames the whole screen was the inside of a white case.
// Instead it moves in spherical coordinates around the (moving) target —
// azimuth the short way round, elevation, distance — each on a critically
// damped spring, and it backs off while it swings so a big turn reads as a
// camera move rather than a cut.
//
// How far away it stands is worked out, not written down: each view names
// what must be on screen (views.ts), and the rig finds the distance at which
// that fits the part of the screen the copy leaves free — left of the card
// on a wide screen, above it on a narrow one — at this screen's aspect.
//
// And it leans toward the reader's hand: a few degrees round its subject to
// the side the mouse is on (hand.ts), so the device is a thing standing in
// front of you and not a film of one. It goes round what it is looking at,
// so nothing leaves the frame; it is eased in and out, never switched; and
// it is level again while the reader has a knob, for a finger, and for a
// reader who asked for less motion.

/** How far round its subject the camera leans with the mouse at the window's edge: the tangents of 3.2° across and 2° up. */
const LEAN_X = 0.056;
const LEAN_Y = 0.035;

function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// The device's box in world units; the camera keeps a margin from it.
const DEVICE_BOX = new THREE.Box3(new THREE.Vector3(-1.3, -1.7, -0.3), new THREE.Vector3(1.3, 1.75, 0.45));

/**
 * One row of the knobs' pills, px: a pill is 26 tall (Guide.module.css
 * .guide-knob-tag) and tags.ts stacks them 4 apart.
 */
const PILL_ROW = 30;

// On a wide screen the story leaves the left of the window free.
function freeArea(scene: string, step: number, w: number, h: number): Free {
  const art = document.querySelector<HTMLElement>(`[data-scene="${scene}"] [data-step="${step}"]`);
  if (!art) return { l: 24, r: w * 0.6, t: 64, b: h - 32 };
  const card = art.children.length === 1 ? (art.firstElementChild as HTMLElement) : art;
  const cardLeft = art.getBoundingClientRect().left + (card === art ? 0 : card.offsetLeft - art.offsetLeft);
  return { l: 24, r: THREE.MathUtils.clamp(cardLeft - 32, w * 0.35, w - 24), t: 64, b: h - 32 };
}

type FitTmp = { f: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3; p: THREE.Vector3; cam: THREE.Vector3 };

/**
 * The distance along `dir` from `target` at which every point of `frame`
 * projects inside ±hx, ±hy of the unshifted frustum (the fov is vertical).
 */
function fitDistance(
  target: THREE.Vector3,
  dir: THREE.Vector3,
  frame: THREE.Vector3[],
  tanHalf: number,
  aspect: number,
  hx: number,
  hy: number,
  t: FitTmp,
) {
  t.f.copy(dir).negate();
  t.r.crossVectors(t.f, THREE.Object3D.DEFAULT_UP).normalize();
  t.u.crossVectors(t.r, t.f);
  const fits = (d: number) => {
    t.cam.copy(dir).multiplyScalar(d).add(target);
    for (const q of frame) {
      t.p.subVectors(q, t.cam);
      const z = t.p.dot(t.f);
      if (z < 0.05) return false;
      if (Math.abs(t.p.dot(t.r)) > hx * z * tanHalf * aspect) return false;
      if (Math.abs(t.p.dot(t.u)) > hy * z * tanHalf) return false;
    }
    return true;
  };
  let lo = 0.2;
  let hi = 80;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

type RigState = {
  init: boolean;
  target: THREE.Vector3;
  r: number;
  az: number;
  el: number;
  vt: [Damp, Damp, Damp];
  vr: Damp;
  vaz: Damp;
  vel: Damp;
  ox: Damp;
  oy: Damp;
  offset: { x: number; y: number };
  framing: Framing;
  beat: number;
  freeKey: string;
  freeAge: number;
};

function CameraRig({ reducedMotion, mic }: { reducedMotion: boolean; mic: RefObject<MicProjection | null> }) {
  const { camera, size } = useThree();
  const st = useRef<RigState>({
    init: false,
    target: new THREE.Vector3(),
    r: 10,
    az: 0,
    el: 0,
    vt: [{ v: 0 }, { v: 0 }, { v: 0 }],
    vr: { v: 0 },
    vaz: { v: 0 },
    vel: { v: 0 },
    ox: { v: 0 },
    oy: { v: 0 },
    offset: { x: 0, y: 0 },
    framing: { free: { l: 0, r: 1, t: 0, b: 1 }, scale: 1 },
    beat: -1,
    freeKey: "",
    freeAge: 0,
  });
  // The lean: where it is, eased, and how much of it there is (0 while the reader has the knobs).
  const pointer = useRef({ sx: 0, sy: 0, w: 0 });
  const tmp = useMemo(
    () => ({
      d: new THREE.Vector3(),
      p: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      fit: { f: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), p: new THREE.Vector3(), cam: new THREE.Vector3() },
    }),
    [],
  );

  useFrame((state, rawDt) => {
    const { scene, step, narrow, handsOn, page, lang, hubTop } = useGuideStore.getState();
    const dt = Math.min(rawDt, page === "build" ? 0.1 : 1 / 20);
    const s = stepOf(scene, step);
    // The hub, with Build pointed at: the device is coming apart (Explode),
    // and the camera goes round to where its layers show.
    const apart = explodeWanted();
    // A DevKit view before the DevKit is out from behind the case (scrolling
    // back up into chapter one, say) would stare at empty air while the back
    // cover comes off; it watches from behind, as the chapter's first step
    // does, and follows the DevKit round once it clears the case's side.
    const devkitView = s.view === "esp" || s.view === "espMic" || s.view === "espPorts" || s.view === "espButtons";
    // "Back in. Power on.": while the DevKit goes back on its pins and the
    // cover slides shut, the camera watches that from behind — the order the
    // copy gives — and comes round to the front once the device is whole,
    // as the panel powers on (KitFx holds the power until then).
    // The Audio guide's microphone section puts it back the same way, on the
    // step where the board is whole and on again (scenes/audio.ts micReseatStep).
    const reassembling = ((scene === "flash" && step === 6) || micReseatStep(page, scene, step)) && !kitState.home;
    // A Build step with two places to look at on a narrow screen (scenes.ts
    // narrowLate): its second view from that far through its beat.
    const beat = beatIndex(s.build);
    const phase = buildClock.t - beat;
    const detail = useGuideStore.getState().buildDetail;
    const framed = buildView(s, narrow, phase, detail);
    const shot = page === "play" ? playView(framed, playMenuOpen()) : framed;
    const watchBack = !reducedMotion && ((devkitView && !kitState.out) || reassembling);
    const view = apart ? HUB_VIEWS.exploded : VIEWS[watchBack ? "back" : shot];
    const c = st.current;
    const cam = camera as THREE.PerspectiveCamera;
    const w = size.width;
    const h = size.height;

    // What the page leaves free (world/framing.ts): measured when the page,
    // the step or the screen changes, and now and then in case the card grew
    // (fonts, images). The hub's is above its choices; Make has no device,
    // and it stands far back there.
    const key = `${page}.${lang}.${scene}.${step}.${w}x${h}.${narrow ? 1 : 0}.${hubTop}`;
    if (key !== c.freeKey || ++c.freeAge > 45) {
      if (page === "build") {
        // The canvas already fits the space left for the model. Keep a row
        // at the top for the knob names when the whole panel is in view.
        const top = scene === "check" && step === 1 ? PILL_ROW : 4;
        c.framing = { free: { l: 4, r: w - 4, t: top, b: h - 4 }, scale: 0.65 };
      } else if (page === "hub") c.framing = hubFraming(w, h, hubTop, narrow);
      else if (page === "make") c.framing = awayFraming(w, h);
      else if (narrow) {
        // The canvas stops at the card. Reserve room above the knobs for
        // K2 and, with the editor's live values, another row for K1.
        const rows = s.lanes ? 2 : s.labels || s.focus != null ? 1 : 0;
        const top = Math.min(h * 0.35, 4 + rows * PILL_ROW);
        c.framing = { free: { l: 6, r: w - 6, t: top, b: h - 6 }, scale: 0.65 };
      } else c.framing = { free: freeArea(scene, step, w, h), scale: 1 };
      if (s.view === "espMic") c.framing.free = micFrame(c.framing.free);
      c.freeKey = key;
      c.freeAge = 0;
    }
    const { free, scale } = c.framing;

    // Where this step wants the camera, in spherical terms around its target.
    let wantAz = Math.atan2(view.dir.x, view.dir.z);
    const wantEl = Math.asin(THREE.MathUtils.clamp(view.dir.y, -1, 1));
    // Taken apart, it sways a little; whole, it turns.
    if (s.spin && !reducedMotion) wantAz += Math.sin(state.clock.elapsedTime * s.spin) * (apart ? 0.1 : 0.5);
    const cosWantEl = Math.cos(wantEl);
    tmp.d.set(Math.sin(wantAz) * cosWantEl, Math.sin(wantEl), Math.cos(wantAz) * cosWantEl);
    // Back off along that line until the view's frame fits the free area.
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const hx = ((free.r - free.l) / w) * view.fill;
    const hy = ((free.b - free.t) / h) * view.fill;
    const wantR = Math.max(view.minR * scale, fitDistance(view.target, tmp.d, view.frame, tanHalf, w / h, hx, hy, tmp.fit));

    // Map jumps go straight to the part being fitted. On the next or
    // previous button the camera still follows the work across the bench.
    const snap = reducedMotion || (page === "build" && (detail !== null || Math.abs(c.beat - beat) > 1));
    c.beat = beat;
    if (snap) {
      c.init = true;
      c.target.copy(view.target);
      c.r = wantR;
      c.az = wantAz;
      c.el = wantEl;
      c.offset.x = w / 2 - (free.l + free.r) / 2;
      c.offset.y = h / 2 - (free.t + free.b) / 2;
      c.vt[0].v = c.vt[1].v = c.vt[2].v = c.vr.v = c.vaz.v = c.vel.v = c.ox.v = c.oy.v = 0;
    } else if (!c.init) {
      // Arrive from a little further out and round, once, on load.
      c.init = true;
      c.target.copy(view.target);
      c.r = wantR * 1.25;
      c.az = wantAz + 0.35;
      c.el = wantEl + 0.08;
    }

    // Pull back promptly on a long press. The menu's idle timer is already running.
    const smooth = reducedMotion || shot !== framed ? 0.25 : handsOn ? 0.9 : page === "build" ? 0.32 : 0.62;
    c.target.x = smoothDamp(c.target.x, view.target.x, c.vt[0], smooth, dt);
    c.target.y = smoothDamp(c.target.y, view.target.y, c.vt[1], smooth, dt);
    c.target.z = smoothDamp(c.target.z, view.target.z, c.vt[2], smooth, dt);

    const dAz = wrapAngle(wantAz - c.az);
    c.az = smoothDamp(c.az, c.az + dAz, c.vaz, smooth * 1.1, dt);
    c.el = smoothDamp(c.el, wantEl, c.vel, smooth, dt);
    // Back off while swinging round: the further there is to turn, the wider the orbit.
    const swing = Math.min(Math.PI, Math.abs(dAz) + Math.abs(wantEl - c.el));
    // Close-ups (the DevKit, ~3 away) swing on at least a device-sized orbit,
    // or a turn round the case passes its side at arm's length.
    const bulge = reducedMotion ? 0 : swing * 0.32 * Math.max(wantR, 7);
    // Backing out (from the DevKit held up close to the whole device, say),
    // the orbit widens ahead of the target's move, so the camera never sweeps
    // past the case at arm's length on the way.
    const outward = wantR + bulge > c.r;
    c.r = smoothDamp(c.r, wantR + bulge, c.vr, outward ? smooth * 0.55 : smooth, dt);

    const cosEl = Math.cos(c.el);
    tmp.p.set(Math.sin(c.az) * cosEl, Math.sin(c.el), Math.cos(c.az) * cosEl).multiplyScalar(c.r).add(c.target);

    // The lean toward the hand (see the top of this section): round the
    // target, by the mouse's place in the window — level with the mouse gone
    // from the window, and eased out to nothing while the reader has a knob
    // (a turn is a circle drawn round the knob's place on screen).
    const pt = pointer.current;
    const follow = Math.min(1, dt * 2.4);
    pt.sx += ((hand.here ? hand.x : 0) - pt.sx) * follow;
    pt.sy += ((hand.here ? hand.y : 0) - pt.sy) * follow;
    if (reducedMotion) pt.w = 0;
    else pt.w += ((handsOn ? 0 : 1) - pt.w) * Math.min(1, dt * 5);
    tmp.d.subVectors(c.target, tmp.p).normalize();
    tmp.right.crossVectors(tmp.d, camera.up).normalize();
    tmp.up.crossVectors(tmp.right, tmp.d).normalize();
    tmp.p.addScaledVector(tmp.right, pt.sx * pt.w * c.r * LEAN_X).addScaledVector(tmp.up, -pt.sy * pt.w * c.r * LEAN_Y);

    // Never inside the device, whatever the springs are doing.
    const m = 0.35;
    const b = DEVICE_BOX;
    if (
      tmp.p.x > b.min.x - m && tmp.p.x < b.max.x + m &&
      tmp.p.y > b.min.y - m && tmp.p.y < b.max.y + m &&
      tmp.p.z > b.min.z - m && tmp.p.z < b.max.z + m
    ) {
      tmp.p.z = tmp.p.z >= 0 ? b.max.z + m : b.min.z - m;
    }

    camera.position.copy(tmp.p);
    camera.lookAt(c.target);
    // What the lens is on, for the depth of field (look/StagePost).
    stageFocus.target.copy(c.target);
    stageFocus.r = c.r;

    // Composition: the copy takes the right side on a wide screen and the
    // bottom on a narrow one, so the target moves to the middle of what it
    // leaves free — which is where the fit above assumed it would be.
    const wantX = w / 2 - (free.l + free.r) / 2;
    const wantY = h / 2 - (free.t + free.b) / 2;
    c.offset.x = smoothDamp(c.offset.x, wantX, c.ox, 0.5, dt);
    c.offset.y = smoothDamp(c.offset.y, wantY, c.oy, 0.5, dt);
    cam.setViewOffset(w, h, c.offset.x, c.offset.y, w, h);
    // Project this frame's part labels with the new view after a map jump.
    if (page === "build" || reducedMotion || mic.current) cam.updateMatrixWorld();
    mic.current?.(cam, w, h, kitState.presented);
  });

  return null;
}

// ── shaders before they are needed ─────────────────────────────────────────
//
// Much of the stage starts hidden: the USB-C cable and plug, the packets on
// it, the rings and tags, the flashing sweep, the stream and the Wi-Fi. three
// builds a material's shader the first time it draws it, and a first draw in
// the middle of a camera move (the cable arriving) froze the page for up to
// half a second. Once everything has loaded, every material in the scene is
// compiled — in the background where the browser can (compileAsync, parallel
// shader compile) — for the render target the frame is really drawn into:
// the effects composer's buffer, whose linear colour space is part of the
// shader.

function Warmup() {
  const { gl, scene, camera } = useThree();
  const done = useRef(0);
  useFrame(() => {
    // A couple of frames in, so the device has mounted and the lights are placed.
    if (done.current > 2) return;
    if (++done.current < 2) return;
    done.current = 3;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const prev = gl.getRenderTarget();
    gl.setRenderTarget(target);
    const finish = () => target.dispose();
    try {
      gl.compileAsync(scene, camera).then(finish, finish);
    } catch {
      finish();
    }
    gl.setRenderTarget(prev);
  });
  return null;
}

// ── light ───────────────────────────────────────────────────────────────────
//
// The room has two kinds of light. The studio's: a soft key from above right
// with a wide soft shadow, three rims and fills neutral enough that the white
// case stays white, and a set of light panels for anything glossy or metal to
// reflect (below). And the device's own: the LED panel is a light, and the
// colours of the pattern on it reach the knobs, the bench, the floor and the
// dark round it — look/StageLight.tsx (PanelLights, StageFloor, PanelAir),
// fed by what the panel is showing (look/panelGlow.ts).
//
// The panel's lights have no shadow, so they light whatever faces them,
// through anything. On the Build guide the panel's back stands open to a
// camera behind it (check-4, before the back goes on), and the ribs and band
// there glowed with the pattern's colour — a panel shining through itself.
// So on that page they go out as the camera comes round behind the panel's
// plane; what they are for is in front and not in those shots.

// The key light's shadow is drawn again only when what it falls from has
// moved. three draws it on every render of the scene: the casters into a
// map 512 to 2048 across, followed by an 8 or 16 sample blur over
// the whole map, both ways (VSM), while most of the time the reader is
// reading a card and nothing on the stage moves but the camera, which the
// map does not depend on. Before each frame's first render it takes down
// what the map does depend on (every mesh three would draw into it, VSM
// counting what receives a shadow too: where it is, its geometry, its
// material and the planes that cut it, and the light) and compares; the
// map is drawn when any of it has moved by more than a hair, or the map is
// new (a tier changed its size).

/** Closer than this to the last drawn, a number has not moved (world units, or a matrix's scale): far under a shadow map's texel. */
const SHADOW_STILL = 1e-5;

function useShadowOnChange(light: RefObject<THREE.DirectionalLight | null>, on: boolean) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const frame = useRef(0);
  useFrame(() => {
    frame.current++;
  });
  useEffect(() => {
    const l = light.current;
    if (!l || !on) return;
    const shadow = l.shadow;
    shadow.autoUpdate = false;
    shadow.needsUpdate = true;
    let seen = -1;
    let last = new Float64Array(0);
    let next = new Float64Array(8192);
    let n = 0;
    const put = (v: number) => {
      if (n === next.length) {
        const grown = new Float64Array(n * 2);
        grown.set(next);
        next = grown;
      }
      next[n++] = v;
    };
    const putMatrix = (e: ArrayLike<number>, at = 0) => {
      for (let i = 0; i < 16; i++) put(e[at + i]);
    };
    // A material is told apart by a number of its own (three's id is not in its types).
    const ids = new WeakMap<object, number>();
    let lastId = 0;
    const idOf = (x: object) => {
      let id = ids.get(x);
      if (id === undefined) {
        id = ++lastId;
        ids.set(x, id);
      }
      return id;
    };
    const putMaterial = (m: THREE.Material) => {
      put(idOf(m));
      put(m.version);
      put(m.visible ? 1 : 0);
      put(m.side);
      put(m.alphaTest);
      if (m.clipShadows && m.clippingPlanes) {
        for (const p of m.clippingPlanes) {
          put(p.normal.x);
          put(p.normal.y);
          put(p.normal.z);
          put(p.constant);
        }
      }
    };
    const take = (o: THREE.Object3D) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints)) return;
      if (!o.castShadow && !o.receiveShadow) return;
      put(o.id);
      put(o.castShadow ? 1 : 0);
      putMatrix(o.matrixWorld.elements);
      const g = mesh.geometry;
      put(g.id);
      const pos = g.attributes.position;
      put(pos ? ("isInterleavedBufferAttribute" in pos ? pos.data.version : pos.version) : -1);
      put(g.index?.version ?? -1);
      put(g.drawRange.start);
      put(g.drawRange.count);
      const inst = o as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        put(inst.count);
        const a = inst.instanceMatrix.array;
        for (let i = 0; i < inst.count * 16; i++) put(a[i]);
      }
      if (Array.isArray(mesh.material)) mesh.material.forEach(putMaterial);
      else if (mesh.material) putMaterial(mesh.material);
    };
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (...args) {
      before.apply(this, args);
      // Once a frame: the effects render the scene more than once in it.
      if (seen === frame.current) return;
      seen = frame.current;
      n = 0;
      putMatrix(l.matrixWorld.elements);
      putMatrix(l.target.matrixWorld.elements);
      put(shadow.mapSize.x);
      put(gl.localClippingEnabled ? 1 : 0);
      scene.traverseVisible(take);
      let moved = shadow.map === null || n !== last.length;
      for (let i = 0; !moved && i < n; i++) moved = Math.abs(next[i] - last[i]) > SHADOW_STILL;
      if (moved) {
        shadow.needsUpdate = true;
        last = next.slice(0, n);
      }
    };
    return () => {
      scene.onBeforeRender = before;
      shadow.autoUpdate = true;
    };
  }, [light, on, scene, gl]);
}

/** The key light. Its shadow map follows the quality tier: the old map is let go when the size changes. */
function KeyLight({ shadows, mapSize }: { shadows: boolean; mapSize: number }) {
  const light = useRef<THREE.DirectionalLight>(null);
  useShadowOnChange(light, shadows);
  const made = useRef(mapSize);
  useEffect(() => {
    const s = light.current?.shadow;
    if (!s || made.current === mapSize) return;
    made.current = mapSize;
    // Both of VSM's targets: three makes them again, at the new size, on the next frame.
    s.map?.dispose();
    s.map = null;
    s.mapPass?.dispose();
    s.mapPass = null;
  }, [mapSize]);
  return (
    <directionalLight
      ref={light}
      position={[3.5, 5, 6]}
      intensity={2.4}
      color="#fff7ee"
      castShadow={shadows}
      shadow-mapSize-width={mapSize}
      shadow-mapSize-height={mapSize}
      shadow-radius={9}
      shadow-blurSamples={mapSize === 512 ? 8 : 16}
      shadow-bias={-0.0006}
      shadow-camera-left={-4}
      shadow-camera-right={4}
      shadow-camera-top={4}
      shadow-camera-bottom={-4}
      shadow-camera-near={1}
      shadow-camera-far={20}
    />
  );
}

// ?gdebug=nobloom,noshadow,noenv,noao,nodof — for bisecting what a GPU objects to. (?gq=0|1|2 pins the quality tier: look/quality.ts.)
function debugFlags(): Set<string> {
  if (typeof window === "undefined") return new Set();
  return new Set((new URLSearchParams(window.location.search).get("gdebug") ?? "").split(",").filter(Boolean));
}

/** Make has the desk: how long the device takes to leave before the frame loop rests, ms (the canvas's fade is Guide.module.css's). */
const REST_AFTER_MS = 1400;

// A phone can rest while the reader solders. Keep drawing until the
// movement and the camera springs have stopped. A step, a replay or a
// highlight from the parts list can wake a resting canvas.
function BuildFrames({ reducedMotion, bench }: { reducedMotion: boolean; bench: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const size = useThree((s) => s.size);
  const quiet = useRef(0);
  useEffect(() => {
    const wake = () => {
      quiet.current = 0;
      invalidate();
    };
    wake();
    const guide = useGuideStore.subscribe(wake);
    const touch = subscribeTouch(wake);
    const opening = subscribeBuildApart(wake);
    const mouse = (e: PointerEvent) => {
      if (e.pointerType === "mouse") wake();
    };
    window.addEventListener("pointermove", mouse, { passive: true });
    return () => {
      guide();
      touch();
      opening();
      window.removeEventListener("pointermove", mouse);
    };
  }, [invalidate, size, reducedMotion, bench]);

  useFrame((_, dt) => {
    const { scene, step } = useGuideStore.getState();
    const s = stepOf(scene, step);
    const beat = beatIndex(s.build);
    // The phone's opening has no timeline until the first visit to a step.
    // Seating the DevKit, in turn, can outlast the timeline on a slow phone.
    const detail = useGuideStore.getState().buildDetail;
    const hold = detail ? detailFor(s.build)?.phase : undefined;
    const still = (!bench && scene === "opening") ||
      Math.abs(buildClock.t - (beat + (hold ?? (reducedMotion ? beatStill(beat) : 0.999)))) < 0.0001;
    const seating = s.build === "firmware-2" && !kitState.seated;
    if (!still || seating || s.power || (!reducedMotion && (s.spin || s.flashing))) quiet.current = 0;
    else quiet.current += Math.min(dt, 0.1);
    if (quiet.current < 2) invalidate();
  });
  return null;
}

export default function GuideCanvas() {
  const flags = debugFlags();
  const narrow = useGuideStore((s) => s.narrow);
  // The Build guide's stage: on with its guide, and off it until it has run
  // the build to the whole device and handed it back (store.buildLive).
  const building = useGuideStore((s) => s.page === "build" || s.buildLive);
  const phoneBuild = useGuideStore((s) => s.page === "build" && s.narrow);
  // Device and Explode can draw the opening alone. Once the bench has
  // taken over the model it stays mounted to give the device back.
  const opening = useGuideStore((s) => s.page === "build" && s.scene === "opening");
  const [bench, setBench] = useState(false);
  if (building && !bench && !(phoneBuild && opening)) setBench(true);
  // Make: the device has left. Once it has, nothing is drawn until it comes back.
  const away = useGuideStore((s) => s.page === "make");
  const [rested, setRested] = useState(false);
  useEffect(() => {
    if (!away) return;
    const timer = window.setTimeout(() => setRested(true), REST_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setRested(false);
    };
  }, [away]);
  const reducedMotion = useReducedMotion();
  // How much this machine draws (look/quality.ts): measured, and stepped down if its frames run long.
  const quality = settingsFor(useTier(), narrow, phoneBuild);
  const shadows = !flags.has("noshadow");

  const mic = useRef<MicProjection | null>(null);
  const canvas = (
    <Canvas
      camera={{ position: [4.2, 1.9, 11.6], fov: 26, near: 0.05, far: 100 }}
      // Knob events land on a small zone over the canvas. Both that zone
      // and the drawing can have an offset from the window.
      onCreated={({ gl, setEvents }) => {
        setStageFiltering(gl.getContext());
        setEvents({
          compute(event, state) {
            const { width, height, left, top } = stageSlot(useGuideStore.getState()) ? state.gl.domElement.getBoundingClientRect() : state.size;
            state.pointer.set(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
            state.raycaster.setFromCamera(state.pointer, state.camera);
          },
        });
      }}
      dpr={[1, quality.dpr]}
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
      flat
      frameloop={away && rested ? "never" : phoneBuild ? "demand" : "always"}
      shadows={shadows ? { type: THREE.VSMShadowMap } : false}
    >
      <ambientLight intensity={0.18} color="#fef6e8" />
      {/* Key: soft, from above right. VSM with a wide radius gives the knobs a
          contact shadow on the case instead of hard black cut-outs. */}
      <KeyLight shadows={shadows} mapSize={quality.shadow} />
      {/* Rims and a fill, neutral enough that the white case stays white. */}
      <directionalLight position={[-5, 2, -4]} intensity={0.9} color="#e2e8ff" />
      <directionalLight position={[4, -2, -5]} intensity={0.45} color="#ffe0d2" />
      <directionalLight position={[0, 3, -8]} intensity={0.7} color="#fff6ea" />
      {/* The device's own light: the panel's colours on what is near it. */}
      <PanelLights />
      {/* A studio made of light panels rather than a downloaded HDR: the
          preset environment lost the WebGL context on this scene (the landing
          page's copy of the same line does not), and panels read better on
          the white case anyway — soft key above, cool rim behind. The two
          strips are for what is glossy or metal — the solder mask, a screw's
          head, the DevKit's can: a long narrow light is what draws a
          highlight along an edge, and they are too small to change how
          bright the white case is. */}
      {!flags.has("noenv") && (
        <Environment resolution={narrow ? 128 : 256} frames={1}>
          <Lightformer form="rect" intensity={2} color="#fff4e6" position={[0, 5, 4]} scale={[8, 3, 1]} />
          <Lightformer form="rect" intensity={0.9} color="#e4ebff" position={[-6, 1, -3]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
          <Lightformer form="rect" intensity={0.5} color="#ffe2d6" position={[6, -1, -2]} rotation-y={-Math.PI / 2} scale={[5, 3, 1]} />
          <Lightformer form="rect" intensity={5} color="#fff8ee" position={[-4.5, 3.2, 5]} rotation-y={Math.PI / 4} scale={[0.35, 6, 1]} />
          <Lightformer form="rect" intensity={3} color="#eef2ff" position={[5, 2.2, 4.5]} rotation-y={-Math.PI / 3.2} scale={[0.25, 5, 1]} />
        </Environment>
      )}
      <StageFloor />
      <Suspense fallback={null}>
        <group scale={MODEL_SCALE} position={MODEL_OFFSET}>
          <Device reducedMotion={reducedMotion} />
        </group>
        {/* Straight after the device: each frame it adds to where the device
            has put its parts (the hub's answer to Build). */}
        <Explode reducedMotion={reducedMotion} />
        {/* compileAsync traverses even the hidden printing plates on a
            phone. Let the visible materials compile on their first draw. */}
        {!phoneBuild && <Warmup />}
        {/* After the device, so each frame it moves the device's parts after
            the device has (it runs later in the frame loop). Its own
            boundary: the device stays on screen while it loads. */}
        {building && bench && (
          <Suspense fallback={null}>
            <BuildStage />
          </Suspense>
        )}
      </Suspense>
      {phoneBuild && <BuildFrames reducedMotion={reducedMotion} bench={bench} />}
      <Director />
      <Fx reducedMotion={reducedMotion} />
      <CameraRig reducedMotion={reducedMotion} mic={mic} />
      {/* The reader's mouse on the stage: the light it carries, and the hub's panel under it. After the rig, whose camera it reads. */}
      <StageHand reducedMotion={reducedMotion} />
      {/* The panel's veil in the dark round it, over everything else that is lit. */}
      <PanelAir />
      {!flags.has("nobloom") && <StagePost narrow={narrow} reducedMotion={reducedMotion} ao={!flags.has("noao")} dof={!flags.has("nodof")} />}
    </Canvas>
  );
  return (
    <>
      {canvas}
      <MicLabels projectRef={mic} />
    </>
  );
}
