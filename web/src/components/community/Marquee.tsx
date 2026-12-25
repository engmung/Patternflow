"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useNearScreen } from "@/lib/hooks/useNearScreen";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import PatternCanvas from "./PatternCanvas";
import type { PatternCardItem } from "./PatternCard";
import styles from "./Community.module.css";

// The stage. Five panels edge to edge at the top of /community: the first says
// what this place is, the other four are patterns, playing.
//
// They play in turns, from the left, and the panel under the pointer takes the
// turn. All four stood still until 25 December 2026 under a headline that says
// "playing live", unless a pointer found them. One at a time, because a
// running pattern is a document of its own drawing 60 frames a second.
//
// It is a marquee in the theatre sense, not the scrolling-text one — nothing
// moves except the patterns themselves. The intro panel keeps a dimmed pattern
// behind its text so even the sentence explaining the wall is standing on one.

/** How long a panel plays before the next one has its turn. */
const TURN_MS = 8000;

export default function Marquee({ items }: { items: PatternCardItem[] }) {
  const [backdrop, ...rest] = items;
  const panels = rest.slice(0, 4);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const onScreen = useNearScreen(stripRef, "0px");
  const holdStill = useReducedMotion();
  const [turn, setTurn] = useState(0);
  const [pointed, setPointed] = useState<number | null>(null);
  const turning = onScreen && !holdStill;

  useEffect(() => {
    if (!turning || pointed !== null) return;
    const timer = window.setInterval(() => {
      // A window under 1100px draws two of the four (Community.module.css).
      const drawn = [...(stripRef.current?.querySelectorAll<HTMLElement>("[data-panel]") ?? [])];
      const shown = drawn.filter((panel) => panel.offsetWidth > 0).length;
      setTurn((current) => (current + 1) % Math.max(1, shown));
    }, TURN_MS);
    return () => window.clearInterval(timer);
  }, [turning, pointed]);

  const playing = pointed ?? (turning ? turn : null);

  return (
    <div className={styles.marquee} ref={stripRef}>
      <div className={`${styles.marqueePanel} ${styles.marqueeIntro}`}>
        {backdrop && (
          <div className={styles.marqueeIntroArt} aria-hidden="true">
            <PatternCanvas code={backdrop.code} title="" className={styles.canvasFill} />
          </div>
        )}
        <div className={styles.marqueeIntroBody}>
          <span className={styles.marqueeKicker}>The wall</span>
          <h1 className={styles.marqueeTitle}>Patterns people made, playing live.</h1>
          {/* Two ways in, and the stylesheet shows the one this screen has. */}
          <p className={styles.marqueeBody}>
            Every Patternflow plays every pattern here.{" "}
            <span className={styles.marqueeForPointer}>
              Hover to play, scroll on a screen to turn its knobs, open one to edit its code.
            </span>
            <span className={styles.marqueeForTouch}>
              Open one to play it, turn its knobs and edit its code.
            </span>{" "}
            No account.
          </p>
          {/* An anchor, not a route: the wall is the rest of this page. */}
          <a href="#wall" className={styles.marqueeLink}>
            Browse the wall <span aria-hidden="true">↓</span>
          </a>
        </div>
      </div>

      {panels.map((item, index) => (
        <Link
          key={item.id}
          href={`/community/p/${item.id}`}
          className={styles.marqueePanel}
          data-panel
          onMouseEnter={() => setPointed(index)}
          // It keeps the turn it took, and the next one follows from there.
          onMouseLeave={() => {
            setPointed(null);
            setTurn(index);
          }}
        >
          <PatternCanvas
            code={item.code}
            title={item.title}
            live
            playing={playing === index}
            className={styles.canvasFill}
          />
          {/* No .h badge here. The marquee is the argument that this place is
              worth looking at, not a spec sheet — the wall two screens down is
              where a badge helps you filter. */}
          <span className={styles.marqueeCaption}>
            <b>{item.title}</b>
            <span>@{item.displayUsername ?? item.username ?? "unknown"}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
