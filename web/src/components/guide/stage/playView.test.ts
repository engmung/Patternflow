import { expect, it } from "vitest";
import { playView, SCENES } from "../scenes";
import { buildView } from "./build/details";

const [numbering, turn, click] = SCENES.find((s) => s.id === "knobs")!.steps;

it("keeps the knobs in place from numbering to turning on a phone", () => {
  for (const step of [numbering, turn]) {
    const shot = buildView(step, true, 0, null);
    expect(playView(shot, false)).toBe("knobs");
    expect(playView(shot, true)).toBe("screenKnobs");
  }
  expect(playView(buildView(click, true, 0, null), false)).toBe("screenKnobs");
});

it("shows the panel for a menu and keeps the wide view of a turn on desktop", () => {
  const shot = buildView(numbering, false, 0, null);
  expect(playView(shot, false)).toBe("knobs");
  expect(playView(shot, true)).toBe("screenKnobs");
  expect(playView(buildView(turn, false, 0, null), false)).toBe("screenKnobs");
});
