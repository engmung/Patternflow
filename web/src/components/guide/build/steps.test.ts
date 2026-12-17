import { describe, expect, it } from "vitest";
import { BUILD_COPY } from "../copy/build";
import { placeAnchor } from "../pages";
import { BEATS } from "../stage/build/beats";
import { buildSteps, position } from "./steps";

describe.each(["en", "ko"] as const)("Build links (%s)", (lang) => {
  const steps = buildSteps(BUILD_COPY[lang]);

  it("puts each step at its place on the 3D timeline", () => {
    expect(steps.map((s) => s.anchor)).toEqual(BEATS.slice(1, -1).map(([id]) => id));
  });

  it("keeps the chapter and step when switching languages or opening an old link", () => {
    steps.forEach(({ scene, index }, i) => {
      expect(position(steps, placeAnchor(scene, index, true))).toBe(i + 1);
      expect(position(steps, placeAnchor(scene, index, false))).toBe(i + 1 - index);
    });
  });

  it("opens the right end of the guide", () => {
    expect(position(steps, "#next")).toBe(steps.length + 1);
    for (const hash of ["", "#top", "#wire-3", "#solder-0", "#%"]) expect(position(steps, hash)).toBe(0);
  });
});
