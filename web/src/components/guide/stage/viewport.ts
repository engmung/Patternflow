import type { GuideScreen } from "../store";

export function isPlayOrAudio(page: GuideScreen) {
  return page === "play" || page === "audio";
}

/** The canvas fills a frame beside the words (ui/GuideShell Viewer). The hub gives it the window, and Make has a desk. */
export function stageSlot({ page }: { page: GuideScreen }) {
  return page === "build" || isPlayOrAudio(page);
}
