"use client";

import Link from "next/link";
import { useSyncExternalStore, useState } from "react";
import LikeButton from "@/components/community/LikeButton";
import PatternCard from "@/components/community/PatternCard";
import ShareDeckPackModal from "@/components/community/ShareDeckPackModal";
import { ZipInstallNote } from "@/components/community/ZipDownload";
import { useDeviceHost } from "@/lib/community/deviceHost";
import { useIsMobile } from "@/lib/hooks/useMediaQuery";
import {
  packInstallUrl,
  packZipPath,
  packZipUrl,
  type PackPreview,
  type PatternPack,
} from "@/lib/pattern/packs";
import styles from "@/components/community/Community.module.css";

// Basics' page, laid out as any deck's is (DeckDetailClient). Until 25 December
// Basics was a card with its own buttons above the decks people made, and it
// had no page.
//
// It is a file in the repo, and the page differs where that shows. The pack is
// ready as it stands, so nothing is compiled or waited for. There is no
// account behind it to link to, edit it or report. Its patterns have no pages
// and no headers here, so the cards only play, and Copy into my deck is not
// offered: a working deck is made of headers, and holds 20 against its 33.
//
// The steps for a file are open here and folded on the other decks' pages.
// This is the deck for a board with nothing on it yet, and on Android it does
// not install until the board's address is typed in under them.

/** An origin cannot change without a navigation, so there is nothing to watch. */
const NO_SUBSCRIPTION = () => () => {};

export default function ShippedDeckClient({
  pack,
  patterns,
  likeCount,
  liked,
}: {
  pack: PatternPack;
  /** Every pattern in it that has a JS twin, in running order. */
  patterns: PackPreview[];
  likeCount: number;
  liked: boolean;
}) {
  const [shareOpen, setShareOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(true);
  const { host } = useDeviceHost();
  // Stills on a phone, as on the wall.
  const isMobile = useIsMobile();

  // The board fetches the pack from an absolute address, and the right one is
  // wherever this page is served from. The server has no such value and leaves
  // the production origin in the markup; the browser puts its own in.
  const origin = useSyncExternalStore(
    NO_SUBSCRIPTION,
    () => window.location.origin,
    () => undefined,
  );
  const packUrl = packZipUrl(pack, origin);
  const installUrl = packInstallUrl(pack, host, origin);

  return (
    <div className={styles.deckPage}>
      <Link href="/community/decks" className={styles.breadcrumb}>
        ← Decks
      </Link>

      <div className={styles.metaBlock}>
        <div className={styles.deckHead}>
          <div className={styles.deckHeadTitle}>
            <h1>{pack.name}</h1>
            <span className={styles.deckByline}>
              <span>by {pack.publisher}</span>
              <span>· {pack.patterns} slots</span>
              <span>· {pack.published}</span>
            </span>
          </div>

          <span className={styles.ownerBarSpacer} />

          <LikeButton kind="deck" id={pack.id} initialCount={likeCount} initialLiked={liked} />
          <button
            type="button"
            className={styles.btn}
            title="Get a link to this deck's pack that anyone can install from"
            onClick={() => setShareOpen(true)}
          >
            Share
          </button>
          <a
            className={styles.btn}
            href={packZipPath(pack)}
            download
            title="Download the pack — modules and running order — to drop on your board's Patterns page"
          >
            Download .zip
          </a>
          <a
            className={styles.btnAccentLink}
            href={installUrl}
            title="Open your board's Patterns page with this deck queued — no sign-in needed"
          >
            Install to my board
          </a>
        </div>

        <p className={styles.metaDescription}>{pack.description}</p>

        <details
          className={styles.fileRoute}
          open={stepsOpen}
          onToggle={(event) => setStepsOpen(event.currentTarget.open)}
        >
          <summary>
            Board not reachable from this network (e.g. VPN)? Use Download .zip.{" "}
            <span>{stepsOpen ? "Hide the steps" : "Show the steps"}</span>
          </summary>
          <ZipInstallNote kind="deck" />
        </details>
      </div>

      <ol className={styles.deckSlots}>
        {patterns.map((pattern) => (
          <li key={pattern.slug} className={styles.deckSlot}>
            <span className={styles.deckSlotIndex}>{pack.order.indexOf(pattern.slug) + 1}</span>
            <PatternCard
              linked={false}
              interactive={!isMobile}
              item={{
                id: pattern.slug,
                title: pattern.title,
                code: pattern.code,
                parentId: null,
                createdAt: pattern.date ?? pack.published,
                username: null,
                displayUsername: pattern.author ?? pack.publisher,
                likeCount: 0,
                forkCount: 0,
                hasCpp: true,
                visibility: "public",
                deckCount: 0,
              }}
            />
          </li>
        ))}
      </ol>

      {shareOpen && (
        <ShareDeckPackModal
          packUrl={packUrl}
          installUrl={installUrl}
          compiled
          onCopyLink={async () => {
            try {
              await navigator.clipboard.writeText(packUrl);
              return true;
            } catch {
              return false; // The panel shows the address to select instead.
            }
          }}
          onDownload={() => {
            setShareOpen(false);
            window.location.assign(packZipPath(pack));
          }}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
