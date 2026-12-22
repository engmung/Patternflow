"use client";

import { useSyncExternalStore } from "react";

/**
 * Where the desk is up: wide enough that Pattern Lab, laid out at 1024 CSS px
 * and scaled into the space left of the words, stays readable (about 0.76x at
 * 1180, where the words take 370 px), and tall enough for its window to show
 * the preview and the layers under it. A 1366 x 768 laptop's window has it.
 * Below that Make has no desk, and its steps show their screenshots instead
 * (CommunityShots, LabShots).
 *
 * The same query is written out in Guide.module.css, Desk.module.css and
 * build/BuildGuide.module.css (CSS can't import it): change them together.
 */
export const DESK_QUERY = "(min-width: 1180px) and (min-height: 640px)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(DESK_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const snapshot = () => window.matchMedia(DESK_QUERY).matches;
const serverSnapshot = () => false;

/** The screen is big enough for the desk (false on the server). */
export function useDeskFits(): boolean {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, reducedSnapshot, serverSnapshot);
}
function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const reducedSnapshot = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
