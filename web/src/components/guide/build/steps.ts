import type { BuildCopy } from "../copy/build";

// The URL counts from one. The script counts from zero inside each chapter.
export function buildSteps({ chapters, opening }: BuildCopy) {
  return chapters.flatMap(({ id, copy }, chapterIndex) =>
    copy.steps.map((text, index) => ({
      anchor: `${id}-${index + 1}`,
      scene: id,
      chapter: copy,
      shortTitle: opening.chapters[chapterIndex],
      index,
      text,
    })),
  );
}

export type BuildStep = ReturnType<typeof buildSteps>[number];

// Opening at 0, then the numbered steps, then the hand-off to Play.
// Links to the old chapter headings land on that chapter's first step.
export function position(steps: BuildStep[], hash: string) {
  const id = hash.slice(1);
  if (id === "next") return steps.length + 1;
  return 1 + steps.findIndex((step) => step.anchor === id || step.scene === id);
}
