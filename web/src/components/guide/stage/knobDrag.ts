import type { DeviceSim } from "@/lib/guide/deviceSim";
import { DETENTS_PER_TURN } from "@/lib/shared/constants";

type Point = Pick<PointerEvent, "clientX" | "clientY" | "pointerId">;

/** The orange dot can be only six pixels from the centre on a phone. */
export function grabKnob(sim: DeviceSim, knob: number, cx: number, cy: number, down: Point & Pick<PointerEvent, "target">) {
  const { pointerId, target } = down;
  const surface = target instanceof Element ? target : null;
  surface?.setPointerCapture?.(pointerId);
  sim.press(knob, { deferEdge: true });

  function angle(e: Point) {
    const x = e.clientX - cx;
    const y = e.clientY - cy;
    // Across the centre a pixel can be half a turn. Pick up the angle
    // again where the finger comes out.
    return x * x + y * y < 9 ? null : Math.atan2(y, x);
  }

  let last = angle(down);
  let accum = 0;
  let turned = false;
  return {
    knob,
    pointerId,
    surface,
    move(e: Point) {
      if (e.pointerId !== pointerId) return;
      if (!turned && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 2) return;
      const before = last;
      last = angle(e);
      if (before === null || last === null) return;
      let delta = last - before;
      if (delta < -Math.PI) delta += Math.PI * 2;
      if (delta > Math.PI) delta -= Math.PI * 2;
      accum += delta * (DETENTS_PER_TURN / (Math.PI * 2));
      const whole = Math.trunc(accum);
      if (!whole) return;
      if (!turned) sim.cancel(knob);
      turned = true;
      accum -= whole;
      sim.turn(knob, whole);
    },
    end(cancelled: boolean) {
      if (!turned) {
        if (cancelled) sim.cancel(knob);
        else sim.release(knob);
      }
      if (surface?.hasPointerCapture?.(pointerId)) surface.releasePointerCapture(pointerId);
    },
  };
}
