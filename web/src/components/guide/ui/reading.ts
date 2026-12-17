import type { PageText } from "../pages";
import type { GuideLang } from "../store";

// Count the actions in the map. Chapter headings are stops on the way,
// but opening a chapter never adds a step.
export function stepCount({ chapters }: PageText, lang: GuideLang) {
  const n = chapters.reduce((total, { copy }) => total + copy.steps.length, 0);
  return lang === "ko" ? n + "단계" : n + " steps";
}

// Keep chapter introductions in the path. Audio's first one, for example,
// tells the reader which edition the other three chapters need.
export type Stop = {
  anchor: string;
  scene: string;
  title: string;
  label: string;
  kicker?: string;
  index: number;
  count: number;
};

export function readingOrder({ chapters, opening, next }: PageText): Stop[] {
  const stops: Stop[] = [{ anchor: "top", scene: "opening", title: opening.title, label: opening.kicker, index: -1, count: 0 }];
  for (const { id, label, copy } of chapters) {
    const chapter = { scene: id, label, count: copy.steps.length };
    stops.push({ ...chapter, anchor: id, title: copy.title, index: -1 });
    copy.steps.forEach((step, index) => {
      stops.push({ ...chapter, anchor: `${id}-${index + 1}`, title: step.title, kicker: step.kicker, index });
    });
  }
  stops.push({ anchor: "next", scene: "next", title: next.title, label: next.title, index: -1, count: 0 });
  return stops;
}
