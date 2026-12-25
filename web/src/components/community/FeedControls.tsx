"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { newSeed } from "@/lib/community/shuffle";
import ShuffleIcon from "./ShuffleIcon";
import styles from "./Community.module.css";

// The wall's one control row: how many patterns there are, how they are
// ordered, and whether to show only the ones a board can play tonight.
//
// Everything here is a plain link carrying a query param, so a view is a
// server-rendered, shareable, back-button-friendly URL. Card size is not here:
// that is the Ctrl+scroll zoom, a per-browser preference, and the hint above
// this row is its only UI. The search box is up there too, outside the list
// that remounts on every search (see CommunityFeedClient), but its ?q= rides
// along on every link below, so a re-sort keeps the search.

// "Liked" is a filter rather than an ordering, and it only means anything to
// someone signed in — so it is the one tab that appears conditionally. It is
// last because it is about you, not about the wall.
const SORTS = [
  { id: "new", label: "Newest" },
  // Newest turned around: the early work, which a newest-first wall of a
  // couple of hundred patterns had put out of reach.
  { id: "old", label: "Oldest" },
  // Third, so a phone shows it without scrolling the row of tabs.
  { id: "random", label: "Random" },
  { id: "top", label: "Most liked" },
  { id: "forks", label: "Most forked" },
  { id: "decks", label: "In decks" },
] as const;

/** The wall's address with `patch` laid over its query, a null dropping the
 *  key. The tabs below and the wall's empty panels both link this way. */
export function feedHref(
  pathname: string,
  params: { toString(): string },
  patch: Record<string, string | null>,
): string {
  const next = new URLSearchParams(params.toString());
  // Parameters from the paged feed: page and size from 22 July 2026
  // (e146de6), view from the Large/Small card toggle on 25 July (5e5d50c).
  // Infinite scroll retired all three on 2 August (c4a57f1). A bookmark
  // saved in those days still carries them, so every link followed from it
  // drops them.
  next.delete("page");
  next.delete("size");
  next.delete("view");
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) next.delete(key);
    else next.set(key, value);
  }
  // A seed is the random order's, and means nothing to the others.
  if (next.get("sort") !== "random") next.delete("seed");
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export default function FeedControls({
  sort,
  hardwareOnly,
  total,
  signedIn = false,
  q = "",
  onGo,
}: {
  sort: string;
  hardwareOnly: boolean;
  total?: number;
  /** Adds the "Liked" tab. Without a viewer there is nothing for it to list. */
  signedIn?: boolean;
  /** The search the list answers — the count says so when there is one. */
  q?: string;
  /** Opens another view of the wall. The wall does it, so it can dim while the
   *  server answers. A new tab or a copied link still uses the plain href. */
  onGo: (href: string) => void;
}) {
  const pathname = usePathname();
  const params = useSearchParams();

  const hrefWith = (patch: Record<string, string | null>) => feedHref(pathname, params, patch);
  const opens = (href: () => string) => (event: { preventDefault: () => void }) => {
    event.preventDefault();
    onGo(href());
  };
  const tab = (id: string) => {
    const href = hrefWith({ sort: id === "new" ? null : id, seed: null });
    return {
      href,
      scroll: false,
      "data-active": sort === id,
      "aria-current": sort === id ? ("true" as const) : undefined,
      onNavigate: opens(() =>
        // Dealt at the press, so pressing it again deals another.
        id === "random" ? hrefWith({ sort: id, seed: String(newSeed()) }) : href,
      ),
    };
  };
  const filterHref = hrefWith({ hw: hardwareOnly ? null : "1" });

  // On a phone the row scrolls sideways, and a view opened from its far end
  // (In decks, Liked) came back with its own tab out of sight. Set by hand:
  // scrollIntoView would also move the page to the row.
  const rowRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const row = rowRef.current;
    const active = row?.querySelector<HTMLElement>('[data-active="true"]');
    if (row && active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [sort]);

  return (
    <div ref={rowRef} className={styles.feedControls}>
      {typeof total === "number" && (
        <span className={styles.feedCount} aria-live="polite">
          {q
            ? `${total} match${total === 1 ? "" : "es"} for “${q}”`
            : `${total} pattern${total === 1 ? "" : "s"}`}
        </span>
      )}

      <div className={styles.sortTabs} role="group" aria-label="Sort patterns">
        {SORTS.map((option) => (
          <Link
            key={option.id}
            {...tab(option.id)}
            title={option.id === "random" ? "A new order every time you press it" : undefined}
          >
            {option.label}
            {option.id === "random" && <ShuffleIcon />}
          </Link>
        ))}
        {signedIn && (
          <Link
            {...tab("liked")}
            title="The patterns you liked — your list, on any device you sign in from"
          >
            Liked
          </Link>
        )}
      </div>

      <span className={styles.controlRule} aria-hidden="true" />

      <Link
        className={styles.filterChip}
        href={filterHref}
        data-active={hardwareOnly}
        scroll={false}
        onNavigate={opens(() => filterHref)}
        title="Only patterns that ship a verified .h firmware header — ready to flash to a board"
      >
        {/* Same badge as the one on the cards, so the filter names its own mark. */}
        <span className={styles.hwChip}>.h</span> Flashable now
      </Link>
    </div>
  );
}
