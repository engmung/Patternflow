"use client";

import { useLayoutEffect } from "react";
import { useDocumentLang } from "../darkDocument";
import { useGuideStore, type GuideLang, type GuideScreen } from "../store";

/**
 * How a page of the guide says it is the one on screen. Every page under
 * /guide calls this once, from its root component: the hub (GuideHub) and
 * the three guides (GuideExperience).
 *
 * The stage is not the page's: it is mounted above the pages and stays up
 * between them (world/GuideWorld). This tells it whose script to play and in
 * which language (store.enterPage) — before the browser paints the page, so
 * the stage never plays the last page's script under the new page's words —
 * and tells the document its language.
 */
export function useGuidePage(page: GuideScreen, lang: GuideLang) {
  useLayoutEffect(() => {
    useGuideStore.getState().enterPage(page, lang);

    // A native #step link adds a history entry with no state. After a
    // language change, Back would then restore the URL but leave the
    // other language on screen. Carry this route's state across fragments
    // without changing the URL, adding a visit or touching another route.
    const { pathname, search } = window.location;
    let route = window.history.state;
    const moved = () => {
      useGuideStore.getState().leaveFor(null);
      if (location.pathname !== pathname || location.search !== search) return;
      if (history.state !== null) route = history.state;
      else if (route !== null) history.replaceState(route, "");
    };
    window.addEventListener("popstate", moved);
    window.addEventListener("hashchange", moved);
    return () => {
      window.removeEventListener("popstate", moved);
      window.removeEventListener("hashchange", moved);
    };
  }, [page, lang]);
  useDocumentLang(lang);
}
