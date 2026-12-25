import { SHIPPED_PACKS, packPreviews } from "@/lib/pattern/packs";
import { livePresets } from "@/lib/presets";
import type { DeckCardItem } from "../cardTypes";
import { countDeckLikes } from "./queries";

// Basics as the card any deck has.
//
// It is a file in the repo (lib/pattern/packs.ts), so it has no owner and no
// row in `decks`; its likes are rows in deck_likes under the pack's id. The
// strip is drawn from the JS twins of its first modules, looked up here on the
// server: the preset list is the source of 48 patterns, and the card needs
// four of them.

export async function shippedDeckCards(likedIds?: Set<string>): Promise<DeckCardItem[]> {
  return Promise.all(
    SHIPPED_PACKS.map(async (pack) => ({
      id: pack.id,
      title: pack.name,
      description: pack.description,
      visibility: "public",
      createdAt: new Date(pack.published).toISOString(),
      username: null,
      displayUsername: null,
      publisher: pack.publisher,
      patternCount: pack.patterns,
      likeCount: await countDeckLikes(pack.id),
      viewerLiked: likedIds?.has(pack.id) ?? false,
      preview: packPreviews(pack, livePresets).map(({ slug, title, code }) => ({ id: slug, title, code })),
    })),
  );
}

/** The shelf's order, for decks that come from two places: newest first. */
export function newestFirst(decks: DeckCardItem[]): DeckCardItem[] {
  return [...decks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
