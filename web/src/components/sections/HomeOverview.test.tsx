import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { builds, countCountries } from './InsideGlobe/builds';
import HomeOverview from './HomeOverview';

// The front page under the hero: a wall of other people's builds, the maker's
// three blocks of prose, the four next steps, three builders' voices, the
// questions and the press. The browser picks the wall once and never swaps it
// after a photo has shown.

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

vi.mock('@/lib/posthogEvents', () => ({ captureEvent: () => {} }));

const section = (name: string) => screen.getByRole('region', { name });

// jsdom applies no stylesheet, so the column's rules are read from the CSS.
const moduleCss = (file: string) =>
  readFileSync(path.resolve(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The body of the `@container (min-width: Npx)` block that holds `selector`, and its N. */
function containerRule(css: string, selector: string) {
  for (const m of css.matchAll(/@container \(min-width: (\d+)px\)\s*\{/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    while (depth > 0 && i < css.length) {
      if (css[i] === '{') depth++;
      if (css[i] === '}') depth--;
      i++;
    }
    const body = css.slice(m.index! + m[0].length, i - 1);
    if (body.includes(selector)) return { min: Number(m[1]), body };
  }
  return null;
}
const QUOTED = ['simonepda-uae', 'jof-patternflood-usa', 'saladman-uk'];
const others = builds.filter(
  (b) =>
    b.category === 'builds' &&
    b.maker !== 'Seunghun LEE' &&
    b.images &&
    b.images.length > 0 &&
    !QUOTED.includes(b.slug),
);
// Photos on which a pin's alt text says the panel is dark, or shows no
// panel (the case, the board, a hand), or shows it small in a room or beside
// a breadboard. None of them is a wall photo.
const DARK = /powered down|switched off|mid-build|without its panel|Inside |Close-up|soldering|from behind|under its|back view|back cover|side angle|front angle|front view|, view [0-9]|Ajman, UAE|^Detail of|above the mixer in a dark/;

describe('HomeOverview', () => {
  it('keeps the three blocks of prose as the maker wrote them, with no links', () => {
    render(<HomeOverview />);
    const about = section('About Patternflow');
    expect(within(about).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Open-source hardware',
      'Media art, made easy to make',
      'Easy and fun',
    ]);
    expect(about.textContent).toContain('together they become a living ecosystem.');
    expect(within(about).queryAllByRole('link')).toHaveLength(0);
  });

  it('names each block of prose as a section is named, and sets its words in ink', () => {
    // 12 December 2026: a 20 to 24px bold title over a grey paragraph,
    // three times, the shape of a product's three features, with the
    // maker's sentences the palest text on the page.
    render(<HomeOverview />);
    const titles = within(section('About Patternflow')).getAllByRole('heading', { level: 2 });
    const kickers = within(section('Community builds')).getByRole('heading', { level: 2 });
    expect(kickers.classList.contains('kicker')).toBe(true);
    for (const title of titles) expect(title.classList.contains('kicker')).toBe(true);
    const css = moduleCss('HomeOverview.module.css');
    const body = css.match(/\.blockBody\s*\{([^}]*)\}/)![1];
    expect(body).toMatch(/color: var\(--ink\);/);
    expect(body).toMatch(/font-size: var\(--pf-home-lead\);/);
    expect(css).not.toMatch(/--pf-home-title/);
  });

  it('opens on the wall of builds, and puts the four steps right under the prose', () => {
    const { container } = render(<HomeOverview />);
    const regions = [...container.querySelectorAll('section')].map((s) => s.getAttribute('aria-label'));
    // The wall stood fourth, at 1,618px on a 390px phone, under the prose
    // and the steps, and the first screen ended on grey text.
    expect(regions).toEqual([
      'Community builds',
      'About Patternflow',
      'Start where you are',
      'From builders',
      'Questions',
      'In the Press',
    ]);
    const steps = within(section('Start where you are')).getAllByRole('link');
    expect(steps.map((a) => a.getAttribute('href'))).toEqual([
      '/guide/build',
      '/pattern',
      '/pattern-lab',
      '/community',
    ]);
  });

  it('counts the countries over the wall from the pins the globe counts, so the two agree', () => {
    render(<HomeOverview />);
    const wall = section('Community builds');
    // GlobeViewer says "N Patternflows built by hand in M countries" over the
    // desktop's globe, from every pin built by hand. The wall said 11 under
    // a globe that said 14 when it counted only its own photos.
    const handBuilt = builds.filter((b) => b.category === 'builds');
    expect(wall.textContent).toContain(`Built by hand in ${countCountries(handBuilt)} countries`);
    // A phone has no globe on its left, so the note does not send anyone there.
    expect(wall.textContent).not.toMatch(/globe|on the left/i);
  });

  it('sends empty tiles from the server and lets the browser pick the photos once', () => {
    const html = renderToString(<HomeOverview />);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const wall = doc.querySelector('section[aria-label="Community builds"]')!;
    expect(wall.querySelectorAll('img')).toHaveLength(0);
    expect(wall.querySelectorAll('[aria-hidden="true"]')).toHaveLength(12);

    const first = render(<HomeOverview />);
    const srcs = () =>
      within(section('Community builds'))
        .getAllByRole('img')
        .map((img) => img.getAttribute('src'));
    const picked = srcs();
    expect(picked).toHaveLength(12);
    first.rerender(<HomeOverview />);
    expect(srcs()).toEqual(picked);
    first.unmount();

    // Coming back to the front page in the same visit shows the same wall.
    render(<HomeOverview />);
    expect(srcs()).toEqual(picked);
  });

  it('shows only other people’s builds on the wall', () => {
    render(<HomeOverview />);
    const slugs = new Set(others.map((b) => b.slug));
    const tiles = within(section('Community builds'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('href')!)
      .filter((href) => href.startsWith('/inside/'));
    expect(tiles).toHaveLength(12);
    for (const href of tiles) expect(slugs.has(href.slice('/inside/'.length))).toBe(true);
  });

  it('shows each build on the wall with its panel lit', async () => {
    // 12 December 2026: the wall picked any of a pin's photos, and a 390px
    // first screen held a bare PCB, an unlit panel on a board and a case in
    // a hand. The pick is kept for the page's life, so each wall here is
    // drawn by a freshly loaded module.
    for (let i = 0; i < 20; i++) {
      vi.resetModules();
      const { default: Fresh } = await import('./HomeOverview');
      render(<Fresh />);
      const wall = section('Community builds');
      const photos = within(wall).getAllByRole('img');
      expect(photos).toHaveLength(12);
      for (const img of photos) expect(img.getAttribute('alt')).not.toMatch(DARK);
      const slugs = within(wall)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'))
        .filter((href) => href!.startsWith('/inside/'));
      expect(new Set(slugs).size).toBe(12);
      // SimonePDA's laser-cut cases are shown switched off, from the back
      // and with the board in its box.
      expect(slugs).not.toContain('/inside/simonepda-lasercut-uae');
      cleanup();
    }
  });

  it('leaves the three builds whose words are below off the wall, so none is on the page twice', () => {
    render(<HomeOverview />);
    const wall = within(section('Community builds'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    for (const slug of QUOTED) {
      expect(wall).not.toContain(`/inside/${slug}`);
    }
  });

  it('tells someone about to build what it takes, as the build guide does', () => {
    const { container } = render(<HomeOverview />);
    const how = [...container.querySelectorAll('details')].find(
      (d) => d.querySelector('summary')!.textContent === 'How do I build one?',
    )!;
    // The guide's figures: ~2 weeks for the parts, ~10 h of printing on a
    // 256 mm bed, ~1 h of soldering and assembly.
    expect(how.textContent).toMatch(/\$100–\u2060200 and take about two weeks to arrive/);
    expect(how.textContent).toMatch(/about ten hours on a 256\u00a0mm bed/);
    expect(how.textContent).toMatch(/soldering and assembly take an hour or so/);
  });

  it('answers how a pattern gets made, and leaves what the steps say to the steps', () => {
    const { container } = render(<HomeOverview />);
    const answer = (q: string) =>
      [...container.querySelectorAll('details')].find((d) => d.querySelector('summary')!.textContent === q)!
        .textContent!;
    // Pattern Lab's own words for it: "paste it into any AI, then paste the
    // code it returns" (CapturePanel).
    expect(answer('Where do I make patterns?')).toMatch(/a prompt for any AI, and you paste the code that comes back/);
    // Each of these is a step's, a few lines up the page.
    const steps = section('Start where you are').textContent!;
    const answers = section('Questions').textContent!;
    for (const said of ['3D Patternflow you can turn', 'no account and no install', 'you do not need to write code']) {
      expect(steps).toContain(said);
      expect(answers).not.toContain(said);
    }
  });

  it('draws the questions’ plus as the steps’ arrow is drawn, so the column ends on one icon', () => {
    const { container } = render(<HomeOverview />);
    const icon = (svg: Element) => [
      svg.getAttribute('width'),
      svg.getAttribute('height'),
      svg.getAttribute('viewBox'),
      [...svg.querySelectorAll('path')].map((p) => p.getAttribute('stroke-width')).join(),
    ];
    const arrows = [...section('Start where you are').querySelectorAll('svg')];
    const pluses = [...container.querySelectorAll('summary svg')];
    expect(arrows).toHaveLength(4);
    expect(pluses).toHaveLength(6);
    for (const plus of pluses) {
      expect(icon(plus)).toEqual(['16', '16', '0 0 16 16', '1.5,1.5']);
      expect(plus.getAttribute('aria-hidden')).toBe('true');
    }
    for (const arrow of arrows) expect(icon(arrow).slice(0, 3)).toEqual(['16', '16', '0 0 16 16']);
    expect(arrows[0].querySelector('path')!.getAttribute('stroke-width')).toBe('1.5');
  });

  it('answers sound with the edition that has it', () => {
    const { container } = render(<HomeOverview />);
    const sound = [...container.querySelectorAll('details')].find(
      (d) => d.querySelector('summary')!.textContent === 'Does it work with sound or MIDI?',
    )!;
    expect(sound.textContent).toMatch(/^Does it work with sound or MIDI\?Yes, with the Audio edition\./);
  });

  it('asks the questions someone from Instagram asks, in their order', () => {
    const { container } = render(<HomeOverview />);
    const questions = [...container.querySelectorAll('summary')].map((s) => s.textContent);
    expect(questions).toEqual([
      'Can I buy one?',
      'Can I build one if I am a beginner?',
      'How do I build one?',
      'Where do I make patterns?',
      'Does it work with sound or MIDI?',
      'What if I get stuck?',
    ]);
    expect(container.textContent).not.toContain('Exhibitions');
  });

  it('links the answers only to places the site already links to', () => {
    render(<HomeOverview />);
    const hrefs = within(section('Questions'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    expect(new Set(hrefs)).toEqual(
      new Set([
        'https://www.crowdsupply.com/engmung/patternflow',
        'https://github.com/engmung/Patternflow',
        '/guide/build',
        '/build',
        '/pattern-lab',
        '/community',
        '/pattern',
        '/editions',
        '/features',
        'https://discord.gg/Vr9QtsxeTk',
        'https://github.com/engmung/Patternflow/issues',
        'https://www.instagram.com/patternflow.work/',
        '/guide',
      ]),
    );
  });

  it('sizes the press logos by shape: a square one 36px high, the widest 18px', () => {
    render(<HomeOverview />);
    const logos = within(section('In the Press')).getAllByRole('img');
    expect(logos).toHaveLength(8);
    const size = (name: string) => {
      const img = logos.find((l) => l.getAttribute('alt') === name)!;
      return [Number(img.getAttribute('width')), Number(img.getAttribute('height'))];
    };
    expect(size('Hackster.io')).toEqual([36, 36]);
    expect(size('AMAZONA.de')).toEqual([102, 18]);
    for (const img of logos) expect(Number(img.getAttribute('width'))).toBeLessThanOrEqual(110);
  });
  it('draws the press logos at one ink, the solid ones lighter', () => {
    // 12 December: one opacity of 0.85 for all eight, and CreativeApplications'
    // solid disc carried 2.4 times How-To Geek's ink.
    render(<HomeOverview />);
    const tone = (name: string) =>
      Number(
        within(section('In the Press'))
          .getByRole('img', { name })
          .style.getPropertyValue('--tone'),
      );
    expect(tone('CreativeApplications.Net')).toBe(0.5);
    expect(tone('Synthtopia')).toBe(0.54);
    expect(tone('How-To Geek')).toBe(1);
    expect(tone('Mixmag Asia')).toBe(1);
    for (const name of ['DigiKey', 'Hackster.io', 'AMAZONA.de', 'Yanko Design']) {
      expect(tone(name)).toBeGreaterThan(0.5);
      expect(tone(name)).toBeLessThanOrEqual(1);
    }
    expect(moduleCss('HomeOverview.module.css')).toMatch(/\.pressLogo\s*\{[^}]*opacity: var\(--tone, 0\.85\)/);
  });

  it('names every section under the hero with a heading, in the order they stand', () => {
    render(<HomeOverview />);
    const named = [
      'Community builds',
      'Start where you are',
      'From builders',
      'Questions',
      'In the Press',
    ].map((region) => within(section(region)).getByRole('heading', { level: 2 }).textContent);
    expect(named).toEqual([
      `Built by hand in ${countCountries(builds.filter((b) => b.category === 'builds'))} countries`,
      'Start where you are',
      'From people who built one',
      'Questions',
      'In the Press',
    ]);
  });

  it('puts four press logos a row in any column they fit, a 360px phone’s included', () => {
    // 12 December: two a row on every phone and tablet, held by a rule for a
    // narrow desktop window, so the eight stood in four rows with 150px of
    // nothing between the two columns at 390 and 400px at a 768px tablet.
    render(<HomeOverview />);
    const widths = within(section('In the Press'))
      .getAllByRole('img')
      .map((img) => Number(img.getAttribute('width')));
    const columns = [0, 1, 2, 3].map((c) => Math.max(...widths.filter((_, i) => i % 4 === c)));
    const css = moduleCss('HomeOverview.module.css');
    const four = containerRule(css, '.pressGrid')!;
    expect(four.body).toMatch(/\.pressGrid\s*\{\s*grid-template-columns: repeat\(4, auto\)/);
    const gap = Number(css.match(/\.pressGrid\s*\{[^}]*gap: var\(--pf-home-head\) (\d+)px/)![1]);
    // The four columns and three gaps fit the column the rule starts at,
    // and a 360px phone's 312px column is past it.
    expect(columns.reduce((a, b) => a + b) + 3 * gap).toBeLessThanOrEqual(four.min);
    expect(four.min).toBeLessThanOrEqual(360 - 48);
    // Two a row is what a column too narrow for four gets.
    expect(css).toMatch(/\.pressGrid\s*\{[^}]*grid-template-columns: repeat\(2, auto\)/);
    expect(css).not.toMatch(/@media \(max-width: 1180px\)/);
  });

  it('sizes the wall’s photos by the column, over 115px on a 360px phone and four a row', () => {
    // A 560px tablet column had three 185px photos in four rows, and a
    // 1000px window's 348px column four 84px ones.
    const css = moduleCss('HomeOverview.module.css');
    expect(css).toMatch(/\.photoWall\s*\{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    const four = containerRule(css, '.photoWall')!;
    expect(four.body).toMatch(/grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
    const tile = (column: number, n: number, gap: number) => (column - (n - 1) * gap) / n;
    // On a phone the wall runs past the 24px gutter to the screen's edges:
    // 112px photos at 390 before, 128px now.
    expect(css).toMatch(/@media \(max-width: 599px\)\s*\{\s*\.photoWall\s*\{\s*margin: 0 -24px;/);
    expect(tile(360, 3, 3)).toBeGreaterThan(115);
    expect(tile(390, 3, 3)).toBeCloseTo(128, 0);
    expect(tile(360 - 48, 3, 3)).toBeGreaterThan(100);
    expect(tile(four.min, 4, 4)).toBeGreaterThan(100);
    expect(tile(four.min - 1, 3, 3)).toBeLessThan(150);
    expect(css).toMatch(/\.wrap\s*\{[^}]*container-type: inline-size/);
  });

  it('gives a step’s name its own column by the home column’s width, as the wall does', () => {
    const loop = moduleCss('HomeLoop.module.css');
    expect(loop).toMatch(/\.step\s*\{[^}]*display: none/);
    const named = containerRule(loop, '.step')!;
    expect(named.body).toMatch(/\.step\s*\{[^}]*display: block/);
    expect(named.min).toBe(containerRule(moduleCss('HomeOverview.module.css'), '.photoWall')!.min);
    expect(loop).not.toMatch(/@media \(max-width: 1180px\)/);
  });
});
