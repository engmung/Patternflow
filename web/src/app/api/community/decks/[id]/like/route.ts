import { and, eq } from "drizzle-orm";
import { getAuth } from "@/lib/community/server/auth";
import { originBlocked, preflight, withCors } from "@/lib/community/cors";
import { communityEnabled, getDb } from "@/lib/community/server/db";
import { countDeckLikes, getDeckStub, hasLikedDeck } from "@/lib/community/server/queries";
import { rateLimit } from "@/lib/community/ratelimit";
import { deckLikes } from "@/lib/community/server/schema";
import { canView } from "@/lib/community/visibility";
import { shippedPack } from "@/lib/pattern/packs";

// POST /api/community/decks/[id]/like — toggle the viewer's like on a deck.
// The same rules as a pattern's (patterns/[id]/like), down to the sixty a
// minute, which the two share.

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = originBlocked(request);
  if (blocked) return blocked;
  return withCors(request, await handlePost(request, context));
}

export const OPTIONS = preflight;

async function handlePost(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!communityEnabled()) {
    return Response.json({ error: "Community is not enabled on this deployment." }, { status: 503 });
  }

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Sign in to like a deck." }, { status: 401 });
  }

  if (!rateLimit(`like:${session.user.id}`, 60, 60_000)) {
    return Response.json({ error: "Too many likes — slow down a moment." }, { status: 429 });
  }

  const { id: deckId } = await context.params;
  // Basics has no row to look up, and everybody can see it. A private deck
  // answers like a missing one to anyone but its owner.
  if (!shippedPack(deckId)) {
    const deck = await getDeckStub(deckId);
    if (!deck || !canView(deck.visibility, deck.userId, session.user.id)) {
      return Response.json({ error: "Deck not found." }, { status: 404 });
    }
  }

  const db = getDb();
  const liked = await hasLikedDeck(session.user.id, deckId);

  if (liked) {
    await db
      .delete(deckLikes)
      .where(and(eq(deckLikes.userId, session.user.id), eq(deckLikes.deckId, deckId)));
  } else {
    // The primary key is what stops a second like; the conflict clause makes
    // a double press a no-op instead of a 500.
    await db
      .insert(deckLikes)
      .values({ userId: session.user.id, deckId, createdAt: new Date() })
      .onConflictDoNothing();
  }

  return Response.json({ liked: !liked, count: await countDeckLikes(deckId) });
}
