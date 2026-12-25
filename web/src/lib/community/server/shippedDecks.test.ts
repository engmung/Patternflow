// Basics had a section of its own at the top of the decks page until
// 25 December, when fourteen decks by six people stood under it.

import { describe, expect, it, vi } from "vitest";
import type { DeckCardItem } from "../cardTypes";
import { newestFirst, shippedDeckCards } from "./shippedDecks";

vi.mock("./queries", () => ({ countDeckLikes: async () => 3 }));

const deck = (id: string, createdAt: string): DeckCardItem => ({
  id,
  title: id,
  description: null,
  visibility: "public",
  createdAt,
  username: "dora",
  displayUsername: "dora",
  patternCount: 1,
  likeCount: 0,
  preview: [],
});

describe("Basics on the decks page", () => {
  it("stands among people's decks by the day it came out", async () => {
    const shelf = newestFirst([
      ...(await shippedDeckCards()),
      deck("july", "2026-07-30T09:00:00.000Z"),
      deck("september", "2026-09-22T09:00:00.000Z"),
      deck("december", "2026-12-24T09:00:00.000Z"),
    ]);
    expect(shelf.map((d) => d.id)).toEqual(["december", "september", "basics", "july"]);
  });

  it("has what any deck's card shows", async () => {
    const [basics] = await shippedDeckCards(new Set(["basics"]));
    expect(basics).toMatchObject({
      title: "Basics",
      publisher: "Patternflow",
      patternCount: 33,
      likeCount: 3,
      viewerLiked: true,
    });
    expect(basics.preview.map((p) => p.title)).toHaveLength(4);
    expect((await shippedDeckCards())[0].viewerLiked).toBe(false);
  });
});
