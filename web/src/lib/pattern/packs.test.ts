import { describe, expect, it } from "vitest";
import { livePresets } from "@/lib/presets";
import { BASICS_PACK, packPreviews, shippedPack, type PatternPack } from "./packs";

describe("packPreviews", () => {
  const presets = [
    { num: 1, name: "One", code: "// one", author: "Ada", date: "2026-05-01" },
    { num: 2, name: "Two", code: "// two" },
    { num: 3, name: "Three", code: "// three" },
  ];
  const pack: PatternPack = {
    ...BASICS_PACK,
    patterns: 6,
    order: ["a", "b", "outside", "c", "d", "e"],
    presets: { a: 1, b: 2, outside: undefined, c: 3, d: 99, e: 1 },
  };

  it("takes the first four modules and leaves out the ones with no JS twin", () => {
    expect(packPreviews(pack, presets)).toEqual([
      { slug: "a", code: "// one", title: "One", author: "Ada", date: "2026-05-01" },
      { slug: "b", code: "// two", title: "Two" },
      { slug: "c", code: "// three", title: "Three" },
    ]);
  });

  it("takes as many as it is asked for", () => {
    expect(packPreviews(pack, presets, 2).map((p) => p.slug)).toEqual(["a", "b"]);
  });

  // Basics' page draws all of them, each under its own name.
  it("finds a preview and an author for everything in Basics", () => {
    const all = packPreviews(BASICS_PACK, livePresets, BASICS_PACK.order.length);
    expect(all.map((p) => p.slug)).toEqual(BASICS_PACK.order);
    expect(all).toHaveLength(BASICS_PACK.patterns);
    expect(all.filter((p) => !p.author)).toEqual([]);
  });
});

describe("shippedPack", () => {
  it("tells Basics from a deck somebody made", () => {
    expect(shippedPack("basics")).toBe(BASICS_PACK);
    expect(shippedPack("ec5ada48f52a464d")).toBeNull();
  });
});
