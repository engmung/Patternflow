"use client";

import { useEffect, type RefObject } from "react";

// The guide by keyboard: → or J to the next stop, ← or K to the one before.
// A stop is what the scroll would stop on: the opening, each chapter's title,
// each step's card, the end. The phone follows the same links as its buttons.
// A keyboard step, like a tap on Next, belongs in the browser history.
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

function reducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function clearTop(root: HTMLElement) {
  return (root.querySelector(":scope > header")?.getBoundingClientRect().bottom ?? 0) + 8;
}

/** The page's stops, top to bottom, as scroll positions. */
function stops(root: HTMLElement) {
  const vh = window.innerHeight;
  const max = Math.max(0, document.documentElement.scrollHeight - vh);
  const top = clearTop(root);
  const out = [{ top: 0, id: "top" }];
  const centre = (el: HTMLElement, anchor = el) => {
    const r = el.getBoundingClientRect();
    // A link lands at the start of its block. Count that as being on
    // the stop already, or the first arrow takes us to the same step.
    if (anchor.id && location.hash === `#${anchor.id}`) {
      const margin = parseFloat(getComputedStyle(anchor).scrollMarginTop) || 0;
      if (Math.abs(anchor.getBoundingClientRect().top - margin) <= 8) return window.scrollY;
    }
    let dy = r.top + (r.height - vh) / 2;
    // Flash's Wi-Fi card can be taller than the screen. Start with
    // its title in sight. offsetTop ignores the card's entrance motion.
    const card = el.firstElementChild;
    if (card instanceof HTMLElement && el.hasAttribute("data-step") && !el.hasAttribute("data-dwell")) {
      const inset = card.offsetTop - (card.offsetParent === el ? 0 : el.offsetTop);
      dy = Math.min(dy, r.top + inset - top);
    }
    return Math.round(Math.min(max, Math.max(0, window.scrollY + dy)));
  };
  root.querySelectorAll<HTMLElement>("[data-scene]").forEach((scene) => {
    const id = scene.dataset.scene;
    if (id === "opening") return;
    if (id === "next") {
      out.push({ top: centre(scene), id: scene.id });
      return;
    }
    const head = scene.querySelector("header");
    if (head) out.push({ top: centre(head, scene), id: scene.id });
    scene.querySelectorAll<HTMLElement>("[data-step]").forEach((step) => out.push({ top: centre(step), id: step.id }));
  });
  // In order, and no two on top of each other (a short page's last stops all clamp to its end).
  return out.sort((a, b) => a.top - b.top).filter((s, i, all) => i === 0 || s.top - all[i - 1].top > 8);
}

type Neighbours = { prev?: string; next?: string };

export function useStepKeys(root: RefObject<HTMLElement | null>, paged?: Neighbours) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const dir = e.key === "ArrowRight" || e.key === "j" || e.key === "J" ? 1 : e.key === "ArrowLeft" || e.key === "k" || e.key === "K" ? -1 : 0;
      if (!dir || busy(e.target) || busy(document.activeElement)) return;
      // A window lifted off the page (the console, a practice dialog) holds the page still.
      if (document.querySelector("dialog[open], [role='dialog']:not([hidden], [inert], [inert] *, [hidden] *)")) return;
      const el = root.current;
      if (!el) return;
      if (paged) {
        const anchor = dir > 0 ? paged.next : paged.prev;
        if (!anchor) return;
        e.preventDefault();
        location.hash = anchor;
        return;
      }
      const all = stops(el);
      const y = window.scrollY;
      // From between two stops, the next one in that direction; from on one, the one after.
      const next = dir > 0 ? all.find((s) => s.top > y + 8) : [...all].reverse().find((s) => s.top < y - 8);
      if (next === undefined) return;
      e.preventDefault();
      if (next.id && location.hash !== "#" + next.id) {
        history.pushState(history.state, "", "#" + next.id);
        window.dispatchEvent(new Event("guide:step"));
      }
      const heading = document.getElementById(next.id)?.querySelector<HTMLElement>("h1,h2,h3");
      heading?.focus({ preventScroll: true });
      window.scrollTo({ top: next.top, behavior: reducedMotion() ? "auto" : "smooth" });
    };
    // The browser can leave a tab stop behind the fixed header because
    // the link is already inside the viewport.
    const el = root.current;
    const onFocus = (e: FocusEvent) => {
      const link = e.target;
      if (!el || !(link instanceof HTMLElement) || !link.matches(":focus-visible") || !link.closest("[data-scene]")) return;
      if (link.closest("[role='dialog'], dialog[open], [data-win]") || link.tabIndex < 0) return;
      const r = link.getBoundingClientRect();
      const top = clearTop(el);
      if (r.top < top && r.bottom > 0) window.scrollBy({ top: r.top - top, behavior: "instant" });
    };
    window.addEventListener("keydown", onKey);
    if (!paged) el?.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("keydown", onKey);
      el?.removeEventListener("focusin", onFocus);
    };
  }, [root, paged]);
}
