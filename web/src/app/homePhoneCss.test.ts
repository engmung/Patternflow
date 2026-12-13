// jsdom applies no stylesheet, so the home view's phone rules are read from
// globals.css. On 15 November 2026, at 390px, the site's nav was 11px words
// 18px tall in the corner over the wordmark, and Build, Pattern and Inside
// began 46px from the screen's edge where the hero began 24px. The shop had a
// box in the nav and a poster under the hero's buttons, and had sold next to
// nothing.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.resolve(__dirname, 'globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

interface Rule {
  selectors: string[];
  body: string;
  /** Where the rule starts in the stylesheet, for "this one comes later". */
  at: number;
}

function rules(source: string, offset = 0): Rule[] {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' ')),
    body: m[2],
    at: offset + (m.index ?? 0),
  }));
}

/** The rules inside every `@media (max-width: 900px)` block, by matching braces. */
function below900(): Rule[] {
  const out: Rule[] = [];
  const open = /@media \(max-width: 900px\)\s*\{/g;
  for (let m = open.exec(css); m; m = open.exec(css)) {
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    while (depth > 0 && i < css.length) {
      if (css[i] === '{') depth++;
      if (css[i] === '}') depth--;
      i++;
    }
    out.push(...rules(css.slice(start, i - 1), start));
  }
  return out;
}

function declaration(body: string, property: string) {
  return body.match(new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`))?.[1].trim();
}

const phone = below900();
const own = (selector: string) => phone.filter((r) => r.selectors.includes(selector));

describe('the home view on a phone', () => {
  it('swaps the desktop corner links and inline mark for MobileHeader below 900px', () => {
    const nav = own('.hero-top-links');
    expect(nav.some((r) => declaration(r.body, 'display') === 'none')).toBe(true);
    expect(own('.hero-mark').some((r) => declaration(r.body, 'display') === 'none')).toBe(true);
    expect(css).not.toMatch(/position:\s*absolute\s*!important/);

    const mobileHeaderCss = readFileSync(
      path.resolve(__dirname, '../components/layout/MobileHeader.module.css'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(mobileHeaderCss).toMatch(/\.toggle\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/);
    expect(mobileHeaderCss).toMatch(/\.brand\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/);
  });

  it('sets the line under the wordmark over every size under it, at both widths', () => {
    // 12 December: a 20px bold title stood under a 22px line on a phone, and
    // a 24px one under a 32px line on a desktop, over each block of the
    // maker's prose. The line's size is --pf-home-display now, and the
    // titles over the maker's prose and the wall take the same size in
    // bold, so nothing under the line is bigger than it.
    expect(css).not.toMatch(/--pf-home-title/);
    const desktop = rules(css).find((r) => r.selectors.includes(':root') && declaration(r.body, '--pf-home-lead'))!;
    const desktopLine = rules(css).find((r) => r.selectors.includes('.hero-copy .kicker'))!;
    expect(declaration(desktopLine.body, 'font-size')).toBe('var(--pf-home-display)');
    // clamp(23px, 5.55cqi, 40px): 32px at 1440. Its least, 23px, is for a
    // panel under about 550px.
    const [least, , most] = declaration(desktop.body, '--pf-home-display')!.match(/clamp\((.+)\)/)![1].split(/,\s*/);
    expect(least).toBe('23px');
    expect(most).toBe('40px');
    expect(parseFloat(least)).toBeGreaterThan(parseFloat(declaration(desktop.body, '--pf-home-lead')!) + 3);
  });

  it('keeps the line over the lead on every phone, and on a tablet', () => {
    // The line follows the column, so its size is worked out here from the
    // rules, at each width.
    const phoneRoot = own(':root').find((r) => declaration(r.body, '--pf-home-lead'))!;
    const line = declaration(phoneRoot.body, '--pf-home-display')!;
    const [cap, phoneShare, growShare] = line
      .match(/^max\(min\(([\d.]+)px, ([\d.]+)cqi\), ([\d.]+)cqi\)$/)!
      .slice(1)
      .map(Number);
    const [hero] = own('.hero').filter((r) => declaration(r.body, 'max-width'));
    const column = (w: number) => Math.min(w - 48, parseFloat(declaration(hero.body, 'max-width')!));
    const lineAt = (w: number) => Math.max(Math.min(cap, (phoneShare / 100) * column(w)), (growShare / 100) * column(w));
    const lead = parseFloat(declaration(phoneRoot.body, '--pf-home-lead')!);
    for (const w of [360, 375, 390, 393, 412, 430, 600, 768, 834, 900]) {
      expect(lineAt(w), `${w}px`).toBeGreaterThan(lead);
    }
    expect(lineAt(390)).toBeCloseTo(19.3, 1);
    expect(lead).toBe(17);
  });

  it('guards against WebView text inflation and lets the kicker keep its explicit line break', () => {
    expect(css).toMatch(/-webkit-text-size-adjust:\s*100%/);
    expect(own('.hero-copy .kicker')).toHaveLength(0);
  });

  it('holds the home column to 560px on a tablet, in the middle', () => {
    // At 834px the column was 786px: 81 characters a line of prose, and a
    // wordmark at half its width.
    const [hero] = own('.hero').filter((r) => declaration(r.body, 'max-width'));
    expect(declaration(hero.body, 'max-width')).toBe('560px');
    expect(declaration(hero.body, 'margin')).toBe('0 auto');
    const footer = own('footer#origin').find((r) => declaration(r.body, 'max-width'))!;
    expect(declaration(footer.body, 'max-width')).toBe('560px');
    expect(declaration(footer.body, 'margin')).toBe('0 auto');
    // The wordmark is held by the column now, not by a 64px cap.
    expect(declaration(own('.hero-copy h1')[0].body, 'font-size')).toBe('19.2cqi');
  });

  it('clears the fixed header above the wordmark and keeps the film below it', () => {
    const hero = own('.hero').find((r) => declaration(r.body, 'padding'));
    expect(declaration(hero!.body, 'padding')).toBe('calc(72px + env(safe-area-inset-top, 0px)) 0 var(--pf-home-sec)');
    for (const rule of phone.filter((r) => r.selectors.some((s) => s.endsWith('.hero-film')))) {
      expect(declaration(rule.body, 'order')).toBeUndefined();
    }
    const root = own(':root').find((r) => declaration(r.body, '--pf-home-sec'));
    expect(declaration(root!.body, '--pf-home-sec')).toBe('48px');
    expect(declaration(hero!.body, 'gap')).toBe('0');
  });

  it('gives a tab panel no side padding of its own, after the rules that gave it some', () => {
    const [flat] = own('.pf-section-panel');
    expect(flat, 'no .pf-section-panel rule below 900px').toBeDefined();
    expect(declaration(flat.body, 'padding-left')).toBe('0');
    expect(declaration(flat.body, 'padding-right')).toBe('0');
    const padded = rules(css).filter(
      (r) => r.selectors.includes('.pf-section-panel') && declaration(r.body, 'padding'),
    );
    expect(padded.length).toBeGreaterThan(0);
    for (const rule of padded) expect(flat.at).toBeGreaterThan(rule.at);
  });

  it('draws the section bar in ink, and its open tab reversed', () => {
    const [tab] = own('.mobile-bottom-nav .mb-tab');
    expect(declaration(tab.body, 'color')).toBe('var(--ink)');
    const [active] = own('.mobile-bottom-nav .mb-tab.active');
    expect(declaration(active.body, 'color')).toBe('var(--cream)');
    expect(declaration(active.body, 'background')).toBe('var(--ink)');
  });

  it('gives the footer’s rule the room every section’s rule has under it', () => {
    // 12 December: 36px on a desktop and 30px on a phone, under 64px and
    // 48px for every other rule, so the page's last rule stood closer to
    // the licence lines under it than to the logos over it.
    const padded = rules(css).filter(
      (r) => r.selectors.includes('footer#origin') && declaration(r.body, 'padding'),
    );
    expect(padded.length).toBeGreaterThanOrEqual(2);
    for (const r of padded) expect(declaration(r.body, 'padding')!.split(' ')[0]).toBe('var(--pf-home-sec)');
  });

  it('underlines the footer link, which a phone cannot hover over', () => {
    const [link] = own('footer .foot-row a');
    expect(declaration(link.body, 'text-decoration')).toBe('underline');
    expect(declaration(link.body, 'padding')).toBe('12px 0');
  });

  it('runs the film from one edge of a phone to the other, as the wall under it does', () => {
    // 12 December 2026: the film stood in the 342px column with a rule round
    // it, 342 by 194px, and the wall's photos under it ran to the screen's
    // edges.
    const [frame] = rules(css).filter((r) => r.selectors.includes('.hero-film'));
    expect(declaration(frame.body, 'aspect-ratio')).toBe('16 / 9');
    expect(declaration(frame.body, 'border')).toBe('1px solid var(--pf-rule)');
    const narrow = css.match(/@media \(max-width: 599px\)\s*\{\s*\.hero-film\s*\{([^}]*)\}/)!;
    expect(declaration(narrow[1], 'margin')).toBe('0 -24px');
    expect(declaration(narrow[1], 'border')).toBe('0');
    // The same 599px the wall's own rule runs past the gutter under.
    const wall = readFileSync(
      path.resolve(__dirname, '../components/sections/HomeOverview.module.css'),
      'utf8',
    );
    expect(wall).toMatch(/@media \(max-width: 599px\)\s*\{\s*\.photoWall\s*\{\s*margin: 0 -24px;/);
  });
});

// The globe, the device and the hero's video hold still for someone who has
// asked for less motion. The stylesheet's own moves did not: the page rose
// 10px as it loaded, a tab's panel 16px, and on a phone the 3D view dropped
// in and the section bar rode up under it.
describe('the home view with less motion', () => {
  const start = css.indexOf('@media (prefers-reduced-motion: reduce)');
  const end = css.indexOf('\n  }\n', start);
  const still = rules(css.slice(start, end));
  const body = (selector: string) => still.find((r) => r.selectors.includes(selector))?.body ?? '';

  it('has a block for it', () => {
    expect(start).toBeGreaterThan(-1);
  });

  it('puts the page and a tab panel in place at once', () => {
    expect(declaration(body('.deck-content'), 'animation')).toBe('none');
    expect(declaration(body('.panel-wrapper'), 'transition')).toBe('none');
    expect(declaration(body('.panel-wrapper'), 'transform')).toBe('none');
  });

  it('does not slide the 3D view or the section bar on a phone', () => {
    expect(declaration(body('.viewer-panel.is-open'), 'animation')).toBe('none');
    expect(declaration(body('.mobile-bottom-nav'), 'transition')).toBe('none');
  });
});

describe('the shop on the home view', () => {
  it('has no box in the nav and no poster in the hero', () => {
    expect(css).not.toContain('.shop-link');
    expect(css).not.toContain('.hero-shop');
  });
});
