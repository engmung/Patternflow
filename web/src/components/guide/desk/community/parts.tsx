"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import HeartIcon from "@/components/community/HeartIcon";
import { knobSetupFromCode } from "@/lib/community/knobs";
import { knobWheelValue, normalizeKnob, wheelCarry, wheelNotch } from "@/lib/pattern/controls";
import { describeMatrixShape, matrixFromCode } from "@/lib/pattern/matrix";
import cs from "@/components/community/Community.module.css";
import { deskSignal } from "../deskStore";
import type { GuideLang } from "../../store";
import { COMMUNITY_SIGNAL } from "./handle";
import { attachScreen, type ScreenCtl } from "./live";
import { DECK_MAX, patternById, type PracticeDeck, type PracticePattern } from "./data";
import { usePractice } from "./state";
import { PRACTICE_WORDS, type NoteKey } from "./words";
import ps from "./Practice.module.css";

// The practice community's small parts: a pattern on its screen, the wall's
// card (components/community/PatternCard.tsx, rebuilt on local state), the
// link the real site's <Link>s become, and the practice's own note.

/** What a card drags onto the deck bar (the real one is lib/community/deck.ts DECK_DRAG_TYPE). */
export const PRACTICE_DRAG_TYPE = "application/x-patternflow-practice";

/**
 * The real site's links, here: an <a> (so the community's `a` styles apply
 * and the keyboard reaches it) that stays on this page and does `go`.
 */
export function PLink({
  go,
  className,
  children,
  pc,
  active,
  current = false,
  title,
}: {
  go: () => void;
  className?: string;
  children: ReactNode;
  /** A name for the tutorial to find it by (data-pc). */
  pc?: string;
  /** The real link's data-active, when it has one. */
  active?: boolean;
  /** It is the page shown (aria-current). */
  current?: boolean;
  title?: string;
}) {
  return (
    <a
      href="#practice"
      className={className}
      data-pc={pc}
      data-active={active}
      aria-current={current ? "page" : undefined}
      title={title}
      onClick={(e) => {
        e.preventDefault();
        go();
      }}
    >
      {children}
    </a>
  );
}

/** A pattern on a canvas, turned a quarter for the 1:2 wells as the real cards turn it. */
export function Screen({
  skey,
  code,
  knobs,
  playing = false,
}: {
  skey: string;
  code: string;
  knobs?: number[];
  playing?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ctl = useRef<ScreenCtl | null>(null);
  const setup = useMemo(() => knobSetupFromCode(code), [code]);
  const values = knobs ?? setup.values;
  const rotate = describeMatrixShape(matrixFromCode(code)) === "landscape";
  // The first knobs and play state, for attaching; later ones go through set().
  const first = useRef({ values, playing });

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    ctl.current = attachScreen(c, {
      key: skey,
      code,
      knobs: first.current.values,
      ranges: setup.ranges,
      playing: first.current.playing,
    });
    return () => {
      ctl.current?.detach();
      ctl.current = null;
    };
  }, [skey, code, setup]);

  useEffect(() => {
    ctl.current?.set({ knobs: values, playing });
  }, [values, playing]);

  return (
    <div className={rotate ? cs.screenRotator : cs.screenUpright}>
      <canvas ref={ref} className={ps.canvas} aria-hidden="true" />
    </div>
  );
}

// The card's + and −, as PatternCard draws them.
function PlusMinusIcon({ minus }: { minus: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width={15} height={15} aria-hidden="true" focusable="false">
      <path d={minus ? "M3.6 8h8.8" : "M3.6 8h8.8M8 3.6v8.8"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

/** The heart in a card's corner, a pattern's or a deck's. The card is a link, so it keeps its press to itself. */
function Heart({ id, kind, className }: { id: string; kind: "pattern" | "deck"; className: string }) {
  const liked = usePractice((s) => Boolean(s.liked[id]));
  return (
    <button
      type="button"
      className={`${cs.cardDeckBtn} ${ps.cornerBtn} ${className} ${liked ? cs.cardLikeBtnOn : ""}`}
      title={liked ? "Liked — click to unlike" : `Like this ${kind}`}
      aria-pressed={liked}
      aria-label={liked ? `Unlike this ${kind}` : `Like this ${kind}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        usePractice.getState().toggleLike(id);
      }}
    >
      <HeartIcon filled={liked} />
    </button>
  );
}

/** The count and its press on a pattern's or a deck's page (LikeButton). Only the reader is here to like anything. */
export function LikeButton({ id, kind }: { id: string; kind: "pattern" | "deck" }) {
  const liked = usePractice((s) => Boolean(s.liked[id]));
  return (
    <button
      type="button"
      className={`${cs.likeButton}${liked ? ` ${cs.likeButtonOn}` : ""}`}
      aria-pressed={liked}
      aria-label={liked ? `Unlike this ${kind}` : `Like this ${kind}`}
      onClick={() => usePractice.getState().toggleLike(id)}
    >
      <span aria-hidden="true">LIK</span>
      <span>{String(liked ? 1 : 0).padStart(2, "0")}</span>
    </button>
  );
}

/** One notch of a card's knob, as the wheel turns it (PatternCard handleWheel: a 25th of its range). */
function turnKnob(id: string, ranges: Array<[number, number]>, k: number, dir: 1 | -1) {
  const st = usePractice.getState();
  const next = st.knobsOf(id).slice();
  const range = ranges[k] ?? [0, 1];
  next[k] = knobWheelValue(next[k] ?? range[0], range, dir);
  st.setKnobs(id, next);
  deskSignal(COMMUNITY_SIGNAL.turned);
}

/** The card's outer box: a link to the pattern's page, or a plain box for one that has none. */
function CardRoot({
  linked,
  boxRef,
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & { linked: boolean; boxRef: RefObject<HTMLElement | null> }) {
  if (!linked) {
    return (
      <div ref={boxRef as RefObject<HTMLDivElement | null>} {...rest}>
        {children}
      </div>
    );
  }
  return (
    <a ref={boxRef as RefObject<HTMLAnchorElement | null>} href="#practice" {...rest}>
      {children}
    </a>
  );
}

/**
 * One wall card, as components/community/PatternCard.tsx: it plays while the
 * mouse is on it, the wheel over its screen turns the knob under the pointer
 * (the screen is K1–K4, left to right), + puts a pattern with a .h in the
 * deck, and the card drags onto the deck bar. The heart is local.
 *
 * Not `linked` is a pattern in Basics: it plays and turns its knobs, and has
 * no page to open, no + and no heart.
 */
export function PatternCard({ p, linked = true }: { p: PracticePattern; linked?: boolean }) {
  const setup = useMemo(() => knobSetupFromCode(p.code), [p.code]);
  const knobs = usePractice((s) => s.knobs[p.id]) ?? setup.values;
  const inDeck = usePractice((s) => s.deck.includes(p.id));
  const liked = usePractice((s) => Boolean(s.liked[p.id]));
  const demo = usePractice((s) => (s.demo && s.demo.id === p.id ? s.demo : null));
  const [hovered, setHovered] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [overlayPos, setOverlayPos] = useState<"bottom" | "top">("bottom");
  const [activeKnob, setActiveKnob] = useState(0);
  const [deckNote, setDeckNote] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const live = useRef({ activeKnob });
  useEffect(() => {
    live.current = { activeKnob };
  });

  // The wheel belongs to the knobs on a card (PatternCard's non-passive
  // listener: preventDefault is the point). Ctrl+wheel passes to the wall, and
  // so does a scroll that was under way before the card came to the pointer.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const carry = wheelCarry();
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || !e.cancelable) return;
      e.preventDefault();
      if (!thumbRef.current?.contains(e.target as Node)) return;
      const notch = wheelNotch(e, carry);
      if (notch !== 0) turnKnob(p.id, setup.ranges, live.current.activeKnob, notch);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [p.id, setup]);

  /** The knob under the pointer, and the half of the screen it leaves free. */
  const follow = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
    const y = Math.max(0, Math.min(r.height, e.clientY - r.top));
    setActiveKnob(Math.min(3, Math.floor((x / r.width) * 4)));
    const fy = y / r.height;
    if (fy > 0.55) setOverlayPos("top");
    else if (fy < 0.45) setOverlayPos("bottom");
  };

  const lit = hovered || demo !== null;
  const overlayShowing = (hovered && onScreen) || demo !== null;
  const pos = demo ? "top" : overlayPos;
  const k = demo ? 0 : activeKnob;
  const edge = overlayShowing && pos === "bottom" ? cs.deckTop : cs.deckBottom;
  const noteEdge = overlayShowing && pos === "bottom" ? cs.deckNoteTop : cs.deckNoteBottom;
  const label = setup.labels[k] ?? `Knob ${k + 1}`;
  const value = knobs[k] ?? 0;
  const norm = normalizeKnob(value, setup.ranges[k] ?? [0, 1]);

  const canCollect = linked && p.hasCpp;
  const open = () => usePractice.getState().go({ kind: "pattern", id: p.id });
  const stop = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <CardRoot
      linked={linked}
      boxRef={rootRef}
      className={`${cs.card} ${lit ? ps.lit : ""}`}
      data-pc-card={p.id}
      onClick={(e) => {
        if (!linked) return;
        e.preventDefault();
        open();
      }}
      // The keyboard's wheel (the practice's own addition): ↑ ↓ turn K1 while the card has focus.
      onKeyDown={(e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        turnKnob(p.id, setup.ranges, 0, e.key === "ArrowUp" ? 1 : -1);
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setOnScreen(false);
        setOverlayPos("bottom");
      }}
      onDragStart={(e) => {
        if (!canCollect) return;
        e.dataTransfer.setData(PRACTICE_DRAG_TYPE, p.id);
        e.dataTransfer.effectAllowed = "copy";
      }}
    >
      <div
        ref={thumbRef}
        className={`${cs.cardThumb} ${ps.thumb}`}
        data-pc-screen={p.id}
        onMouseEnter={(e) => {
          setOnScreen(true);
          follow(e);
        }}
        onMouseLeave={() => setOnScreen(false)}
        onMouseMove={follow}
      >
        {p.hasCpp && (
          <span className={cs.cardHwBadge} title="Hardware ready — ships a .h firmware header" data-pc="hw">
            .h
          </span>
        )}
        <Screen skey={p.id} code={p.code} knobs={knobs} playing={lit} />

        {canCollect && (
          <button
            type="button"
            className={`${cs.cardDeckBtn} ${ps.cornerBtn} ${edge} ${inDeck ? cs.cardDeckBtnOn : ""}`}
            title={inDeck ? "In your deck — click to remove" : "Add to your deck"}
            aria-label={inDeck ? "Remove from your deck" : "Add to your deck"}
            data-pc-plus={p.id}
            onClick={(e) => {
              stop(e);
              const st = usePractice.getState();
              if (st.deck.includes(p.id)) {
                st.remove(p.id);
                return;
              }
              if (st.add(p.id)) deskSignal(COMMUNITY_SIGNAL.added);
              else {
                setDeckNote(`A deck holds ${DECK_MAX} patterns — that is what fits in one build. Take one out to make room.`);
                window.setTimeout(() => setDeckNote(null), 2500);
              }
            }}
          >
            <PlusMinusIcon minus={inDeck} />
          </button>
        )}
        {linked && <Heart id={p.id} kind="pattern" className={`${canCollect ? cs.cardLikeBtnBeside : ""} ${edge}`} />}
        {deckNote && <span className={`${cs.cardDeckNote} ${noteEdge}`}>{deckNote}</span>}

        <div
          className={`${cs.knobOverlay} ${pos === "top" ? cs.overlayTop : cs.overlayBottom}`}
          style={{ opacity: overlayShowing ? 1 : 0, pointerEvents: "none" }}
          aria-hidden="true"
        >
          <div className={cs.knobZoneBarInMeta}>
            {setup.labels.map((_, i) => (
              <div key={i} className={`${cs.knobSegmentInMeta} ${i === k ? cs.activeKnobSegment : ""}`}>
                <span>K{i + 1}</span>
              </div>
            ))}
          </div>
          <div className={cs.metaKnobStatus}>
            <div className={cs.metaKnobInfoRow}>
              <span className={cs.metaKnobLabel}>
                K{k + 1} {label}
              </span>
              <strong className={cs.metaKnobVal}>{value}</strong>
            </div>
            <div className={cs.metaKnobTrack}>
              <div className={cs.metaKnobFill} style={{ width: `${Math.round(norm * 100)}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className={cs.cardMeta}>
        <div className={cs.cardTitle}>
          <span className={cs.cardTitleText} data-pc-title={p.id}>
            {p.title}
          </span>
        </div>
        <div className={cs.cardByline}>
          <span className={cs.userLink}>
            {linked && "@"}
            {p.handle}
          </span>
          <span className={cs.cardStats}>{liked && <span title="1 like">LIK 01</span>}</span>
        </div>
      </div>
    </CardRoot>
  );
}

/** A deck on the shelf, as components/community/DeckCard.tsx: five cells of its first patterns, stills, and a heart. */
export function DeckCard({ d }: { d: PracticeDeck }) {
  const liked = usePractice((s) => Boolean(s.liked[d.id]));
  const shown = d.patterns.slice(0, 4);
  const more = d.patterns.length - shown.length;
  const blanks = Math.max(0, 5 - shown.length - (more > 0 ? 1 : 0));
  return (
    <a
      href="#practice"
      className={cs.deckCard}
      data-pc-deck={d.id}
      onClick={(e) => {
        e.preventDefault();
        usePractice.getState().go({ kind: "deck", id: d.id });
      }}
    >
      <div className={cs.deckStrip}>
        {shown.map((id, i) => (
          <div key={`${i}-${id}`} className={cs.deckStripSlot}>
            {/* Keyed by pattern, so its still is made once for every strip and card it is on. */}
            <Screen skey={id} code={patternById(id)!.code} />
          </div>
        ))}
        {more > 0 && <span className={cs.deckStripMore}>+{more}</span>}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank-${i}`} className={cs.deckStripBlank} aria-hidden="true" />
        ))}
        <Heart id={d.id} kind="deck" className={cs.deckBottom} />
      </div>
      <div className={cs.deckCardMeta}>
        <span className={cs.deckCardTitleRow}>
          <span className={cs.deckCardTitle}>{d.title}</span>
          <span className={cs.deckCardSlots}>
            {d.patterns.length} slot{d.patterns.length === 1 ? "" : "s"}
          </span>
        </span>
        {d.description && <span className={cs.deckCardDesc}>{d.description}</span>}
        <span className={cs.deckCardByline}>
          <span className={cs.deckCardUser}>{d.by}</span>
          <span className={cs.deckCardStats}>{liked && <span title="1 like">LIK 01</span>}</span>
        </span>
      </div>
    </a>
  );
}

/** The practice's own note: what would happen for real, and that here nothing did. */
export function PracticeNote({
  lang,
  noteKey,
  n,
  inline = false,
  onClose,
}: {
  lang: GuideLang;
  noteKey: NoteKey;
  n: number;
  inline?: boolean;
  onClose?: () => void;
}) {
  const w = PRACTICE_WORDS[lang];
  return (
    <div className={`${ps.note} ${inline ? ps.noteInline : ""}`} role="status" data-pc-note={noteKey}>
      <span className={ps.noteTag}>{w.tag}</span>
      <span className={ps.noteText}>{w.note(noteKey, n)}</span>
      {onClose && (
        <button type="button" className={ps.noteClose} onClick={onClose} aria-label={w.close}>
          ✕
        </button>
      )}
    </div>
  );
}
