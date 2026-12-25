"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useLike } from "@/lib/community/useLike";
import { useFlashNote } from "@/lib/hooks/useFlashNote";
import AuthModal from "./AuthModal";
import HeartIcon from "./HeartIcon";
import PatternCanvas from "./PatternCanvas";
import styles from "./Community.module.css";

// One deck in a listing: a panel — one of the few raised surfaces in the dark
// room — carrying a strip of its first patterns in running order, because the
// order is the work. Static thumbnails only: a page of decks with a live
// sandbox per slot would be dozens of iframes.
//
// The heart is the pattern card's, in the same corner and for the same reason
// inside the link: the card is one link, so the heart swallows its click and
// the sign-in modal goes through a portal.

import type { DeckCardItem } from "@/lib/community/cardTypes";
export type { DeckCardItem };

/** Cells in the strip — four patterns and an overflow count. */
const STRIP_CELLS = 5;

export default function DeckCard({ deck }: { deck: DeckCardItem }) {
  const shown = deck.preview.slice(0, STRIP_CELLS - 1);
  const more = deck.patternCount - shown.length;
  // The strip is always five cells wide so every deck card is the same height
  // and the grid stays a grid. A short deck fills the rest with empty wells —
  // which is the truth about it: fewer slots, not a broken layout.
  const blanks = Math.max(0, STRIP_CELLS - shown.length - (more > 0 ? 1 : 0));

  const { note, flash } = useFlashNote();
  const { count: likeCount, liked, ...like } = useLike({
    kind: "deck",
    id: deck.id,
    initialCount: deck.likeCount,
    initialLiked: deck.viewerLiked ?? false,
    say: flash,
  });
  const toggleLike = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    void like.toggle();
  };

  return (
    <>
    <Link href={`/community/d/${deck.id}`} className={styles.deckCard}>
      <div className={styles.deckStrip}>
        {shown.map((pattern) => (
          <PatternCanvas
            key={pattern.id}
            code={pattern.code}
            title={pattern.title}
            className={styles.deckStripSlot}
          />
        ))}
        {shown.length === 0 && <div className={styles.deckStripEmpty}>empty</div>}
        {/* Sits a shade above the lit wells: it is a count, not a pattern. */}
        {more > 0 && <span className={styles.deckStripMore}>+{more}</span>}
        {shown.length > 0 &&
          Array.from({ length: blanks }, (_, index) => (
            <span key={`blank-${index}`} className={styles.deckStripBlank} aria-hidden="true" />
          ))}
        <button
          type="button"
          className={`${styles.cardDeckBtn} ${styles.deckBottom} ${liked ? styles.cardLikeBtnOn : ""}`}
          title={liked ? "Liked — click to unlike" : "Like this deck"}
          aria-pressed={liked}
          aria-label={liked ? "Unlike this deck" : "Like this deck"}
          onClick={toggleLike}
        >
          <HeartIcon filled={liked} />
        </button>
        {note && (
          <span role="alert" className={`${styles.cardDeckNote} ${styles.deckNoteBottom}`}>
            {note}
          </span>
        )}
      </div>

      <div className={styles.deckCardMeta}>
        <span className={styles.deckCardTitleRow}>
          <span className={styles.deckCardTitle}>{deck.title}</span>
          <span className={styles.deckCardSlots}>
            {deck.patternCount} slot{deck.patternCount === 1 ? "" : "s"}
          </span>
          {deck.visibility !== "public" && (
            <span className={styles.visChip}>{deck.visibility}</span>
          )}
        </span>

        {deck.description && <span className={styles.deckCardDesc}>{deck.description}</span>}

        <span className={styles.deckCardByline}>
          <span className={styles.deckCardUser}>
            {deck.publisher ?? `@${deck.displayUsername ?? deck.username ?? "unknown"}`}
          </span>
          <span className={styles.deckCardStats}>
            {likeCount > 0 && (
              <span title={`${likeCount} ${likeCount === 1 ? "like" : "likes"}`}>
                LIK {String(likeCount).padStart(2, "0")}
              </span>
            )}
            <span>{deck.createdAt.slice(0, 10)}</span>
          </span>
        </span>
      </div>
    </Link>
      {like.signingIn &&
        typeof document !== "undefined" &&
        createPortal(<AuthModal onClose={like.closeSignIn} />, document.body)}
    </>
  );
}
