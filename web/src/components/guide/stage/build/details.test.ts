import { expect, it } from "vitest";
import { labelBox } from "./callouts";
import { buildView, detailFor } from "./details";
import { BUILD_STEPS } from "./script";

it("keeps the J4 lead and J3 cable path available after the motion ends", () => {
  for (const narrow of [false, true]) {
    expect(buildView(BUILD_STEPS["case-3"], narrow, detailFor("case-3")!.phase, true)).toBe("leadHole");
    const wire = BUILD_STEPS["wire-2"];
    expect(buildView(wire, narrow, 0.999, null)).toBe("terminalsBack");
    expect(buildView(wire, narrow, 0.999, true)).toBe("wireBack");
    expect(buildView(wire, narrow, 0.999, false)).toBe("terminalsBack");
  }
});

it("keeps nearby polarity labels clear of each other and both contacts", () => {
  const points = [{ x: 27, y: 110 }, { x: 42, y: 110 }];
  const first = labelBox(points[0], "left", 46, 26, 320, 149, [], points);
  const next = labelBox(points[1], "right", 46, 26, 320, 149, [first], points);
  for (const box of [first, next]) {
    expect(box.x - box.w / 2).toBeGreaterThanOrEqual(7);
    expect(box.y + box.h / 2).toBeLessThanOrEqual(142);
    for (const point of points) {
      expect(Math.abs(box.x - point.x) >= 31 || Math.abs(box.y - point.y) >= 21).toBe(true);
    }
  }
  expect(Math.abs(first.x - next.x) >= 50 || Math.abs(first.y - next.y) >= 30).toBe(true);
});
