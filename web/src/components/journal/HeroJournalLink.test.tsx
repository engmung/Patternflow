import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import HeroJournalLink from './HeroJournalLink';

// The site's nav, top right of the hero on a desktop and the hero's first row
// on a phone. The shop was a word here from October to December 2026, and the
// site no longer links it.

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const nav = () => screen.getByRole('navigation', { name: 'Patternflow pages' });

describe('HeroJournalLink', () => {
  it('lists the pages and then Instagram', () => {
    render(<HeroJournalLink />);
    const names = within(nav()).getAllByRole('link').map((a) => a.getAttribute('aria-label') ?? a.textContent);
    expect(names).toEqual(['Guide', 'Journal', 'Community', 'Patternflow Instagram']);
  });

  it('sends no link to the shop', () => {
    const html = renderToString(<HeroJournalLink />);
    expect(html).not.toContain('shop.patternflow.work');
    expect(html).not.toContain('>Shop<');
  });
});
