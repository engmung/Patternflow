'use client';

import type { MouseEvent, ReactNode } from 'react';

// A link to one of the home view's tabs (/build, /pattern, /inside and a pin
// under it). The tabs live in one page, so a plain click pushes the address
// and raises popstate, which RightPanel reads to change the tab without a
// navigation. A click with a modifier key is left to the browser.
function openHomeRoute(event: MouseEvent<HTMLAnchorElement>, href: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.history.pushState(null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export default function TabLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a href={href} className={className} onClick={(e) => openHomeRoute(e, href)}>
      {children}
    </a>
  );
}
