import { headers } from "next/headers";
import type { Metadata } from "next";
import { isAdminSession } from "@/lib/community/server/admin";
import { getAuth } from "@/lib/community/server/auth";
import { communityEnabled } from "@/lib/community/server/db";
import { likedDeckIds, listDecksByUser, listPublicDecks } from "@/lib/community/server/queries";
import { PUBLIC_DECKS_MAX } from "@/lib/community/deck";
import { toDeckCardItem } from "@/lib/community/server/serialize";
import DeckCard from "@/components/community/DeckCard";
import ShippedPackCard from "@/components/community/ShippedPackCard";
import { SHIPPED_PACKS, packPreviews } from "@/lib/pattern/packs";
import { livePresets } from "@/lib/presets";
import styles from "@/components/community/Community.module.css";

// The shelf. Decks are ordered sets somebody staked a public slot on — two per
// account — so this page is deliberately small next to the wall, and that
// scarcity is what makes "in decks" a ranking signal worth having.
//
// Order: the shipped pack, then everyone else's public decks, then your own.
//
// Your own decks are here at all, private ones included, because they were
// only on your profile before, which is the page you visit least: a private
// deck you cannot find from the decks page is a deck you will not finish.
//
// They used to come right after the shipped pack, and that was the wrong way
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
  const items = publicDecks
    .filter((deck) => !mine.some((own) => own.id === deck.id))
    .map((deck) => toDeckCardItem(deck, likedIds));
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

      {/* First, because the visitor most likely to need it is the one who just
          got a board working and has an empty Patterns page. It is not a deck
          — no owner, no slot, not counted in anyone's cap — so it sits in its
          own section rather than being ranked among sets people staked a slot
          on. */}
      <section className={styles.deckSection}>
        <div className={styles.sectionHead}>
          <span className={styles.sectionKicker}>Ships with Patternflow</span>
          <span className={styles.sectionLede}>
            Start here if your board is empty.
          </span>
        </div>

        <div className={styles.deckGrid}>
          {/* The previews are looked up here, on the server, so the card
              does not bring the whole preset list to the browser. */}
          {SHIPPED_PACKS.map((pack) => (
            <ShippedPackCard key={pack.id} pack={pack} previews={packPreviews(pack, livePresets)} />
          ))}
        </div>
      </section>

      {/* Before your own decks, never after: see the note at the top. The count
          is every public deck there is — listPublicDecks has no cap to hide
          any behind. */}
      <section className={styles.deckSection}>
        <div className={styles.sectionHead}>
          <span className={styles.sectionKicker}>
            {mine.length > 0 ? "Everyone else" : "Community decks"}
          </span>
          <span className={styles.sectionLede}>
            {items.length} public deck{items.length === 1 ? "" : "s"}
          </span>
        </div>

        {items.length === 0 ? (
          <div className={styles.emptyPanel}>
            <span className={styles.emptyKicker}>Decks · empty</span>
            <span className={styles.emptyTitle}>
              {mine.length > 0 ? "Nobody else has shared a deck yet." : "Nobody has staked a slot yet."}
            </span>
            <span className={styles.emptyBody}>
              Arrange patterns in your deck — the bar along the bottom — then press “Share
              deck”. The order you choose is the order they cycle on the device.
            </span>
          </div>
        ) : (
          <div className={styles.deckGrid}>
            {items.map((deck) => (
              <DeckCard key={deck.id} deck={deck} />
            ))}
          </div>
        )}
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
