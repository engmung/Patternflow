import type { GuideScreen } from "../store";

export function isPlayOrAudio(page: GuideScreen) {
  return page === "play" || page === "audio";
}

/** The canvas has its own rectangle wherever the reader can scroll the words independently. */
export function stageSlot({ page, narrow }: { page: GuideScreen; narrow: boolean }) {
  return page === "build" || (narrow && isPlayOrAudio(page));
}
