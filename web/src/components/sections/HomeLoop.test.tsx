import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import HomeLoop from './HomeLoop';

// The four next steps under the wall of builds: build, play, make, share. Each row is a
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
    expect(rows.map((a) => a.querySelector('span')?.textContent)).toEqual([
      'Build one',
      'Try it in your browser',
      'Make a pattern',
      'Share it on Community',
    ]);
    expect(rows.map((a) => a.textContent)).toEqual([
      'Build oneThe guide shows every step on a 3D Patternflow you can turn. Parts cost about $100–\u2060200.',
      'Try it in your browserTurn the four knobs on a virtual Patternflow, with no account and no install.',
      'Make a patternPattern Lab helps you make one with\u00a0AI, so you do not need to write code.',
      'Share it on CommunityA pattern is a small file, and it runs on any Patternflow in the world.',
    ]);
  });

  it('names itself with the same mono heading as Questions and In the Press', () => {
    render(<HomeLoop />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Next steps');
    expect(screen.getByRole('region', { name: 'Next steps' })).toBeTruthy();
  });

  it('balances the lines of each step’s words, so none ends on two words', () => {
    // At 1440 three of the four ran a full line and then "cost about
    // $100–200.", "no install." and "write code.", 174, 76 and 90px long.
    const css = readFileSync(path.resolve(__dirname, 'HomeLoop.module.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const body = css.match(/\.body\s*\{([^}]*)\}/)![1];
    expect(body).toMatch(/text-wrap: balance;/);
  });

  it('holds each step’s words to 26em, so on a desktop each takes two lines and the rows are one height', () => {
    // At the page's 34em measure the last step's words took one line of
    // 535px at 1440, under three of two lines: rows of 143, 143, 143 and
    // 116px. At 26em the widest step's words, 720px at 17px, still balance
    // into two lines of the 442px it allows.
    const css = readFileSync(path.resolve(__dirname, 'HomeLoop.module.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const body = css.match(/\.body\s*\{([^}]*)\}/)![1];
    expect(body).toMatch(/max-width: 26em;/);
  });

  it('sets the four steps at the hero line’s size, louder than the questions under them', () => {
    // Until 12 December 2026 a step's title was --pf-home-lead at 600, the
    // size and weight of a question, so the way in and the six questions
    // read as one kind of list.
    const strip = (file: string) =>
      readFileSync(path.resolve(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const css = strip('HomeLoop.module.css');
    const row = css.match(/^\.row\s*\{([^}]*)\}/m)![1];
    expect(row).toMatch(/--step: max\(20px, var\(--pf-home-display\)\);/);
    const title = css.match(/^\.title\s*\{([^}]*)\}/m)![1];
    expect(title).toMatch(/font-size: var\(--step\);/);
    expect(title).toMatch(/font-weight: 700;/);
    const question = strip('HomeOverview.module.css').match(/^\.faqQ\s*\{([^}]*)\}/m)![1];
    expect(question).toMatch(/font-size: var\(--pf-home-lead\);/);
    // At 20px at least, where the hero's line is 17.4px on a 320px phone. A
    // title stands --pf-home-tight over its words at every width, and the
    // arrow grows with the title.
    expect(row).toMatch(/row-gap: var\(--pf-home-tight\);/);
    expect(css).not.toMatch(/row-gap: \d+px/);
    expect(css.match(/^\.arrow\s*\{([^}]*)\}/m)![1]).toMatch(/width: calc\(var\(--step\) \* 0\.75\);/);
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
