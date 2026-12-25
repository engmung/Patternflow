import { headers } from "next/headers";
import type { Metadata } from "next";
import { isAdminSession } from "@/lib/community/server/admin";
import { getAuth } from "@/lib/community/server/auth";
import { communityEnabled } from "@/lib/community/server/db";
import { likedDeckIds, listDecksByUser, listPublicDecks } from "@/lib/community/server/queries";
import { PUBLIC_DECKS_MAX } from "@/lib/community/deck";
import { toDeckCardItem } from "@/lib/community/server/serialize";
import { newestFirst, shippedDeckCards } from "@/lib/community/server/shippedDecks";
import DeckCard from "@/components/community/DeckCard";
import styles from "@/components/community/Community.module.css";

// The shelf. Decks are ordered sets somebody staked a public slot on — two per
// account — so this page is deliberately small next to the wall, and that
// scarcity is what makes "in decks" a ranking signal worth having.
//
// Order: every public deck, newest first, then your own.
//
// Basics is one of them, by the day it came out. It used to have a section of
// its own at the top. On 30 September three decks stood under it. On
// 25 December there were fourteen, by six people, and Basics was still the
// first thing on the page. A new owner is sent straight to its page now (the
// guide, the README and the home page link there), so nobody has to look for
// it here.
//
// Your own decks are here at all, private ones included, because they were
// only on your profile before, which is the page you visit least: a private
// deck you cannot find from the decks page is a deck you will not finish.
//
// They used to come before everybody else's, and that was the wrong way
// round. Moderators have no public-deck cap, so a signed-in author with a
// dozen decks pushed everybody else's off the screen — on their own screen,
// which is exactly the one that decides what the shelf looks like. The shelf
// is what this page is for; your decks are one scroll further, and you know
// they are there.
//
// Only decks. A strip of the wall's newest patterns used to sit underneath as
// an argument for why the shelf is worth curating, but the wall is one click
// away in the nav and this page is short — it read as the same feed twice.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Decks / Patternflow Community",
  description:
    "Curated, ordered sets of LED matrix patterns — arranged by the community, buildable onto a board in one go.",
};

export default async function CommunityDecksPage() {
  if (!communityEnabled()) return null; // layout already rendered the notice

  const session = await getAuth().api.getSession({ headers: await headers() });
  const viewerId = session?.user.id ?? null;
  // Moderators have no public-deck cap, so counting slots at them is a lie.
  const unlimitedSlots = isAdminSession(session);

  const [publicDecks, ownDecks, likedIds] = await Promise.all([
    listPublicDecks(),
    // Passing the viewer as both owner and viewer is what unlocks their
    // private rows — see listDecksByUser.
    viewerId ? listDecksByUser(viewerId, viewerId) : Promise.resolve([]),
    likedDeckIds(viewerId),
  ]);

  const mine = ownDecks.map((deck) => toDeckCardItem(deck, likedIds));
  // The shelf is everyone else's: your own have their section below it, and
  // showing them twice makes the page look busier than it is.
  const items = newestFirst([
    ...(await shippedDeckCards(likedIds)),
    ...publicDecks
      .filter((deck) => !mine.some((own) => own.id === deck.id))
      .map((deck) => toDeckCardItem(deck, likedIds)),
  ]);
  const publicSlotsUsed = mine.filter((deck) => deck.visibility === "public").length;

  return (
    <div className={styles.decksPage}>
      <div className={styles.sectionHead}>
        <h1 className={styles.sectionTitle}>Sets people stood behind.</h1>
        <span className={styles.sectionLede}>
          A deck is an ordered set — the order it cycles on the device. {PUBLIC_DECKS_MAX} public
          decks per person; publishing takes everything, a deck takes a decision.
        </span>
      </div>

      {/* Before your own decks, never after: see the note at the top. The count
          is every public deck there is — listPublicDecks has no cap to hide
          any behind. Basics is always here, so there is no empty shelf to
          draw. */}
      <section className={styles.deckSection}>
        <div className={styles.sectionHead}>
          <span className={styles.sectionKicker}>
            {mine.length > 0 ? "Everyone else" : "Community decks"}
          </span>
          <span className={styles.sectionLede}>
            {items.length} public deck{items.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className={styles.deckGrid}>
          {items.map((deck) => (
            <DeckCard key={deck.id} deck={deck} />
          ))}
        </div>
      </section>

      {/* Last, private ones included — yours, and you know they are here. */}
      {viewerId && mine.length > 0 && (
        <section className={styles.deckSection}>
          <div className={styles.sectionHead}>
            <span className={styles.sectionKicker}>Your decks</span>
            <span className={styles.profileSlotNote}>
              {unlimitedSlots
                ? `${publicSlotsUsed} public — no limit`
                : `${publicSlotsUsed} of ${PUBLIC_DECKS_MAX} public slots used`}
            </span>
          </div>

          <div className={`${styles.deckGrid} ${styles.oneAuthor}`}>
            {mine.map((deck) => (
              <DeckCard key={deck.id} deck={deck} />
            ))}
            {!unlimitedSlots && publicSlotsUsed < PUBLIC_DECKS_MAX && (
              <span className={styles.deckSlotFree}>
                {PUBLIC_DECKS_MAX - publicSlotsUsed === 1
                  ? "One public slot left — share a deck from the bar below"
                  : `${PUBLIC_DECKS_MAX - publicSlotsUsed} public slots left — share a deck from the bar below`}
              </span>
            )}
          </div>
        </section>
      )}

    </div>
  );
}
