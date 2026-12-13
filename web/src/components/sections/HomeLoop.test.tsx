import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import HomeLoop from './HomeLoop';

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
  it('leads with the browser instrument and keeps each step a single link', () => {
    render(<HomeLoop />);
    const rows = screen.getAllByRole('link');
    expect(rows.map((a) => a.querySelector('span')?.textContent)).toEqual([
      'Try it in your browser',
      'Build one',
      'Make a pattern',
      'Explore community patterns',
    ]);
    expect(rows.map((a) => a.getAttribute('href'))).toEqual([
      '/pattern',
      '/guide/build',
      '/pattern-lab',
      '/community',
    ]);
    expect(rows[0]).toHaveTextContent('Turn the four knobs');
    expect(rows[0]).toHaveTextContent('No account, no install.');
    expect(rows[1]).toHaveTextContent('$100–\u2060200');
    expect(rows[2]).toHaveTextContent('No coding needed.');
    expect(rows[3]).toHaveTextContent('Play a pattern someone else made.');
  });

  it('names itself with the same mono heading as Questions and In the Press', () => {
    render(<HomeLoop />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Next steps');
    expect(screen.getByRole('region', { name: 'Next steps' })).toBeTruthy();
  });

  it('reserves the larger title and orange arrow for the browser instrument', () => {
    render(<HomeLoop />);
    const rows = screen.getAllByRole('link');
    expect(rows.filter((row) => row.classList.contains('tryIt'))).toEqual([rows[0]]);
    const css = readFileSync(path.resolve(__dirname, 'HomeLoop.module.css'), 'utf8');
    const size = (selector: string, width: number) => {
      const rule = css.split(selector + ' {')[1].split('}')[0];
      const [, min, scale, max] = rule.match(/--step: clamp\(([\d.]+)px, ([\d.]+)cqi, ([\d.]+)px\)/)!;
      return Math.min(Number(max), Math.max(Number(min), (width * Number(scale)) / 100));
    };
    for (const width of [272, 342, 560, 826]) {
      expect(size('.tryIt', width)).toBeGreaterThan(size('.row', width));
    }
    expect(css).toMatch(/\.title\s*\{[^}]*font-size: var\(--step\)/);
    expect(css).toMatch(/\.tryIt \.arrow\s*\{[^}]*background: var\(--pf-led\)/);
    expect(css).toMatch(/\.body\s*\{[^}]*text-wrap: balance/);
    expect(css).toMatch(/\.tryIt \.body\s*\{[^}]*max-width: 26em/);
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
