"use client";

import { useIsMobile } from "@/lib/hooks/useMediaQuery";
import PatternCard, { type PatternCardItem } from "./PatternCard";
import styles from "./Community.module.css";

// Somebody's patterns, on their profile. The wall's cards, and like the wall's
// they are stills on a phone: nothing hovers there, and each card near the
// screen was starting a sandbox that could never play.

export default function PatternGrid({ items }: { items: PatternCardItem[] }) {
  const isMobile = useIsMobile();
  return (
    <div className={`${styles.profileGrid} ${styles.oneAuthor}`}>
      {items.map((item) => (
        <PatternCard key={item.id} item={item} interactive={!isMobile} />
      ))}
    </div>
  );
}
