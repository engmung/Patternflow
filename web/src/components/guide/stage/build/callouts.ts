import * as THREE from "three";
import type { GuideLang } from "../../store";
import { MODEL_OFFSET, MODEL_SCALE } from "../geometry";
import { forgetPillSize, pillSize, type TagSide } from "../tags";
import css from "./Callouts.module.css";

type Label = [side: TagSide, en: string, ko?: string];
const labels = {
  sockets: ["left", "U1 · 2 × 22"],
  kit: ["right", "DevKit"],
  encoders: ["down", "SW1–SW4"],
  panel: ["up", "LED panel · back", "LED 패널 뒷면"],
  screws: ["down", "M4"],
  cable: ["up", "USB cable", "USB 케이블"],
  bank: ["left", "Power bank", "보조배터리"],
  iron: ["up", "Soldering iron", "인두기"],
  board: ["right", "PCB v3.9"],
  frame: ["left", "Frame", "프레임"],
  back: ["right", "Back", "뒤판"],
  knobs: ["down", "Black PLA × 4", "검정 PLA × 4"],
  joinFrame: ["right", "Glue · frame", "프레임 접합선"],
  joinBack: ["left", "Glue · back", "뒤판 접합선"],
  u1: ["left", "U1 · 1×22"],
  secondRow: ["right", "1×22"],
  joints: ["left", "44 pins", "다리 44개"],
  notch: ["right", "J1 · Notch", "J1 · 홈"],
  j4Down: ["left", "J4 ↓"],
  j3Up: ["right", "J3 ↑"],
  j1Pins: ["left", "J1 · 16"],
  j3Pins: ["left", "J3 · 2"],
  j4Pins: ["right", "J4 · 2"],
  plus: ["right", "+ Long lead", "+ 긴 다리"],
  minus: ["left", "Stripe −", "띠 −"],
  j4: ["left", "J4"],
  wrong: ["up", "✕"],
  pins: ["up", "Pins · printed side", "다리 · 글씨 있는 면"],
  bodies: ["up", "Bodies · plain side", "몸통 · 글씨 없는 면"],
  input: ["right", "IN ↑"],
  m4: ["right", "12 × M4"],
  hole: ["left", "Small hole", "작은 구멍"],
  j4p: ["right", "+5V"],
  j4m: ["left", "GND"],
  j3p: ["left", "+5V"],
  j3m: ["right", "GND"],
  feed: ["down", "J4 ↓"],
  out: ["up", "J3 ↑"],
  printed: ["left", "Printed side", "글씨 있는 면"],
  nuts: ["left", "Nut × 4", "너트 × 4"],
  ribbon: ["left", "J1"],
  panelPower: ["right", "4-pin", "4핀"],
  j3: ["left", "J3"],
  usb: ["left", "USB-C"],
  antenna: ["right", "Antenna", "안테나"],
  k2: ["up", "K2"],
  plug: ["right", "J4 lead", "J4 전원선"],
  cycle: ["right", "Unplug → plug in", "뺐다가 다시 꽂기"],
  edge: ["right", "① Right edge", "① 오른쪽부터"],
  slide: ["left", "② Back cover", "② 뒷면 덮개"],
  lid: ["right", "① Cover", "① 덮개"],
  last: ["right", "② Knobs × 4", "② 노브 × 4"],
} satisfies Record<string, Label>;

export type Callout = keyof typeof labels;
type Point = { x: number; y: number };
type Box = Point & { w: number; h: number };
const sides: TagSide[] = ["left", "right", "up", "down"];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// Prefer the side the part opens onto. A clamped label can land on its
// own screw or a neighbour. Try the other sides before covering either.
export function labelBox(anchor: Point, side: TagSide, w: number, h: number, width: number, height: number,
  placed: Box[], points: Point[]): Box {
  const arm = Math.min(58, Math.max(19, height * 0.12));
  const hw = w / 2, hh = h / 2;
  let score = Infinity;
  let x = 0, y = 0;
  for (const dir of [side, ...sides]) {
    const dx = dir === "left" ? -1 : dir === "right" ? 1 : 0;
    const dy = dir === "up" ? -1 : dir === "down" ? 1 : 0;
    for (const shift of [0, -1, 1, -2, 2]) {
      const cx = anchor.x + dx * (hw + arm) + (dy ? shift * (hw + 5) : 0);
      const cy = anchor.y + dy * (hh + arm) + (dx ? shift * (h + 5) : 0);
      const a = clamp(cx, hw + 7, width - hw - 7);
      const b = clamp(cy, hh + 7, height - hh - 7);
      let cost = Math.abs(cx - a) + Math.abs(cy - b) + Math.abs(shift) * 22 + (side === dir ? 0 : 45);
      if (cost >= score) continue;
      for (const p of points) if (Math.abs(a - p.x) < hw + 8 && Math.abs(b - p.y) < hh + 8) cost += 500;
      for (const p of placed) if (Math.abs(a - p.x) < hw + p.w / 2 + 4 && Math.abs(b - p.y) < hh + p.h / 2 + 4) cost += 1000;
      if (cost < score) {
        x = a;
        y = b;
        score = cost;
        if (score === 0) return { x, y, w, h };
      }
    }
  }
  return { x, y, w, h };
}

// The camera projects into the canvas's own rectangle. One DOM layer
// supplies the dots and leaders without a second WebGL draw or React root.
export function makeCallouts(host: HTMLElement, lang: GuideLang) {
  const layer = document.createElement("div");
  layer.className = css.layer;
  host.appendChild(layer);
  const active = new Map<Callout, { wrap: HTMLElement; pill: HTMLElement; line: HTMLElement }>();
  const projected = new THREE.Vector3();
  let lastWidth = 0, lastHeight = 0;
  function add(key: Callout) {
    const wrap = document.createElement("div");
    const pill = document.createElement("span");
    const line = document.createElement("i");
    const [, en, ko]: Label = labels[key];
    pill.textContent = lang === "ko" && ko ? ko : en;
    pill.className = css.pill;
    wrap.className = css.pin;
    wrap.dataset.part = key;
    wrap.append(line, pill);
    layer.appendChild(wrap);
    const el = { wrap, pill, line };
    active.set(key, el);
    return el;
  }

  function render(tags: Map<Callout, THREE.Vector3>, camera: THREE.Camera, { width, height }: { width: number; height: number }) {
    if (width !== lastWidth || height !== lastHeight) {
      for (const { pill } of active.values()) forgetPillSize(pill);
      lastWidth = width;
      lastHeight = height;
    }
    const points: (Point & { key: Callout })[] = [];
    for (const [key, p] of tags) {
      projected.copy(p).multiplyScalar(MODEL_SCALE).add(MODEL_OFFSET).project(camera);
      const x = (projected.x + 1) * width / 2;
      const y = (1 - projected.y) * height / 2;
      if (projected.z > 1 || x < 4 || x > width - 4 || y < 4 || y > height - 4) continue;
      points.push({ key, x, y });
      if (!active.has(key)) add(key);
    }
    for (const [key, el] of active) {
      if (!points.some((p) => p.key === key)) {
        el.wrap.remove();
        active.delete(key);
      }
    }
    const placed: Box[] = [];
    for (const p of points) {
      const { wrap, pill, line } = active.get(p.key)!;
      const { w, h } = pillSize(pill);
      const box = labelBox(p, labels[p.key][0], w, h, width, height, placed, points);
      placed.push(box);
      const dx = box.x - p.x, dy = box.y - p.y;
      wrap.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
      pill.style.transform = `translate(${(dx - w / 2).toFixed(1)}px,${(dy - h / 2).toFixed(1)}px)`;
      line.style.transform = `rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy)})`;
    }
  }
  return { layer, render };
}
