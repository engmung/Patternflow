"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Whether an element is on the screen or within `margin` of it. False on the
 * server and until the browser has looked.
 *
 * `margin` is an IntersectionObserver rootMargin: "900px 0px" is about a
 * screen above and a screen below.
 */
export function useNearScreen(ref: RefObject<Element | null>, margin: string): boolean {
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      // A fast scroll can report in and out in one call. The last one is now.
      (entries) => setNear(entries[entries.length - 1].isIntersecting),
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, margin]);

  return near;
}
