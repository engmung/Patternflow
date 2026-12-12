import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import HomeLoop from './HomeLoop';

// The four next steps under the prose: build, play, make, share. Each row is a
// single link, and the Play row changes the tab in place as the other tab
// links on the page do.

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

describe('HomeLoop', () => {
  it('names the four steps in the order the manifesto runs them', () => {
    render(<HomeLoop />);
    const rows = screen.getAllByRole('link');
    expect(rows.map((a) => a.querySelector('span')?.textContent)).toEqual(['Build', 'Play', 'Make', 'Share']);
    expect(rows.map((a) => a.textContent)).toEqual([
      'BuildBuild oneThe guide shows every step on a 3D Patternflow you can turn. Parts cost about $100–\u2060200.',
      'PlayTry it in your browserTurn the four knobs on a virtual Patternflow, with no account and no install.',
      'MakeMake a patternPattern Lab helps you make one with AI, so you do not need to write code.',
      'ShareShare it on CommunityA pattern is a small file, and it runs on any Patternflow in the world.',
    ]);
  });

  it('opens the Pattern tab in place, without a page load', () => {
    const seen: string[] = [];
    const onPop = () => seen.push(window.location.pathname);
    window.addEventListener('popstate', onPop);
    render(<HomeLoop />);
    fireEvent.click(screen.getByRole('link', { name: /Try it in your browser/ }));
    window.removeEventListener('popstate', onPop);
    expect(seen).toEqual(['/pattern']);
    window.history.pushState(null, '', '/');
  });
});
