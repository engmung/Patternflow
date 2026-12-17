import { expect, it, vi } from "vitest";
import { DeviceSim } from "@/lib/guide/deviceSim";
import { grabKnob } from "./knobDrag";

function point(x: number, y: number, pointerId = 7) {
  return { pointerId, clientX: 210 + x, clientY: 117 + y };
}

it("turns a six-pixel dial from its current value even after several frames", () => {
  const sim = new DeviceSim();
  sim.turn(0, 12);
  sim.tick(0.016);
  const target = document.createElement("div");
  Object.defineProperties(target, {
    setPointerCapture: { value: vi.fn() },
    hasPointerCapture: { value: () => true },
    releasePointerCapture: { value: vi.fn() },
  });
  const drag = grabKnob(sim, 0, 210, 117, { ...point(0, -6), target });
  expect(target.setPointerCapture).toHaveBeenCalledWith(7);
  sim.tick(0.1);
  drag.move(point(0, 6, 8));
  sim.tick(0.1);
  expect(sim.knobReadout(0).value).toBeCloseTo(0.25);
  expect(sim.given()?.input.btnPressed[0]).toBe(false);
  expect(sim.given()?.input.btnHeld[0]).toBe(false);
  drag.move(point(6, 0));
  drag.end(false);
  sim.tick(0.016);
  expect(target.releasePointerCapture).toHaveBeenCalledWith(7);
  expect(sim.snapshot().turns[0]).toBe(18);
  expect(sim.knobReadout(0).value).toBeCloseTo(0.375);
  expect(sim.snapshot().down[0]).toBe(false);
  expect(sim.given()?.input.btnPressed[0]).toBe(false);
});

it("picks up the angle outside the centre and turns left across the angle boundary", () => {
  const sim = new DeviceSim();
  const drag = grabKnob(sim, 2, 210, 117, { ...point(0, 0), target: null });
  drag.move(point(-6, -6));
  expect(sim.snapshot().turns[2]).toBe(0);
  drag.move(point(-6, 6));
  drag.end(false);
  expect(sim.snapshot().turns[2]).toBe(-6);
});

it("ignores a wobble on a tap and drops a cancelled tap", () => {
  const sim = new DeviceSim();
  sim.turn(0, 12);
  sim.tick(0);
  for (const cancel of [true, false]) {
    const drag = grabKnob(sim, 0, 210, 117, { ...point(0, -4), target: null });
    drag.move(point(1.5, -4));
    drag.end(cancel);
    sim.tick(0.016);
    expect(sim.knobReadout(0).value).toBeCloseTo(cancel ? 0.25 : 0);
    expect(sim.snapshot().turns[0]).toBe(12);
  }
});
