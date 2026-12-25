"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLike, type Likeable } from "@/lib/community/useLike";
import AuthModal from "./AuthModal";
import styles from "./Community.module.css";

// The like on a pattern's page and on a deck's: the count, and the press that
// changes it. What a press does is useLike's; a like the server turns down
// says why beside the button, and stays said until the next press.

export default function LikeButton({
  kind,
  id,
  initialCount,
  initialLiked,
}: {
  kind: Likeable;
  id: string;
  initialCount: number;
  initialLiked: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const like = useLike({ kind, id, initialCount, initialLiked, say: setNote });

  return (
    <>
      <button
        type="button"
        className={`${styles.likeButton}${like.liked ? ` ${styles.likeButtonOn}` : ""}`}
        aria-pressed={like.liked}
        aria-label={like.liked ? `Unlike this ${kind}` : `Like this ${kind}`}
        onClick={() => {
          setNote(null);
          void like.toggle();
        }}
      >
        {/* State reads from .likeButtonOn (accent), not a glyph — the style
            guide keeps the UI on mono labels. */}
        <span aria-hidden="true">LIK</span>
        <span>{String(like.count).padStart(2, "0")}</span>
      </button>
      {note && (
        <span role="alert" className={styles.likeNote}>
          {note}
        </span>
      )}

      {like.signingIn && (
        <AuthModal onClose={like.closeSignIn} onAuthed={() => router.refresh()} />
      )}
    </>
  );
}
