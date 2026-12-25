import { describe, expect, it } from "vitest";
import { newSeed, parseSeed, shuffleIds } from "./shuffle";

const ids = Array.from({ length: 400 }, (_, index) => `pattern-${String(index).padStart(3, "0")}`);

describe("the wall's random order", () => {
  it("is the same for a seed whatever order the rows arrive in", () => {
    const dealt = shuffleIds(ids, 7);
    expect([...dealt].sort()).toEqual(ids);
    expect(shuffleIds([...ids].reverse(), 7)).toEqual(dealt);
    expect(shuffleIds(ids, 8)).not.toEqual(dealt);
  });

  it("moves nobody when a pattern is published mid-scroll", () => {
    const dealt = shuffleIds(ids, 7);
    const later = shuffleIds([...ids, "just-published"], 7);
    expect(later).toHaveLength(401);
    expect(later.filter((id) => id !== "just-published")).toEqual(dealt);
  });

  it("does not leave ids that differ in one digit side by side", () => {
    // 400 rows dealt fairly leave about two pairs of neighbours together.
    for (const seed of [0, 1, 2, 999_999]) {
      const dealt = shuffleIds(ids, seed).map((id) => Number(id.slice(-3)));
      const together = dealt.filter((n, at) => at > 0 && Math.abs(n - dealt[at - 1]) === 1).length;
      expect(together).toBeLessThan(10);
    }
  });

  it("reads a seed from a URL, and only a seed", () => {
    expect(parseSeed("42")).toBe(42);
    expect(parseSeed(["7", "8"])).toBe(7);
    for (const raw of [undefined, null, "", "-1", "1.5", "12345678901", "abc", "4 2"]) {
      expect(parseSeed(raw)).toBeNull();
    }
    expect(parseSeed(String(newSeed()))).not.toBeNull();
  });
});
