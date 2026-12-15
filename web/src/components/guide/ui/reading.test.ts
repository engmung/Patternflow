import { describe, expect, it } from "vitest";
import { PAGES, placeAnchor } from "../pages";
import { readingOrder, stepCount } from "./reading";

describe("the guide map and step controls", () => {
  it.each(["play", "make", "audio"] as const)("keep every %s introduction and step address in both languages", (page) => {
    const english = PAGES[page].text("en");
    const order = readingOrder(english);
    const anchors = order.map((s) => s.anchor);
    expect(anchors).toEqual(readingOrder(PAGES[page].text("ko")).map((s) => s.anchor));
    expect(new Set(anchors).size).toBe(order.length);
    expect(anchors).toEqual(["top", ...english.chapters.flatMap(({ id, copy }) => [
      id, ...copy.steps.map((_, i) => id + "-" + (i + 1)),
    ]), "next"]);
    for (const { scene, anchor, index } of order) {
      expect(placeAnchor(scene, index, index >= 0) || "#top").toBe("#" + anchor);
    }
  });
});

it.each(["en", "ko"] as const)("counts actions, without the chapter cards, in %s", (lang) => {
  for (const page of ["build", "play", "make", "audio"] as const) {
    const text = PAGES[page].text(lang);
    const actions = readingOrder(text).filter((stop) => stop.index >= 0);
    expect(stepCount(text, lang)).toBe(actions.length + (lang === "ko" ? "단계" : " steps"));
    expect(actions.map((stop) => stop.kicker)).toEqual(text.chapters.flatMap(({ copy }) => copy.steps.map((step) => step.kicker)));
  }
});
