"use client";

import { useEffect } from "react";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { knobIsTurned, turnBackClick, turnBackNow, turnOn } from "../hubKnob";
import { loadBench } from "../stage/loadBench";
import { getSim, useGuideStore } from "../store";
import { handBackNow } from "./hubHand";
import { DRAW_MS, makeNext, makeRestore } from "./hubMake";

// The hub's answers. On the hub the device answers the guide the reader is
// pointing at (mouse or keyboard — store.preview, from GuideHub), with what
// that guide is about:
//
//   Build   the device comes apart: case, panel, board, DevKit, back, knobs,
//           each along the way it goes on (stage/Explode — the stage's, not
//           the board's: a device in pieces is dark, and KitFx keeps it so)
//   Play    K1 turns and Origin's colour follows (hubKnob.ts)
//   Make    the pattern on the panel is made again and again (hubMake.ts)
//
// Pointing away puts it all back, as calmly as it came: the parts settle,
// K1 turns back a click at a time, Origin is drawn back. Nothing answers
// under reduced motion.
//
// And with nothing pointed at, the panel answers the hand itself: a mouse
// over it steers Origin a little (hubHand.ts, from stage/StageHand.tsx). That is
// given back here, at once, the moment anything else takes the board — so
// each answer starts from the board as the hub found it.
//
// This lives with the stage (world/WorldStage), not with the hub's page: the
// board is the same one in every guide, and choosing a guide must not cut an
// answer off. Going into Play, K1 finishes turning back there — Play's words
// call Origin red — and going anywhere else it is back before the next
// page's first frame, because that page may turn the panel off (Build opens
// dark), and a knob only turns a pattern that is running.

/** Play: one click of K1 (Origin's hue, which wraps) this often, in ms. */
const PLAY_CLICK_MS = 120;
/** Pointing away from Play: K1 turns back a click this often, in ms. */
const BACK_CLICK_MS = 16;
/** Build: pointed at for this long, its stage is readied on the canvas, in ms (the parts are apart and nearly still by then). */
const BUILD_STANDBY_MS = 700;
/** Make: a pattern holds this long once it is drawn, in ms. */
const MAKE_HOLD_MS = 1150;

export default function HubAnswers() {
  const page = useGuideStore((s) => s.page);
  const guide = useGuideStore((s) => (s.page === "hub" ? s.preview : null));
  const desktopBuild = useGuideStore((s) => s.preview === "build" && !s.narrow);
  const reduced = useReducedMotion();

  // Off the hub to anywhere but Play: K1 home at once, inside the store's own
  // update — before the stage draws the next page's first frame.
  useEffect(
    () =>
      useGuideStore.subscribe((s, prev) => {
        // What the hand turned (hubHand.ts): back before a guide's answer
        // begins, before the knobs are the reader's, before another page.
        if (s.page !== prev.page || (s.preview && s.preview !== prev.preview) || (s.leaving && s.leaving !== prev.leaving) || (s.handsOn && !prev.handsOn)) {
          handBackNow(getSim());
        }
        if (s.page === prev.page || prev.page !== "hub" || s.page === "play") return;
        // Origin first: a knob turns the pattern that is running, and it is Origin's hue that is owed.
        makeRestore(getSim());
        turnBackNow(getSim());
      }),
    [],
  );

  useEffect(() => {
    const sim = getSim();
    if (reduced) {
      turnBackNow(sim);
      return;
    }
    if (guide === "play") {
      turnOn(sim);
      const timer = window.setInterval(() => turnOn(sim), PLAY_CLICK_MS);
      return () => window.clearInterval(timer);
    }
    if (guide === "make") {
      // K1 stays where Play left it for now: it is Origin's knob, and turns back once Origin is.
      makeNext(sim);
      const timer = window.setInterval(() => makeNext(sim), DRAW_MS + MAKE_HOLD_MS);
      return () => {
        window.clearInterval(timer);
        makeRestore(sim);
      };
    }
    // On desktop, Build's stage and models start loading now (GuideCanvas
    // loads the same module), and if the reader lingers the Build stage is
    // put on the canvas in standby, where it gets its shaders built while the
    // device hangs apart — so choosing Build flows straight into the guide,
    // which opens on the device as it hangs here (BuildStage, stage/Explode).
    // It stays there, doing nothing, until the hub is left.
    if (guide === "build") {
      // A phone tap also sets preview. Its opening needs only the device
      // already on the hub. GuideWorld loads the bench on the first step.
      if (!desktopBuild) return;
      const timer = window.setTimeout(() => useGuideStore.getState().setBuildLive(true), BUILD_STANDBY_MS);
      void loadBench().catch(() => window.clearTimeout(timer));
      return () => window.clearTimeout(timer);
    }
    // Nothing pointed at, or Build (the stage's): the knob turns back and the
    // colour comes home with it, a click at a time — here, and in Play.
    if (!knobIsTurned()) return;
    if (page !== "hub" && page !== "play") return;
    const timer = window.setInterval(() => {
      if (turnBackClick(sim)) window.clearInterval(timer);
    }, BACK_CLICK_MS);
    return () => window.clearInterval(timer);
  }, [guide, page, desktopBuild, reduced]);

  // The world is left (out of the guide altogether): the board as it was found.
  useEffect(
    () => () => {
      handBackNow(getSim());
      makeRestore(getSim());
      turnBackNow(getSim());
    },
    [],
  );

  return null;
}
