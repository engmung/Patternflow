"use client";

import { useRef, useState } from "react";

/**
 * One line that goes by itself after 2.5 s: a deck that is full, a like the
 * server turned down. A second note restarts the clock instead of being
 * cleared early by the first note's timer.
 */
export function useFlashNote() {
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flash = (text: string) => {
    window.clearTimeout(timer.current);
    setNote(text);
    timer.current = window.setTimeout(() => setNote(null), 2500);
  };

  return { note, flash, clear: () => setNote(null) };
}
