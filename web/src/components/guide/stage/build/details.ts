import type { Step, ViewName } from "../../scenes";
import type { BuildBeat } from "./beats";

// Hold the other side of a step even with motion off. Each pair of button
// labels names the view a tap will open, then the way back to the result.
type Detail = { phase: number; en: [string, string]; ko: [string, string] };
const joints: Detail = { phase: 0.9, en: ["Solder side", "Parts side"], ko: ["납땜 면", "부품 면"] };
const details: Partial<Record<BuildBeat, Detail>> = {
  "solder-1": joints,
  "solder-2": joints,
  "solder-3": { phase: 0.035, en: ["Holes", "C11"], ko: ["구멍 보기", "C11"] },
  "solder-4": { phase: 0.89, en: ["Pins", "Bodies"], ko: ["다리 보기", "몸통 보기"] },
  "case-3": { phase: 0.39, en: ["Cable hole", "J4"], ko: ["작은 구멍", "J4"] },
  "wire-2": { phase: 0.999, en: ["Cable path", "Terminals"], ko: ["배선 전체", "단자 보기"] },
};

export function detailFor(id: string | undefined) {
  return id ? details[id as BuildBeat] : undefined;
}

export function buildView(s: Step, narrow: boolean, phase: number, detail: boolean | null): ViewName {
  if (s.build === "wire-2") return detail || phase < 0.4 ? "wireBack" : "terminalsBack";
  if (s.build === "case-3" && detail) return "leadHole";
  if ((narrow || s.build === "case-3") && s.narrowLate && phase >= s.narrowLate.from && phase < 1) return s.narrowLate.view;
  return narrow && s.narrowView ? s.narrowView : s.view;
}
