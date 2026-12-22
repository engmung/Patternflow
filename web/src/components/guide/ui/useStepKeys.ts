"use client";

import { useEffect } from "react";

// The guide by keyboard: → or J to the next stop, ← or K to the one before.
// They follow the same addresses as the buttons, so a keyboard step is in the
// browser history like a tap on Next. Escape puts an enlarged stage back.
//
// The keys are left alone while they are someone else's: typing in a field
// or the Lab's editor, a window on Make's desk (its patterns scroll and its
// deck is rearranged with the arrows), the device's console, a held modifier.

/** Where the keyboard is busy with something of its own. */
export function busy(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== "function") return false;
  if (el.isContentEditable) return true;
  return Boolean(el.closest("input, textarea, select, iframe, [contenteditable], [role='slider'], [role='tablist'], [data-win], [data-keys-own]"));
}

export function useStepKeys({ prev, next, escape }: { prev?: string; next?: string; escape: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || busy(e.target) || busy(document.activeElement)) return;
      // The map, or a window lifted off the page (the console, a practice dialog), holds the page still.
      if (document.querySelector("dialog[open], [role='dialog']:not([hidden], [inert], [inert] *, [hidden] *)")) return;
      const key = e.key.toLowerCase();
      if (key === "escape") escape();
      const anchor = key === "arrowright" || key === "j" ? next : key === "arrowleft" || key === "k" ? prev : undefined;
      if (!anchor) return;
      e.preventDefault();
      location.hash = anchor;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next, escape]);
}
