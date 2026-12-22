"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { pagePath, placeAnchor } from "../pages";
import { useGuideStore, type GuideLang, type GuideScreen } from "../store";

// A way from one page of the guide to another: the hub's four choices, a
// guide's way back to the hub, the way on at its end, the language switch.
//
// It is a real link (its address is right for a new tab, a copied link, a
// reader without scripts). Followed in place, the page does not just swap:
// the hub's words and Make's desk leave first (store.leaveFor —
// Guide.module.css fades what is marked [data-leaves] on
// .world[data-leaving], and the stage holds what it is showing: on the hub,
// the chosen guide's answer), and then the next page comes in round a stage
// that never went away and plays its way there.
//
// `keepPlace` is for the same guide in the other language: the address
// carries the step the reader is on, so they land where they were and the
// stage carries on with what it was doing.

/** How long the words take to leave before the next page is asked for, ms (the fade is Guide.module.css's). */
export const LEAVE_MS = 200;

let pending = 0;

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

type Props = Omit<ComponentProps<typeof Link>, "href"> & {
  to: GuideScreen;
  lang: GuideLang;
  /** Land on the step the reader is on now (the language switch). */
  keepPlace?: boolean;
  /** A saved position, including the leading #, also usable in a new tab. */
  anchor?: string;
};

export default function GuideLink({ to, lang, keepPlace, anchor = "", onNavigate, ...rest }: Props) {
  const router = useRouter();
  // A long press, a copied address and a new tab all use href without
  // running onNavigate, so it always names the step the reader is on.
  const place = useGuideStore((s) =>
    keepPlace && s.page === to ? placeAnchor(s.scene, s.step, s.cardIn) : anchor,
  );
  const href = pagePath(to, lang) + place;
  return (
    <Link
      href={href}
      {...rest}
      onNavigate={(e) => {
        onNavigate?.(e);
        window.clearTimeout(pending);
        if (reducedMotion()) return;
        e.preventDefault();
        useGuideStore.getState().leaveFor(to);
        pending = window.setTimeout(() => {
          // Back or another step during the fade cancels the trip.
          if (useGuideStore.getState().leaving === to) router.push(href);
        }, LEAVE_MS);
      }}
    />
  );
}
