import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { builds, countCountries } from './InsideGlobe/builds';
import HomeOverview from './HomeOverview';

// The front page under the hero: a wall of other people's builds, the four
// next steps, the maker's three blocks of prose with a builder's post under
// each, the questions and the press. The server sends the wall's photos and
// the browser keeps them: it never swaps one after it has shown.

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
/** A JPEG's width and height in public/, from its frame header. */
function jpegSize(src: string): [number, number] {
  const b = readFileSync(path.resolve(__dirname, '../../../public', `.${src}`));
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`no frame header in ${src}`);
}
const QUOTED = ['simonepda-lasercut-uae', 'jof-patternflood-usa', 'saladman-uk'];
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
    const prose = [...about.querySelectorAll('p.blockBody')];
    expect(prose).toHaveLength(3);
    expect(prose[2].textContent).toContain('together they become a living ecosystem.');
    // Word for word, with "do not" held on one line.
    expect(prose[1].textContent).toContain('You do\u00a0not need');
    expect(prose[1].textContent!.replace(/\u00a0/g, ' ')).toBe(
      'Even if you have never soldered before, you can finish the hardware. You do not need to write code either. Use AI to create your own pattern and share it with everyone.',
    );
    for (const p of prose) expect(p.querySelectorAll('a')).toHaveLength(0);
    // The section's one kind of link is a builder's photo, to the build's pin.
    for (const a of within(about).getAllByRole('link')) {
      expect(a.getAttribute('href')).toMatch(/^\/inside\//);
    }
  });

  it('stands a builder’s build and words under each block, the builder whose words say what the block says', () => {
    // 12 December 2026: the three builders stood in a section of their own
    // under the mono name "From people who built one", and a 390px phone
    // went 1,412px from the wall's last photo to the first of theirs.
    render(<HomeOverview />);
    expect(screen.queryByRole('region', { name: 'From builders' })).toBeNull();
    expect(screen.queryByText('From people who built one')).toBeNull();
    const about = section('About Patternflow');
    const blocks = [...about.querySelectorAll('.block')];
    expect(blocks).toHaveLength(3);
    const posts = blocks.map((block) => {
      const kids = [...block.children];
      expect(kids.map((k) => k.tagName)).toEqual(['H2', 'P', 'FIGURE']);
      return kids[2] as HTMLElement;
    });
    const order = ['jof-patternflood-usa', 'simonepda-lasercut-uae', 'saladman-uk'];
    expect(posts.map((post) => post.querySelector('a')!.getAttribute('href'))).toEqual(
      order.map((slug) => `/inside/${slug}`),
    );
    // Each builder's own words, under the block their build and words show:
    // a case of jof's own under "their own enclosures", SimonePDA's
    // patterns from a chatbot under "Use AI", saladman's jams with the kids
    // under "Easy and fun".
    expect(posts[0].textContent).toContain('a nice crossover of hacker culture and arts');
    expect(posts[1].textContent).toContain('patterns designed and coded using even simple chatbots');
    expect(posts[2].textContent).toContain('for me and my kids to jam with');
    // saladman's Patternflow is the lower left of a wall of boomboxes, so the
    // photo is drawn 1.5 times from there and the lit panel runs the post.
    // The other two fill their photos and are drawn as they are.
    const zoom = (post: HTMLElement) => (post.querySelector('a > span') as HTMLElement).style;
    expect(zoom(posts[0]).transform).toBe('');
    expect(zoom(posts[1]).transform).toBe('');
    expect(zoom(posts[2]).transform).toBe('scale(1.5)');
    expect(zoom(posts[2]).transformOrigin).toBe('2% 88%');
    // With no section name over them, the line under the name says who is
    // speaking: someone who built one, where they built it.
    for (const [i, post] of posts.entries()) {
      const pin = builds.find((b) => b.slug === order[i])!;
      expect(post.textContent).toContain(`Built in ${pin.location.label}`);
      expect(within(post).getByRole('img')).toBeTruthy();
    }
    const css = moduleCss('HomeOverview.module.css');
    expect(css).toMatch(/\.blockBody \+ \.post\s*\{\s*margin-top: var\(--pf-home-item\);/);
    // "Built in Leeds, United Kingdom" broke as "United / Kingdom" beside
    // a 129px photo on a 390px phone.
    expect(css).toMatch(/\.postPlace\s*\{[^}]*text-wrap: balance;/);
  });

  it('says the line over the wall and the three titles out loud at one size, and the rest in mono', () => {
    // 12 December 2026: every section's name and the three titles were the
    // 13px mono kicker, and nothing between the wordmark and the 17px text
    // said anything louder. Before that the titles were a 20 to 24px bold
    // title over a grey paragraph, the shape of a product's three features.
    // Then the titles stood at the display size, 22px on a 390px phone, as
    // loud as the steps' name over them. Then the line over the wall stood
    // at the hero's line's size, 22px under a 22px line on a 390px phone,
    // and the titles under it at 32px, until 13 December 2026.
    render(<HomeOverview />);
    const titles = within(section('About Patternflow')).getAllByRole('heading', { level: 2 });
    const wall = within(section('Community builds')).getByRole('heading', { level: 2 });
    const cases = within(section('Use cases')).getByRole('heading', { level: 2 });
    for (const h of [wall, ...titles, cases]) {
      expect(h.classList.contains('display')).toBe(true);
      expect(h.classList.contains('kicker')).toBe(false);
    }
    for (const h of titles) expect(h.classList.contains('blockTitle')).toBe(true);
    for (const region of ['Questions', 'Next steps', 'In the Press']) {
      const name = within(section(region)).getByRole('heading', { level: 2 });
      expect(name.classList.contains('kicker')).toBe(true);
    }
    const css = moduleCss('HomeOverview.module.css');
    const display = css.match(/\.display\s*\{([^}]*)\}/)![1];
    expect(display).toMatch(/font-size: var\(--pf-home-poster\);/);
    expect(display).toMatch(/font-weight: 700;/);
    expect(css).not.toMatch(/var\(--pf-home-display\)/);
    // The titles add only their margin, named with .display so it wins over
    // .display's, which comes first in the file. Their size is .display's.
    const title = css.match(/\.display\.blockTitle\s*\{([^}]*)\}/)![1];
    expect(title).toMatch(/margin: 0 0 var\(--pf-home-tight\);/);
    expect(title).not.toMatch(/font-size/);
    expect(css.indexOf('.display {')).toBeLessThan(css.indexOf('.display.blockTitle {'));
    expect(css).not.toMatch(/^\.blockTitle\s*\{/m);
    const body = css.match(/\.blockBody\s*\{([^}]*)\}/)![1];
    expect(body).toMatch(/color: var\(--ink\);/);
    expect(body).toMatch(/font-size: var\(--pf-home-lead\);/);
    expect(css).not.toMatch(/--pf-home-title/);
    // The display size is the hero's line's and the steps' titles'
    // (HomeLoop.test.tsx), and never a heading's in this file.
    const globals = readFileSync(path.resolve(__dirname, '../../app/globals.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    expect(globals).toMatch(/\.hero-copy \.kicker\s*\{[^}]*font-size: var\(--pf-home-display\);/);
    expect(globals).toMatch(/--pf-home-display: clamp\(23px, 5\.55cqi, 40px\);/);
    expect(globals).toMatch(/--pf-home-display: max\(min\(21px, 5\.65cqi\), 5\.55cqi\);/);
    // The poster size, one value for every width: 32px on a 342px phone
    // column and a 312px one, 54px in a 1440px window's 577px column.
    const poster = globals.match(/--pf-home-poster: clamp\((\d+)px, ([\d.]+)cqi, (\d+)px\);/)!;
    expect(globals.match(/--pf-home-poster:/g)).toHaveLength(1);
    const size = (column: number) =>
      Math.min(Number(poster[3]), Math.max(Number(poster[1]), (Number(poster[2]) * column) / 100));
    expect(size(312)).toBe(32);
    expect(size(342)).toBeCloseTo(32, 0);
    expect(size(577)).toBeCloseTo(54, 0);
    expect(size(826)).toBe(56);
  });

  it('runs the wall on from the film with no rule between', () => {
    // 12 December 2026: a rule and a second 48px under the hero's own, 97px
    // of cream between the film and the wall's line on a 390px phone.
    render(<HomeOverview />);
    expect(section('Community builds').classList.contains('leadSection')).toBe(true);
    const lead = moduleCss('HomeOverview.module.css').match(/\.leadSection\s*\{([^}]*)\}/)![1];
    expect(lead).toMatch(/border-top: 0;/);
    expect(lead).toMatch(/padding-top: 0;/);
  });

  it('opens on the wall of builds, and closes the story with questions then next steps', () => {
    const { container } = render(<HomeOverview />);
    const regions = [...container.querySelectorAll('section')].map((s) => s.getAttribute('aria-label'));
    expect(regions).toEqual([
      'Community builds',
      'About Patternflow',
      'Use cases',
      'Questions',
      'Next steps',
      'In the Press',
    ]);
    const steps = within(section('Next steps')).getAllByRole('link');
    expect(steps.map((a) => a.getAttribute('href'))).toEqual([
      '/guide/build',
      '/pattern',
      '/pattern-lab',
      '/community',
    ]);
  });

  it('counts the countries over the wall from every hand-built pin, so it agrees with the globe', () => {
    render(<HomeOverview />);
    const wall = section('Community builds');
    const handBuilt = builds.filter((b) => b.kind === 'build' && b.category !== 'in-use');
    expect(wall.textContent).toContain(`Built by hand in ${countCountries(handBuilt)} countries`);
    // A phone has no globe on its left, so the note does not send anyone there.
    expect(wall.textContent).not.toMatch(/globe|on the left/i);
  });

  it('sends the wall’s photos from the server, and the browser wakes up to the same twelve', async () => {
    // 12 December 2026: the server sent twelve empty tiles and the browser
    // filled them once its scripts had woken. At a quarter of the CPU and
    // 1.6 Mbps the tiles stood empty on a phone's first screen from 1.3 s,
    // when the poster was drawn, to 7.4 s.
    const html = renderToString(<HomeOverview />);
    const file = (img: Element) => new URL(img.getAttribute('src')!, 'http://x').searchParams.get('url')!;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const served = [...doc.querySelectorAll('section[aria-label="Community builds"] img')];
    expect(served).toHaveLength(12);
    expect(doc.querySelector('[data-shots]')!.getAttribute('data-shots')).toBe(served.map(file).join(' '));
    // The first row is on a 390px phone's first screen, and loads with the page.
    expect(served.map((img) => img.getAttribute('loading'))).toEqual([
      ...Array(3).fill('eager'),
      ...Array(9).fill('lazy'),
    ]);

    // A browser opening that page: a freshly loaded module reads the twelve
    // back and draws them where the server did, with nothing to repair.
    vi.resetModules();
    const { default: Fresh } = await import('./HomeOverview');
    const { hydrateRoot } = await import('react-dom/client');
    const { act } = await import('react');
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const repaired: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <Fresh />, { onRecoverableError: (e) => repaired.push(e) });
    });
    expect(repaired).toEqual([]);
    const srcs = () =>
      [...container.querySelectorAll('section[aria-label="Community builds"] img')].map(file);
    expect(srcs()).toEqual(served.map(file));
    await act(async () => root.render(<Fresh />));
    expect(srcs()).toEqual(served.map(file));
    await act(async () => root.unmount());
    container.remove();

    // Coming back to the front page in the same visit shows the same wall,
    // and so does a front page drawn with no server HTML under it.
    render(<Fresh />);
    expect(
      within(section('Community builds'))
        .getAllByRole('img')
        .map(file),
    ).toEqual(served.map(file));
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

  it('leaves builds shown in the posts or Use cases off the wall, so none is on the page twice', () => {
    render(<HomeOverview />);
    const wall = within(section('Community builds'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    for (const slug of [...QUOTED, 'dmitryleeo-russia']) {
      expect(wall).not.toContain(`/inside/${slug}`);
    }
  });

  it('shows four real-world cases under Use cases, with the eight-unit wall linked to Instagram', () => {
    render(<HomeOverview />);
    const world = section('Use cases');
    const figures = [...world.querySelectorAll('figure')];
    expect(figures).toHaveLength(4);
    expect(figures.map((f) => f.querySelector('.sceneTitle')?.textContent)).toEqual([
      "Dmitry Lee'O",
      'USER EXPERIENCE',
      'Anbu exhibition',
      'Seoul Design Festival',
    ]);
    const photoLinks = figures.map((f) => f.querySelector('a.scenePhoto')?.getAttribute('href'));
    expect(photoLinks).toEqual([
      '/inside/dmitryleeo-russia',
      '/inside/seunghun-san-francisco',
      '/inside/seunghun-anbu-seoul',
      'https://www.instagram.com/p/DgTXBUSSGrv/',
    ]);
    for (const figure of figures) {
      expect(within(figure).getByRole('img')).toBeTruthy();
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

  it('tells a beginner what the build guide says about the board, and nothing it does not', () => {
    const { container } = render(<HomeOverview />);
    const beginner = [...container.querySelectorAll('details')].find(
      (d) => d.querySelector('summary')!.textContent === 'Can I build one if I am a beginner?',
    )!;
    // BUILD_GUIDE.md: "every joint is big, forgiving through-hole, and the
    // board was deliberately kept that simple so a first-time solderer can
    // finish it". It says nothing of what iron it takes, and the answer
    // said "a basic soldering iron is enough" until 13 December 2026.
    expect(beginner.textContent).toMatch(/Every joint is big\s+and through-hole/);
    expect(beginner.textContent).toMatch(/someone soldering for\s+the first time can finish it/);
    expect(beginner.textContent).not.toMatch(/soldering iron/);
    // The first soldering jobs on the map, from their pins in builds.ts.
    expect(beginner.textContent).toMatch(/the first things they ever\s+soldered/);
    expect(beginner.textContent).toMatch(/two kids built one each on a rainy day/);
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
    const steps = section('Next steps').textContent!;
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
    const arrows = [...section('Next steps').querySelectorAll('svg')];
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
        '/inside/seunghun-san-francisco',
        '/contact',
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

  it('sizes the press logos by shape and by ink, so the eight carry about one weight', () => {
    render(<HomeOverview />);
    const logos = within(section('In the Press')).getAllByRole('img');
    expect(logos).toHaveLength(8);
    const size = (name: string) => {
      const img = logos.find((l) => l.getAttribute('alt') === name)!;
      return [Number(img.getAttribute('width')), Number(img.getAttribute('height'))];
    };
    expect(size('Hackster.io')).toEqual([31, 31]);
    expect(size('How-To Geek')).toEqual([43, 36]);
    expect(size('Mixmag Asia')).toEqual([105, 23]);
    expect(size('AMAZONA.de')).toEqual([102, 18]);
    // How much of each logo's box is ink as it is drawn, measured at 1440
    // on 12 December 2026. Sized by shape alone, the most a logo carried
    // was 2.8 times the least (Hackster's square and Yanko Design's thin
    // letters); a box that grows as the square root of how thin its ink
    // is brings that under 1.6.
    const ink: Record<string, number> = {
      'CreativeApplications.Net': 0.31,
      'Mixmag Asia': 0.1,
      'Yanko Design': 0.11,
      Synthtopia: 0.31,
      'Hackster.io': 0.36,
      'AMAZONA.de': 0.2,
      DigiKey: 0.26,
      'How-To Geek': 0.16,
    };
    const carried = logos.map((img) => {
      const [w, h] = size(img.getAttribute('alt')!);
      return w * h * ink[img.getAttribute('alt')!];
    });
    expect(Math.max(...carried) / Math.min(...carried)).toBeLessThan(1.6);
    for (const img of logos) {
      expect(Number(img.getAttribute('width'))).toBeLessThanOrEqual(110);
      expect(Number(img.getAttribute('height'))).toBeGreaterThanOrEqual(18);
    }
  });
  it('draws the eight press logos in one grey', () => {
    // 12 December 2026: drawn by how much ink each carried, Mixmag's and
    // Yanko Design's thin black words stood at full strength, at 0 of the
    // cream's 239, among six greys of 103 to 158. Now each is at the opacity
    // that brings its own ink to 0.56 of black, 105 on the cream.
    render(<HomeOverview />);
    const tone = (name: string) =>
      Number(
        within(section('In the Press'))
          .getByRole('img', { name })
          .style.getPropertyValue('--tone'),
      );
    // How dark each file's own ink is, measured from the files.
    const dark: Record<string, number> = {
      'CreativeApplications.Net': 1,
      'Mixmag Asia': 1,
      'Yanko Design': 1,
      Synthtopia: 0.98,
      'How-To Geek': 0.8,
      DigiKey: 0.68,
      'AMAZONA.de': 0.66,
    };
    for (const [name, d] of Object.entries(dark)) {
      expect(tone(name) * d).toBeCloseTo(0.56, 2);
    }
    expect(tone('Mixmag Asia')).toBe(0.56);
    // Hackster's grey square is lighter than that at full strength.
    expect(tone('Hackster.io')).toBe(1);
    expect(moduleCss('HomeOverview.module.css')).toMatch(/\.pressLogo\s*\{[^}]*opacity: var\(--tone, 0\.85\)/);
  });

  it('names every section under the hero with a heading, in the order they stand', () => {
    render(<HomeOverview />);
    const named = ['Community builds', 'Use cases', 'Questions', 'Next steps', 'In the Press'].map(
      (region) => within(section(region)).getByRole('heading', { level: 2 }).textContent,
    );
    const handBuilt = builds.filter((b) => b.kind === 'build' && b.category !== 'in-use');
    expect(named).toEqual([
      `Built by hand in ${countCountries(handBuilt)} countries`,
      'Use cases',
      'Questions',
      'Next steps',
      'In the Press',
    ]);
  });

  it('gives the steps under Questions the same section rhythm and mono kicker', () => {
    render(<HomeOverview />);
    const steps = section('Next steps');
    expect(within(steps).getByRole('heading', { level: 2 }).textContent).toBe('Next steps');
    expect(steps.textContent).not.toContain('Start where you are');
    expect(steps.classList.contains('section')).toBe(true);
    expect(steps.classList.contains('listSection')).toBe(true);
    expect(moduleCss('HomeLoop.module.css')).toMatch(/\.list\s*\{[^}]*border-top: 1px solid var\(--rule\);/);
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

  it('draws the press logos a quarter larger where the column has the room', () => {
    // 12 December 2026: at 1440 the eight stood at their phone size, 271px of
    // a 577px column and a 36px square under 54px titles.
    render(<HomeOverview />);
    const logos = within(section('In the Press')).getAllByRole('img') as HTMLImageElement[];
    for (const img of logos) expect(img.style.getPropertyValue('--w')).toBe(`${img.getAttribute('width')}px`);
    const css = moduleCss('HomeOverview.module.css');
    const wide = containerRule(css, 'calc(var(--w) * 1.25)')!;
    expect(wide.body).toMatch(/\.pressLogo\s*\{\s*width: calc\(var\(--w\) \* 1\.25\);/);
    const widths = logos.map((img) => Number(img.getAttribute('width')));
    const columns = [0, 1, 2, 3].map((c) => Math.max(...widths.filter((_, i) => i % 4 === c)));
    const gap = Number(css.match(/\.pressGrid\s*\{[^}]*gap: var\(--pf-home-head\) (\d+)px/)![1]);
    // Four columns a quarter larger and three gaps still fit the column the
    // rule starts at, and a phone's 342px column is under it.
    expect(columns.reduce((a, b) => a + b) * 1.25 + 3 * gap).toBeLessThanOrEqual(wide.min);
    expect(wide.min).toBeGreaterThan(390 - 48);
    expect(wide.min).toBeLessThanOrEqual(577);
    expect(css).toMatch(/\.pressCell\s*\{[^}]*min-height: 44px;/);
  });

  it('sizes the wall’s photos by the column, three a row to a 1440px window and four past it', () => {
    // A 560px tablet column had three 185px photos in four rows, and a
    // 1000px window's 348px column four 84px ones. Four a row from 440px
    // held a 1440px window's photos to 141px, under half the film.
    const css = moduleCss('HomeOverview.module.css');
    expect(css).toMatch(/\.photoWall\s*\{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    const four = containerRule(css, 'repeat(4, minmax(0, 1fr))')!;
    expect(four.body).toMatch(/\.photoWall\s*\{\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
    const tile = (column: number, n: number, gap: number) => (column - (n - 1) * gap) / n;
    // On a phone the wall runs past the 24px gutter to the screen's edges:
    // 112px photos at 390 before, 128px now.
    expect(css).toMatch(/@media \(max-width: 599px\)\s*\{\s*\.photoWall\s*\{\s*margin: 0 -24px;/);
    expect(tile(360, 3, 3)).toBeGreaterThan(115);
    expect(tile(390, 3, 3)).toBeCloseTo(128, 0);
    expect(tile(360 - 48, 3, 3)).toBeGreaterThan(100);
    // A 1440px window's 577px column is three a row, of 190px.
    expect(four.min).toBeGreaterThan(577);
    expect(tile(577, 3, 4)).toBeGreaterThan(185);
    expect(tile(four.min, 4, 4)).toBeGreaterThan(160);
    expect(css).toMatch(/\.wrap\s*\{[^}]*container-type: inline-size/);
  });

  it('shows the wall’s photos 3 by 4, in three rows of three or of four', () => {
    // 12 December 2026: each tile was square, and 20 of the 25 photos the
    // wall picks from are 3 by 4 or taller, so a quarter of an upright
    // panel was cut: on a 390px phone's first screen, the tops of the
    // panels and the knobs under them.
    const css = moduleCss('HomeOverview.module.css');
    expect(css).toMatch(/\.photoTile\s*\{[^}]*aspect-ratio: 3 \/ 4;/);
    expect(css).not.toMatch(/\.photoTile\s*\{[^}]*aspect-ratio: 1 \/ 1;/);
    // Three columns show the first nine of the twelve, and four all twelve,
    // so the wall stays three rows: as tall as four rows of squares were.
    expect(css).toMatch(/\.photoTile:nth-child\(n \+ 10\)\s*\{\s*display: none;/);
    const four = containerRule(css, 'repeat(4, minmax(0, 1fr))')!;
    expect(four.body).toMatch(/\.photoTile:nth-child\(n \+ 10\)\s*\{\s*display: block;/);
    const tile = (column: number, n: number, gap: number) => (column - (n - 1) * gap) / n;
    // Three rows of 3 by 4 tiles against four rows of squares, one gap apart.
    const wall = (column: number, n: number, gap: number) => 3 * ((tile(column, n, gap) * 4) / 3) + 2 * gap;
    const squares = (column: number, n: number, gap: number) => 4 * tile(column, n, gap) + 3 * gap;
    // A 390px phone's wall runs the screen's width; a 1440px window's
    // column is 577px.
    expect(squares(390, 3, 3) - wall(390, 3, 3)).toBe(3);
    expect(squares(577, 3, 4) - wall(577, 3, 4)).toBeCloseTo(4, 6);
    // Twelve tiles still come, from the server and from the browser.
    const html = renderToString(<HomeOverview />);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelectorAll('section[aria-label="Community builds"] a img')).toHaveLength(12);
  });

  it('asks the image optimizer for the width each photo is drawn at', async () => {
    const sizes = (img: Element) => img.getAttribute('sizes');
    const file = (img: Element) => new URL(img.getAttribute('src')!, 'http://x').searchParams.get('url')!;
    // 12 December 2026: the wall said 150px for any desktop window, and a
    // 1440px window draws its photos at 190px, 1920 at 204px. A photo wider
    // than its tile is drawn wider than the tile, by the photo's own shape:
    // shooter's 3263 by 1296 at 3.36 tiles, and asked for one tile's width
    // it was a blur on a 360px phone.
    const tile =
      '(max-width: 900px) calc(min(33vw, 190px)), (max-width: 1644px) calc(16.6vw - 49px), calc(12.5vw - 35px)';
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      vi.resetModules();
      const { default: Fresh } = await import('./HomeOverview');
      render(<Fresh />);
      for (const img of within(section('Community builds')).getAllByRole('img')) {
        const [w, h] = jpegSize(file(img));
        const wide = (w / h) * (4 / 3);
        if (wide <= 1.01) {
          expect(sizes(img)).toBe(tile);
        } else {
          const k = Number(sizes(img)!.match(/\* ([\d.]+)\)/)![1]);
          expect(k).toBeGreaterThanOrEqual(wide);
          expect(k).toBeLessThan(wide + 0.02);
          expect(sizes(img)).toBe(
            `(max-width: 900px) calc((min(33vw, 190px)) * ${k}), (max-width: 1644px) calc((16.6vw - 49px) * ${k}), calc((12.5vw - 35px) * ${k})`,
          );
          seen.add(file(img));
        }
      }
      cleanup();
    }
    expect(seen.has('/builds/shooter/main.jpg')).toBe(true);
    const at = (vw: number, expr: string) => {
      const [a, b] = expr.match(/[\d.]+/g)!.map(Number);
      return (a / 100) * vw - b;
    };
    expect(at(1440, 'calc(16.6vw - 49px)')).toBeCloseTo(190, 0);
    expect(at(1920, 'calc(12.5vw - 35px)')).toBeCloseTo(205, 0);
    render(<HomeOverview />);
    // The posts said 410px for every window from 1340px, and a 1440px
    // window fetched a 640px file for a 276px photo.
    const posts = [...section('About Patternflow').querySelectorAll('figure img')];
    expect(posts).toHaveLength(3);
    for (const img of posts.slice(0, 2)) {
      expect(sizes(img)).toBe(
        '(max-width: 599px) calc(100vw), (max-width: 900px) 270px, (max-width: 1335px) 520px, calc(25vw - 80px)',
      );
    }
    // saladman's photo is drawn 1.5 times over, so it asks for 1.5 times
    // each width.
    expect(sizes(posts[2])).toBe(
      '(max-width: 599px) calc(100vw * 1.5), (max-width: 900px) 405px, (max-width: 1335px) 780px, calc((25vw - 80px) * 1.5)',
    );
    expect(at(1440, 'calc(25vw - 80px)')).toBe(280);
    expect(at(1920, 'calc(25vw - 80px)')).toBe(400);
  });

  it('lays each builder’s post out as Instagram does: who and where, the build, then their words', () => {
    // 12 December 2026: three columns of 176px at 1440, SimonePDA's words
    // 16 lines and saladman's 5 under one row of photos. Then a row that
    // moved sideways under 440px: on a 390px phone one post showed, the
    // next ran off the screen's edge cut mid-word, and the third was out of
    // sight. Then a photo of 129 by 172px floated in two fifths of a 390px
    // phone's column, with the words beside it and then under it, an L of
    // type: SimonePDA's ran seven lines beside the photo and four under.
    const css = moduleCss('HomeOverview.module.css');
    expect(css).not.toMatch(/grid-auto-flow: column/);
    expect(css).not.toMatch(/overflow-x: auto/);
    expect(css).not.toMatch(/scroll-snap/);
    expect(css).not.toMatch(/float:/);
    render(<HomeOverview />);
    const posts = [...section('About Patternflow').querySelectorAll('figure')];
    expect(posts).toHaveLength(3);
    for (const post of posts) {
      // The name and the place over the photo, as a post's header, and the
      // words under it.
      expect([...post.children].map((k) => k.tagName)).toEqual(['FIGCAPTION', 'A', 'BLOCKQUOTE']);
      expect(post.children[0].textContent).toMatch(/Built in /);
    }
    // One column under 520px: the header, the photo, the words. The photo
    // is 4 by 5, Instagram's portrait post, and on a phone it runs from one
    // edge of the screen to the other, as the wall over it does.
    expect(css).toMatch(/\.post\s*\{[^}]*grid-template-areas: 'meta' 'photo' 'text';/);
    expect(css).toMatch(/\.postPhoto\s*\{[^}]*aspect-ratio: 4 \/ 5;/);
    expect(css).toMatch(
      /@media \(max-width: 599px\)\s*\{\s*\.photoWall\s*\{\s*margin: 0 -24px;\s*\}\s*\.postPhoto\s*\{\s*margin: 0 -24px;\s*\}/,
    );
    // From 520px the photo takes half the column, and the header and the
    // words stand beside it. It was a third, 184px at 1440. In a 442px
    // column half was 209px, and SimonePDA's words ran 80px past its foot.
    const wide = containerRule(css, '.post {')!;
    expect(wide.min).toBe(520);
    expect(wide.body).toMatch(
      /\.post\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);[^}]*grid-template-areas: 'photo meta' 'photo text';/,
    );
    expect(wide.body).toMatch(/\.postPhoto\s*\{\s*margin: 0;/);
    // Beside the photo the words stand --pf-home-tight under the name and
    // the place, as they stand under the photo on a phone. They were 4px
    // under it until 12 December 2026.
    expect(wide.body).toMatch(/\.post\s*\{[^}]*row-gap: var\(--pf-home-tight\);/);
  });

  it('starts every step on the column’s left edge, with no name of its own beside it', () => {
    // 12 December 2026: from a 440px column the name (Build, Play, Make,
    // Share) stood in a 72px column beside a title that said its verb again,
    // and the titles began 92px in from the edge every other line starts on.
    const loop = moduleCss('HomeLoop.module.css');
    expect(loop).not.toMatch(/\.step\b/);
    expect(loop).not.toMatch(/@container/);
    // The second column is the arrow's own width, which grows with the
    // step's title (HomeLoop.test.tsx).
    expect(loop).toMatch(/\.row\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\) auto;/);
    // The words run under the arrow to the column's edge: held to the first
    // column they stopped 32px short of it on a 390px phone.
    expect(loop).toMatch(/\.body\s*\{[^}]*grid-column: 1 \/ -1;/);
    render(<HomeOverview />);
    for (const row of within(section('Next steps')).getAllByRole('link')) {
      expect(row.children[0].className).toBe('title');
    }
  });
});
