import type { DeviceSim, SimSnapshot } from "@/lib/guide/deviceSim";
import { ENCODER_CLICKS_PER_TURN, LOGICAL_KNOB_WRAP, TURNS_PER_FULL_RANGE } from "@/lib/pattern/controls";

const travel = ENCODER_CLICKS_PER_TURN * TURNS_PER_FULL_RANGE;

// Origin's colour and frequency wrap. The very last detent there
// would turn the control all the way back to its starting point.
export function lastDetent(knob: number) {
  return travel - Number(LOGICAL_KNOB_WRAP[knob]);
}

export function detent(knob: number, { min, max, value }: ReturnType<DeviceSim["knobReadout"]>) {
  return Math.min(lastDetent(knob), Math.max(0, Math.round(travel * (value - min) / (max - min))));
}

type Panel = "opening" | "knobs";
type Update = (sim: DeviceSim, snap: SimSnapshot) => void;
const controls = new Map<Panel, Update>();
let menu = false;

export function playMenuOpen() {
  return menu;
}

export function bindControls(panel: Panel, update: Update) {
  controls.set(panel, update);
  return () => {
    if (controls.get(panel) === update) controls.delete(panel);
  };
}

// Reuse the stage's snapshot. No second animation loop, even when the
// controls and the knobs on the model are being used together.
export function syncPlayPad(sim: DeviceSim, snap: SimSnapshot, scene: string, step: number) {
  menu = snap.mode !== "run";
  if (scene === "opening" || (scene === "knobs" && step === 1)) controls.get(scene)?.(sim, snap);
}
