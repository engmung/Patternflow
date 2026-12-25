"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import LikeButton from "@/components/community/LikeButton";
import ModerateVisibility from "@/components/community/ModerateVisibility";
import PatternCard from "@/components/community/PatternCard";
import ReportModal from "@/components/community/ReportModal";
import ShareDeckPackModal from "@/components/community/ShareDeckPackModal";
import { ZipInstallNote, ZipProgress } from "@/components/community/ZipDownload";
import { COMMUNITY_FETCH_INIT, communityApiUrl } from "@/lib/community/apiBase";
import { summarizePerformanceJson } from "@/lib/pattern/pfst";
import { readPerformanceFile } from "@/lib/community/performanceFile";
import {
  deckItems,
  deckReplace,
  openDeckPanel,
  type CollectedPattern,
} from "@/lib/community/deck";
import {
  VISIBILITY_LABELS,
  VISIBILITY_VALUES,
  type Visibility,
} from "@/lib/community/visibility";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/community/validate";
import { useDeviceHost } from "@/lib/community/deviceHost";
import { useBackdropClose } from "@/lib/hooks/useBackdropClose";
import { useDialog } from "@/lib/hooks/useDialog";
import { useIsMobile } from "@/lib/hooks/useMediaQuery";
import { useZipDownload, zipStatusUrl } from "@/lib/community/zipDownload";
import type { DeckPageItem } from "@/lib/community/server/serialize";
import { captureEvent } from "@/lib/posthogEvents";
import styles from "@/components/community/Community.module.css";

// The deck page. Every slot renders its pattern's own card — author byline
// included, which is the attribution rule for decks: curation credits the
// curated (#256). "Copy to my deck" makes a shared deck a starting point
// rather than a read-only artifact.

export type DeckView = {
  id: string;
  title: string;
  description: string | null;
  visibility: string;
  /** Set while a moderator's take-down stands — private, and locked there. */
  hiddenAt: string | null; // ISO
  /** Attached Director performance (canonical JSON), or null. */
  performanceJson: string | null;
  createdAt: string; // ISO
  username: string | null;
  displayUsername: string | null;
  likeCount: number;
  viewerLiked: boolean;
};

export default function DeckDetailClient({
  deck,
  items,
  isOwner = false,
  isAdmin = false,
}: {
  deck: DeckView;
  items: DeckPageItem[];
  isOwner?: boolean;
  /** Moderator: may take this deck off the wall, or restore it. */
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [perfOpen, setPerfOpen] = useState(false);
  const [confirmCopy, setConfirmCopy] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const { patternsUrl } = useDeviceHost();
  // Stills on a phone, as on the wall.
  const isMobile = useIsMobile();

  // patternsUrl needs `window` and answers "#" without it. The other callers
  // only render after a build has finished, so they are always past that;
  // this button is in the server-rendered markup, where "#" is what gets
  // written into the HTML and hydration has no state change to correct it.
  // This subscribes to nothing and only differs between server and client,
  // which is precisely the re-render that fills the address in.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const playable = items.filter((item) => item.pattern !== null);

  // The pack's one address: what "Download .zip" fetches, what Share copies,
  // and what the board is told to fetch by "Install to my board". Its route
  // puts the pack together from modules compiled once per header, so a first
  // download may wait a few seconds for a compile and every one after it is
  // immediate — useZipDownload polls that wait instead of spinning on it.
  const packUrl = communityApiUrl(`/api/community/decks/${deck.id}/zip`);
  // The share panel shows this, so it has to be the whole address rather than
  // a path — it is going into somebody else's Discord, not back into this app.
  const absolutePackUrl = hydrated ? new URL(packUrl, window.location.origin).toString() : packUrl;
  const pack = useZipDownload(packUrl, "deck");
  const downloadPack = async () => {
    // Whoever asks for the file needs the steps that go with it.
    setStepsOpen(true);
    if (await pack.download()) {
      captureEvent("deck_pack_downloaded", { deckId: deck.id, patterns: playable.length });
    }
  };

  // What a person sharing a deck actually needs: the address, not the file.
  //
  // The pack has lived at a stable URL since it was built, and the comment on
  // the download button has said "this is also the link you paste somewhere"
  // the whole time — but there was no way to get it out of the page. You
  // could only download the .zip and re-upload it wherever you were sharing,
  // which is the thing hosting it was supposed to remove.
  //
  // Copying also kicks the compile off. Modules nobody has asked for yet are
  // compiled on first request, and that first request should be the person
  // who chose to share it rather than the stranger who clicked their link.
  // The status form of the address does that without downloading the pack.
  const copyPackLink = async (): Promise<boolean> => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(absolutePackUrl);
      copied = true;
      captureEvent("deck_pack_link_copied", { deckId: deck.id });
    } catch {
      // The modal shows the address as selectable text, so a refused
      // clipboard is a smaller failure here than it looks.
      copied = false;
    }
    // Fire-and-forget either way: the address is on screen and works
    // regardless. This only decides whether the recipient waits for a compile.
    // Cookie-less, because the route is public and answers with a wildcard
    // origin, which a browser will not pair with credentials.
    void fetch(zipStatusUrl(packUrl), { credentials: "omit", cache: "no-store" }).catch(() => {});
    return copied;
  };

  const patch = async (body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(communityApiUrl(`/api/community/decks/${deck.id}`), {
        method: "PATCH",
        ...COMMUNITY_FETCH_INIT,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Could not save.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Network error — is the community server reachable?");
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Pull each pattern's CURRENT header (the deck stores ids, not code) and
  // load the lot into the working deck, keeping this deck's order. Patterns
  // that lost their header since — or went away — are skipped and counted.
  const loadIntoWorkingDeck = async (): Promise<number> => {
    setBusy(true);
    setNote(null);
    setError(null);
    try {
      const collected: CollectedPattern[] = [];
      let skipped = 0;
      for (const item of items) {
        if (!item.pattern) {
          skipped += 1;
          continue;
        }
        try {
          const response = await fetch(
            communityApiUrl(`/api/community/patterns/${item.pattern.id}/header`),
            COMMUNITY_FETCH_INIT,
          );
          const payload = (await response.json()) as { codeCpp?: string };
          if (!response.ok || !payload.codeCpp) {
            skipped += 1;
            continue;
          }
          collected.push({
            patternId: item.pattern.id,
            title: item.pattern.title,
            code: payload.codeCpp,
            // The slot's own source, so a copied deck draws in the dock too.
            js: item.pattern.code,
          });
        } catch {
          skipped += 1;
        }
      }
      if (collected.length === 0) {
        setError("Nothing to copy — none of these patterns has a firmware header right now.");
        return 0;
      }
      deckReplace(collected);
      captureEvent("community_deck_copied", { deck_id: deck.id, patterns: collected.length });
      setNote(
        `Loaded ${collected.length} pattern${collected.length === 1 ? "" : "s"} into your deck` +
          (skipped > 0 ? ` — ${skipped} skipped (missing or no firmware header).` : "."),
      );
      return collected.length;
    } finally {
      setBusy(false);
    }
  };

  /** Both buttons overwrite the visitor's own working deck, which may be an
   *  arrangement they spent time on — so both ask twice. One shared latch:
   *  confirming for one and then pressing the other still only replaces the
   *  deck once, deliberately. */
  const guarded = (run: () => Promise<void>) => async () => {
    if (deckItems().length > 0 && !confirmCopy) {
      setConfirmCopy(true);
      window.setTimeout(() => setConfirmCopy(false), 4000);
      return;
    }
    setConfirmCopy(false);
    await run();
  };

  const copyToMine = guarded(async () => {
    await loadIntoWorkingDeck();
  });

  // Copy, then hand straight to the builder. Two steps under the hood, because
  // the build runs off the working deck — but one press from here, since "put
  // this set on my board" is the reason a shared deck exists at all.
  const sendToBoard = guarded(async () => {
    if ((await loadIntoWorkingDeck()) > 0) openDeckPanel();
  });

  const replaceFromWorkingDeck = async () => {
    const working = deckItems();
    if (working.length === 0) {
      setError("Your working deck is empty — add patterns to it first.");
      return;
    }
    if (!confirmReplace) {
      setConfirmReplace(true);
      window.setTimeout(() => setConfirmReplace(false), 4000);
      return;
    }
    setConfirmReplace(false);
    const ok = await patch({ patternIds: working.map((item) => item.patternId) });
    if (ok) setNote(`Contents replaced with your working deck (${working.length} patterns).`);
  };

  const remove = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      window.setTimeout(() => setConfirmDelete(false), 4000);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(communityApiUrl(`/api/community/decks/${deck.id}`), {
        method: "DELETE",
        ...COMMUNITY_FETCH_INIT,
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setError(payload.error ?? "Could not delete the deck.");
        return;
      }
      router.push("/community/decks");
      router.refresh();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.deckPage}>
      <Link href="/community/decks" className={styles.breadcrumb}>
        ← Decks
      </Link>

      <div className={styles.metaBlock}>
        <div className={styles.deckHead}>
          <div className={styles.deckHeadTitle}>
            <h1>{deck.title}</h1>
            <span className={styles.deckByline}>
              <span>
                by{" "}
                <Link href={`/community/u/${deck.username ?? ""}`}>
                  @{deck.displayUsername ?? deck.username ?? "unknown"}
                </Link>
              </span>
              <span>· {items.length} {items.length === 1 ? "slot" : "slots"}</span>
              <span>· {deck.createdAt.slice(0, 10)}</span>
              {deck.visibility !== "public" && (
                <span
                  className={styles.visChip}
                  title={
                    deck.hiddenAt
                      ? "Made private by a moderator"
                      : deck.visibility === "private"
                        ? "Private — only you can open this page"
                        : "Unlisted — off the deck feed, anyone with this link can open it"
                  }
                >
                  {deck.visibility}
                </span>
              )}
              {!isOwner && (
                <button
                  type="button"
                  className={styles.reportLink}
                  onClick={() => setReportOpen(true)}
                >
                  Report
                </button>
              )}
            </span>
          </div>

          <span className={styles.ownerBarSpacer} />

          <LikeButton
            kind="deck"
            id={deck.id}
            initialCount={deck.likeCount}
            initialLiked={deck.viewerLiked}
          />
          <button
            type="button"
            className={styles.btn}
            disabled={busy || playable.length === 0}
            title="Load these patterns, in this order, into your own working deck"
            onClick={() => void copyToMine()}
          >
            {confirmCopy ? "Press again — this replaces your deck" : "Copy into my deck"}
          </button>
          {/* Onto a board, in this order — the thing a deck exists for.
              Two routes to it, and only ever one of them shown.

              A public deck has a pack served from a stable URL, so the board
              fetches it directly: no sign-in, no working deck, no build
              queue. Anything else has no pack to fetch, so it goes the long
              way — into your working deck, where the panel can build it once
              you are signed in. Offering both at once was three buttons for
              one intention. */}
          {/* Share is the link; the file sits beside it for everybody.

              On 2026-08-12 the download went behind Share, on the reasoning
              that a visitor never needs the file — the board fetches the pack
              itself. That holds only while the browser can reach the board.
              Somebody on a VPN cannot, and for them the .zip is the only way
              in; hiding it behind a panel labelled "Share" made the one route
              that worked for them the hardest to find. So the download is in
              the row, for owner and visitor alike, and Share keeps the link. */}
          {deck.visibility === "public" && (
            <button
              type="button"
              className={styles.btn}
              disabled={playable.length === 0}
              title="Get a link to this deck's pack that anyone can install from"
              onClick={() => setShareOpen(true)}
            >
              Share
            </button>
          )}
          {deck.visibility === "public" && (
            <button
              type="button"
              className={styles.btn}
              disabled={playable.length === 0 || pack.busy}
              title="Download the pack — modules and running order — to drop on your board's Patterns page"
              onClick={() => void downloadPack()}
            >
              {pack.busy ? "Preparing…" : "Download .zip"}
            </button>
          )}
          {deck.visibility === "public" ? (
            <a
              className={styles.btnAccentLink}
              href={
                hydrated && playable.length > 0
                  ? patternsUrl(`/api/community/decks/${deck.id}/zip`)
                  : undefined
              }
              aria-disabled={!hydrated || playable.length === 0}
              title="Open your board's Patterns page with this deck queued — no sign-in needed"
            >
              Install to my board
            </a>
          ) : (
            <button
              type="button"
              className={styles.btnAccent}
              disabled={busy || playable.length === 0}
              title="Load this deck and build it as loadable modules for your board"
              onClick={() => void sendToBoard()}
            >
              {confirmCopy ? "Press again" : "Send to my board"}
            </button>
          )}
        </div>

        {/* What the buttons above answer with, next to them. */}
        {deck.visibility === "public" && playable.length > 0 && (
          <ZipProgress
            kind="deck"
            phase={pack.phase}
            status={pack.status}
            error={pack.error}
            detail={pack.detail}
            waited={pack.waited}
            expectedS={pack.expectedS}
          />
        )}
        {note && <div className={styles.formNote}>{note}</div>}
        {error && <div className={styles.formError}>{error}</div>}

        {deck.description && <p className={styles.metaDescription}>{deck.description}</p>}

        {(() => {
          const perf = summarizePerformanceJson(deck.performanceJson);
          if (!perf) return null;
          const m = Math.floor(perf.seconds / 60);
          const s = perf.seconds % 60;
          return (
            <p className={styles.metaDescription}>
              ♦ Includes a timed performance — “{perf.title}” ({perf.cues} cues,{" "}
              {m}:{s < 10 ? `0${s}` : s}). It installs with the pack and plays from the
              device&rsquo;s Sequences page.
            </p>
          );
        })()}

        {/* Open, the steps are 161px between the buttons and the patterns, and
            324px on a phone. One line stands for them until they are asked for. */}
        {deck.visibility === "public" && playable.length > 0 && (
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
        )}

        {/* A deck has no comments, so the reason — if there was one — is in
            the author's alerts only. */}
        {isOwner && deck.hiddenAt && (
          <p className={styles.warnNote}>
            A moderator made this deck private on {deck.hiddenAt.slice(0, 10)}, so it is off the
            wall: only you and moderators can open it, and it stays that way until a moderator
            restores it. If they gave a reason, it is in your alerts.
          </p>
        )}

        {!isOwner && isAdmin && (
          <ModerateVisibility
            kind="deck"
            id={deck.id}
            visibility={deck.visibility}
            hiddenAt={deck.hiddenAt}
          />
        )}

        {isOwner && (
          <div className={styles.ownerBar}>
            <label className={styles.deckVisControl}>
              <span>Who can see it?</span>
              <select
                value={deck.visibility}
                disabled={busy || deck.hiddenAt !== null}
                title={deck.hiddenAt ? "A moderator made this deck private" : undefined}
                onChange={(event) => void patch({ visibility: event.target.value as Visibility })}
              >
                {VISIBILITY_VALUES.map((value) => (
                  <option key={value} value={value}>
                    {VISIBILITY_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={styles.btn} onClick={() => setEditOpen(true)}>
              Edit details
            </button>
            <button
              type="button"
              className={styles.btn}
              title="Attach a Director performance — the .pfs table ships inside this deck's pack and installs with it"
              onClick={() => setPerfOpen(true)}
            >
              {deck.performanceJson ? "Performance…" : "Attach performance"}
            </button>
            <button
              type="button"
              className={styles.btn}
              disabled={busy}
              title="Overwrite this deck's contents with your current working deck, in its order"
              onClick={() => void replaceFromWorkingDeck()}
            >
              {confirmReplace ? "Press again to replace contents" : "Replace with my working deck"}
            </button>
            <span className={styles.ownerBarSpacer} />
            <button
              type="button"
              className={styles.btnDanger}
              disabled={busy}
              onClick={() => void remove()}
            >
              {confirmDelete ? "Press again to delete" : "Delete deck"}
            </button>
          </div>
        )}

      </div>

      <ol className={styles.deckSlots}>
        {items.map((item) => (
          <li key={`${item.position}-${item.patternId}`} className={styles.deckSlot}>
            <span className={styles.deckSlotIndex}>{item.position + 1}</span>
            {item.pattern ? (
              <PatternCard item={item.pattern} interactive={!isMobile} />
            ) : (
              <div className={styles.deckGap}>
                <span className={styles.deckGapTitle}>{item.titleSnapshot || "Untitled"}</span>
                <span className={styles.deckGapReason}>
                  {item.gap === "private"
                    ? "made private by its author"
                    : item.gap === "hidden"
                      ? "made private by a moderator"
                      : "removed by its author"}
                </span>
              </div>
            )}
          </li>
        ))}
      </ol>

      <p className={styles.profileFootNote}>
        A removed pattern keeps its slot — the arrangement is the deck author&rsquo;s work; the
        pattern was its author&rsquo;s. Open a card for its licence and credits.
      </p>

      {reportOpen && (
        <ReportModal
          targetType="deck"
          targetId={deck.id}
          targetLabel={deck.title}
          onClose={() => setReportOpen(false)}
        />
      )}

      {shareOpen && (
        <ShareDeckPackModal
          packUrl={absolutePackUrl}
          installUrl={
            hydrated && playable.length > 0
              ? patternsUrl(`/api/community/decks/${deck.id}/zip`)
              : null
          }
          onCopyLink={copyPackLink}
          // The same download as the button in the row, not a second one: the
          // panel closes so its progress and any skipped slots show on the
          // page, where the row that owns them is.
          onDownload={() => {
            setShareOpen(false);
            void downloadPack();
          }}
          onClose={() => setShareOpen(false)}
        />
      )}

      {editOpen && (
        <EditDeckModal
          deckId={deck.id}
          initialTitle={deck.title}
          initialDescription={deck.description}
          onSaved={() => {
            setEditOpen(false);
            router.refresh();
          }}
          onClose={() => setEditOpen(false)}
        />
      )}

      {perfOpen && (
        <PerformanceModal
          deckId={deck.id}
          initialJson={deck.performanceJson}
          onSaved={() => {
            setPerfOpen(false);
            router.refresh();
          }}
          onClose={() => setPerfOpen(false)}
        />
      )}
    </div>
  );
}

// A Director performance rides the deck's pack as the .pfs table — the file
// the Director opens and saves, and the file the panel's Sequences page
// plays. Author it there, drop it here. The server re-validates against the
// device's limits, so a save that succeeds is one the panel will load.
function PerformanceModal({
  deckId,
  initialJson,
  onSaved,
  onClose,
}: {
  deckId: string;
  initialJson: string | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [json, setJson] = useState(initialJson ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cardRef = useDialog<HTMLDivElement>(onClose);
  const closeOnBackdrop = useBackdropClose(onClose);

  const send = async (value: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(communityApiUrl(`/api/community/decks/${deckId}`), {
        method: "PATCH",
        ...COMMUNITY_FETCH_INIT,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ performanceJson: value }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Could not save.");
        return;
      }
      onSaved();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  };

  // Either half of a Director save — the packed .pfs is decoded back to the
  // editable timeline, which is what the deck stores and re-encodes for packs.
  const pickFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    void readPerformanceFile(file).then((result) => {
      if (result.ok) setJson(result.json);
      else setError(result.error);
    });
  };

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" {...closeOnBackdrop}>
      <div
        ref={cardRef}
        tabIndex={-1}
        className={styles.modalCard}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <span>Deck performance</span>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className={styles.modalBody}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Load a .pfs table</span>
            <input
              type="file"
              accept=".pfs,.json,application/json,application/octet-stream"
              onChange={(event) => pickFile(event.target.files?.[0])}
            />
            <span className={styles.fieldHint}>
              Unpacked into the timeline below so you can see what you are attaching. It
              ships in this deck&apos;s pack and installs with it. Older <code>.json</code>{" "}
              exports still load.
            </span>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Performance JSON</span>
            <textarea
              className={styles.textInput}
              rows={10}
              value={json}
              spellCheck={false}
              placeholder='{"version":1,"title":"Sunset Set","timeline":[{"t":0,"pattern":"Origin"},{"t":0,"param":[500,500,500,500]}]}'
              onChange={(event) => setJson(event.target.value)}
            />
          </label>
          {error && <div className={styles.formError}>{error}</div>}
          <button
            type="button"
            className={styles.btnAccent}
            disabled={busy || json.trim().length === 0}
            onClick={() => void send(json)}
          >
            {busy ? "Saving…" : "Save performance"}
          </button>
          {initialJson && (
            <button type="button" className={styles.btnDanger} disabled={busy} onClick={() => void send(null)}>
              Detach performance
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Title and description only — visibility and contents have their own
// controls on the page, where their consequences are visible.
function EditDeckModal({
  deckId,
  initialTitle,
  initialDescription,
  onSaved,
  onClose,
}: {
  deckId: string;
  initialTitle: string;
  initialDescription: string | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The title field takes the focus, as its autoFocus did, and the hook sees
  // the Edit details button first so the focus goes back to it on close.
  const titleRef = useDialog<HTMLInputElement>(onClose);
  const closeOnBackdrop = useBackdropClose(onClose);

  const save = async () => {
    const trimmed = title.trim();
    setError(null);
    if (trimmed.length === 0 || trimmed.length > TITLE_MAX) {
      setError(`Title is required (max ${TITLE_MAX} characters).`);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(communityApiUrl(`/api/community/decks/${deckId}`), {
        method: "PATCH",
        ...COMMUNITY_FETCH_INIT,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed, description }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Could not save.");
        return;
      }
      onSaved();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" {...closeOnBackdrop}>
      <div className={styles.modalCard} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <span>Edit deck details</span>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className={styles.modalBody}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Title</span>
            <input
              ref={titleRef}
              className={styles.textInput}
              value={title}
              maxLength={TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Description (optional)</span>
            <textarea
              className={styles.textInput}
              rows={4}
              value={description}
              maxLength={DESCRIPTION_MAX}
              placeholder="What is this set for — a mood, a place, a night?"
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          {error && <div className={styles.formError}>{error}</div>}
          <button type="button" className={styles.btnAccent} disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save details"}
          </button>
        </div>
      </div>
    </div>
  );
}
