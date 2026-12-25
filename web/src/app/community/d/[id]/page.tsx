import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isAdminSession } from "@/lib/community/server/admin";
import { getAuth } from "@/lib/community/server/auth";
import { communityEnabled } from "@/lib/community/server/db";
import {
  countDeckLikes,
  getDeck,
  hasLikedDeck,
  likedPatternIds,
  listDeckItems,
} from "@/lib/community/server/queries";
import { toDeckPageItem } from "@/lib/community/server/serialize";
import { canView } from "@/lib/community/visibility";
import { packPreviews, shippedPack } from "@/lib/pattern/packs";
import { livePresets } from "@/lib/presets";
import DeckDetailClient from "./DeckDetailClient";
import ShippedDeckClient from "./ShippedDeckClient";

// A shared deck: the running order somebody arranged, each slot a live pattern
// card credited to its own author. Slots whose pattern is gone (deleted, or
// made private since) render as gaps — the arrangement is the deck author's
// work, and silently closing a hole would misrepresent it.
//
// Basics is here too, at /community/d/basics. It ships as a file and has no
// row to load, so it is told apart by its id before the database is asked.

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

export async function generateMetadata(props: RouteParams): Promise<Metadata> {
  if (!communityEnabled()) return {};
  const { id } = await props.params;
  const pack = shippedPack(id);
  if (pack) {
    return {
      title: `${pack.name} / Patternflow Community`,
      description: `${pack.patterns} LED matrix patterns by ${pack.authors.join(", ")}. ${pack.description}`,
    };
  }
  const deck = await getDeck(id);
  // A gone deck takes community/not-found.tsx's title, as a gone pattern does.
  if (!deck) notFound();
  if (deck.visibility === "private") return {};
  return {
    title: `${deck.title} / Patternflow Community`,
    description:
      deck.description ??
      `A deck of LED matrix patterns arranged by @${deck.displayUsername ?? deck.username}.`,
  };
}

export default async function CommunityDeckPage(props: RouteParams) {
  if (!communityEnabled()) return null; // layout already rendered the notice

  const { id } = await props.params;
  const session = await getAuth().api.getSession({ headers: await headers() });
  const viewerId = session?.user.id ?? null;
  const liked = viewerId ? await hasLikedDeck(viewerId, id) : false;

  const pack = shippedPack(id);
  if (pack) {
    return (
      <ShippedDeckClient
        pack={pack}
        patterns={packPreviews(pack, livePresets, pack.order.length)}
        likeCount={await countDeckLikes(pack.id)}
        liked={liked}
      />
    );
  }

  const deck = await getDeck(id);
  if (!deck) notFound();

  // A moderator may open any deck, and take somebody else's off the wall.
  const isAdmin = isAdminSession(session);

  if (!canView(deck.visibility, deck.userId, viewerId, isAdmin)) {
    notFound();
  }

  const slots = await listDeckItems(deck.id, viewerId);
  const likedIds = await likedPatternIds(viewerId, slots.map((slot) => slot.patternId));
  const items = slots.map((slot) => toDeckPageItem(slot, likedIds));

  return (
    <DeckDetailClient
      key={`${deck.id}:${deck.updatedAt.getTime()}`}
      deck={{
        id: deck.id,
        title: deck.title,
        description: deck.description,
        visibility: deck.visibility,
        hiddenAt: deck.hiddenAt?.toISOString() ?? null,
        performanceJson: deck.performanceJson,
        createdAt: deck.createdAt.toISOString(),
        username: deck.username,
        displayUsername: deck.displayUsername,
        likeCount: deck.likeCount,
        viewerLiked: liked,
      }}
      items={items}
      isOwner={viewerId === deck.userId}
      isAdmin={isAdmin}
    />
  );
}
