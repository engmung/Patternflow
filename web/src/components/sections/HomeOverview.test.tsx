import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
  it('links to the repository just above Open-source hardware', () => {
    render(<HomeOverview />);
    const about = section('About Patternflow');
    const repo = within(about).getByRole('link', { name: 'All project files on GitHub' });
    const heading = within(about).getByRole('heading', { name: 'Open-source hardware' });
    expect([...about.querySelectorAll('a, h2')].slice(0, 2)).toEqual([repo, heading]);
    expect(repo).toHaveAttribute('href', 'https://github.com/engmung/Patternflow');
    expect(repo).toHaveAttribute('target', '_blank');
    expect(repo).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('keeps the three blocks of prose as the maker wrote them, with no links', () => {
    render(<HomeOverview />);
    const about = section('About Patternflow');
    expect(within(about).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Open-source hardware',
      'Media art anyone can make',
      'Easy and fun',
    ]);
    const prose = [...about.querySelectorAll('p.blockBody')];
    expect(prose).toHaveLength(3);
    expect(prose[2].textContent).toContain('together they become a living ecosystem.');
    expect(prose[1].textContent).toBe(
      "Even if you've never soldered before, you can finish the hardware. You don't need to write code either. Use AI to create your own pattern and share it with everyone.",
    );
    for (const p of prose) expect(p.querySelectorAll('a')).toHaveLength(0);
    // Inside the blocks only the builders' photos link to their pins.
    for (const a of about.querySelectorAll('.block a')) {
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
    const excerpts = [
      "it's like a nice crossover of hacker culture and arts",
      'fully Open Sourced and very well documented, that is the true meaning of open sourcing a project.',
      'I had to build one for me and my kids to jam with.',
    ];
    expect(posts.map((post) => post.querySelector('blockquote')?.textContent)).toEqual(excerpts);
    // saladman's Patternflow is the lower left of a wall of boomboxes, so the
    // photo is drawn 1.5 times from there and the lit panel runs the post.
    // The other two fill their photos and are drawn as they are.
    const zoom = (post: HTMLElement) => (post.querySelector('a > span') as HTMLElement).style;
    expect(zoom(posts[0]).transform).toBe('');
    expect(zoom(posts[1]).transform).toBe('');
    expect(zoom(posts[2]).transform).toBe('scale(1.5)');
    expect(zoom(posts[2]).transformOrigin).toBe('2% 88%');
    const rest = ['an important way to connect', 'patterns designed and coded using even simple chatbots', 'a beautiful journey'];
    for (const [i, post] of posts.entries()) {
      const pin = builds.find((b) => b.slug === order[i])!;
      const quote = post.querySelector('blockquote')!;
      const toggle = within(post).getByRole('button', { name: `Read full quote by ${pin.maker}` });
      expect(within(post).getByRole('img')).toBeTruthy();
      expect(post.textContent).not.toContain(pin.location.label);
      expect(toggle).toHaveAttribute('aria-controls', quote.id);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(quote.textContent).toContain(excerpts[i]);
      expect(quote.textContent).toContain(rest[i]);
      expect(post.textContent).toContain(pin.location.label);
      expect(within(about).getAllByRole('button', { expanded: true })).toHaveLength(1);
      fireEvent.click(within(post).getByRole('button', { name: `Collapse quote by ${pin.maker}` }));
      expect(quote.textContent).toBe(excerpts[i]);
      expect(post.textContent).not.toContain(pin.location.label);
    }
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
    // The display size belongs to the hero's line.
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

  it('offers the browser instrument right after Use cases, before the questions', () => {
    const { container } = render(<HomeOverview />);
    const regions = [...container.querySelectorAll('section')].map((s) => s.getAttribute('aria-label'));
    expect(regions).toEqual([
      'Community builds',
      'About Patternflow',
      'Use cases',
      'Next steps',
      'Questions',
      'In the Press',
    ]);
    const steps = within(section('Next steps')).getAllByRole('link');
    expect(steps.map((a) => a.getAttribute('href'))).toEqual([
      '/pattern',
      '/guide/build',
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

  it('opens the builders’ photos from Use cases and links to their videos in the captions', () => {
    render(<HomeOverview />);
    const world = section('Use cases');
    const figures = [...world.querySelectorAll('figure')];
    expect(figures.map((f) => f.querySelector('.sceneTitle')?.textContent)).toEqual([
      'Christmas on the big screen',
      'Figures',
      'RELE in Naples',
      'A signed artwork',
      'Playing a painting',
      'Eight panels in sync',
    ]);
    const photoLinks = figures.map((f) => f.querySelector('a.scenePhoto')?.getAttribute('href'));
    expect(photoLinks).toEqual([
      '/inside/seunghun-sdsc-seoul',
      '/inside/dmitryleeo-russia',
      '/inside/rele-connect-italy',
      '/inside/seunghun-san-francisco',
      '/inside/seunghun-anbu-seoul',
      'https://www.instagram.com/p/DgTXBUSSGrv/',
    ]);
    for (const figure of figures) {
      expect(within(figure).getByRole('img')).toBeTruthy();
    }
    const liveTab = 'https://www.youtube.com/@dmitryleeo/streams';
    expect(within(figures[1]).getByRole('link', { name: 'Watch on YouTube' }))
      .toHaveAttribute('href', liveTab);
    expect(builds.find((build) => build.slug === 'dmitryleeo-russia')?.links)
      .toContainEqual(expect.objectContaining({ href: liveTab }));
    expect(within(figures[2]).getByRole('link', { name: 'Watch on Instagram' }))
      .toHaveAttribute('href', 'https://www.instagram.com/p/Dg5oiVxCJnE/');
    const covers = figures.slice(0, 3).map((figure) =>
      new URL(within(figure).getByRole('img').getAttribute('src')!, 'http://x').searchParams.get('url'),
    );
    expect(covers).toEqual(['/builds/sdsc/tree.jpg', '/builds/dmitryleeo/figures.jpg', '/builds/rele/party.jpg']);
    for (const slug of ['dmitryleeo-russia', 'rele-connect-italy']) {
      const images = builds.find((build) => build.slug === slug)!.images!;
      expect(images.length).toBeGreaterThan(1);
      for (const image of images) expect(jpegSize(image.src)[0]).toBeGreaterThan(0);
    }
  });

  it('opens the Christmas set without hardware and keeps the setup guide on the Seoul pin', () => {
    render(<HomeOverview />);
    const pin = builds.find((b) => b.slug === 'seunghun-sdsc-seoul')!;
    const card = within(section('Use cases')).getByText('Christmas on the big screen').closest('figure')!;
    const play = 'https://engmung.github.io/patternflow-ensemble/#christmas';
    const watch = 'https://www.instagram.com/p/Dg68BQmyeos/';
    const guide = 'https://engmung.github.io/patternflow-ensemble/show-guide.html#en';
    expect(pin).toMatchObject({ kind: 'showing', category: 'in-use', originId: 'seoul-v1', date: '2026-12' });
    expect(pin.description).toMatch(/Seoul Design Startup Center.*press Play.*fourth knob/);
    expect(pin.links?.map((link) => link.href)).toEqual([play, watch, guide]);
    expect(card).toHaveTextContent(/press Play and drag the fourth knob up/);
    expect(within(card).getByRole('link', { name: 'Try it without a panel' })).toHaveAttribute('href', play);
    expect(within(card).getByRole('link', { name: 'Watch on Instagram' })).toHaveAttribute('href', watch);
    expect(card.querySelector('a.scenePhoto')).toHaveAttribute('href', `/inside/${pin.slug}`);
    expect(pin.images?.map((img) => img.src)).toEqual(['/builds/sdsc/tree.jpg', '/builds/sdsc/galaxy.jpg']);
    for (const img of pin.images!) expect(jpegSize(img.src)).toEqual([960, 1200]);
  });

  function phoneCarousel() {
    render(<HomeOverview />);
    const cases = section('Use cases');
    const row = cases.querySelector<HTMLElement>('#use-cases')!;
    Object.defineProperties(row, {
      clientWidth: { value: 390 },
      scrollWidth: { value: 48 + 318 * row.children.length + 10 * (row.children.length - 1) },
    });
    Array.from(row.children).forEach((card, i) => {
      Object.defineProperties(card, {
        offsetWidth: { value: 318 },
        offsetLeft: { value: 24 + 328 * i },
      });
    });
    row.scrollTo = vi.fn();
    return { cases, row, photos: within(row).getAllByRole('img') };
  }

  it('keeps the arrows and dots in step with a swipe', () => {
    const { cases, row } = phoneCarousel();
    const back = within(cases).getByRole('button', { name: 'Previous use case' });
    const next = within(cases).getByRole('button', { name: 'Next use case' });
    const status = within(cases).getByRole('status');
    const current = () => [...cases.querySelectorAll('[data-current]')].findIndex(
      (dot) => dot.getAttribute('data-current') === 'true',
    );
    expect(back).toBeDisabled();
    expect(current()).toBe(0);
    fireEvent.click(next);
    expect(row.scrollTo).toHaveBeenCalledWith({ left: 316 });
    fireEvent.scroll(row, { target: { scrollLeft: 644 } });
    expect(current()).toBe(2);
    expect(status).toHaveTextContent('3 of 6. RELE in Naples');
    fireEvent.scroll(row, { target: { scrollLeft: row.scrollWidth - row.clientWidth } });
    expect(next).toBeDisabled();
    expect(current()).toBe(5);
    expect(status).toHaveTextContent('6 of 6. Eight panels in sync');
    fireEvent.click(back);
    expect(row.scrollTo).toHaveBeenCalledWith({ left: 1300 });
    fireEvent.scroll(row, { target: { scrollLeft: -230 } });
    expect(back).toBeDisabled();
    expect(current()).toBe(0);
  });

  it('leaves touch scrolling to the browser and moves to a tapped preview', () => {
    const { row, photos } = phoneCarousel();
    const touch = { pointerType: 'touch', pointerId: 2 };
    fireEvent.pointerDown(photos[0], { ...touch, clientX: 290 });
    fireEvent.pointerMove(photos[0], { ...touch, clientX: 110 });
    fireEvent.pointerCancel(photos[0], touch);
    expect(row.scrollLeft).toBe(0);
    expect(row.scrollTo).not.toHaveBeenCalled();
    const path = window.location.pathname;
    fireEvent.click(photos[1], { detail: 1 });
    expect(row.scrollTo).toHaveBeenCalledWith({ left: 316 });
    expect(window.location.pathname).toBe(path);
    fireEvent.scroll(row, { target: { scrollLeft: 316 } });
    expect(row.children[1]).toHaveAttribute('data-active', 'true');
  });

  it('follows a mouse drag without opening the photo on release and keeps ordinary clicks', () => {
    const { row, photos } = phoneCarousel();
    const mouse = { pointerType: 'mouse', pointerId: 1, button: 0 };
    const path = window.location.pathname;
    fireEvent.pointerDown(photos[0], { ...mouse, clientX: 260 });
    fireEvent.pointerMove(photos[0], { ...mouse, clientX: 120 });
    expect(row.scrollLeft).toBe(140);
    fireEvent.pointerUp(row, { ...mouse, clientX: 120 });
    expect(row).not.toHaveAttribute('data-dragging');
    expect(row.scrollTo).toHaveBeenCalledWith({ left: 316 });
    fireEvent.click(photos[0], { detail: 1 });
    expect(window.location.pathname).toBe(path);
    fireEvent.scroll(row, { target: { scrollLeft: 316 } });
    fireEvent.pointerDown(photos[1], { ...mouse, clientX: 120 });
    fireEvent.pointerUp(photos[1], { ...mouse, clientX: 122 });
    fireEvent.click(photos[1], { detail: 1 });
    expect(window.location.pathname).toBe('/inside/dmitryleeo-russia');
    window.history.replaceState(null, '', path);
  });

  it('recommends building your own right after the assembled option', () => {
    render(<HomeOverview />);
    const buy = within(section('Questions')).getByText('Can I buy one?').closest('details')!;
    const paragraphs = buy.querySelectorAll('p');
    expect(paragraphs[0]).toHaveTextContent(/assembled Patternflow.*Crowd Supply/);
    expect(paragraphs[0].querySelector('a')).toHaveAttribute('href', 'https://www.crowdsupply.com/engmung/patternflow');
    expect(paragraphs[1]).toHaveTextContent(/^We still recommend building your own\.$/);
    expect(paragraphs[1].querySelector('a')).toHaveAttribute('href', '/guide/build');
    expect(paragraphs[2]).toHaveTextContent(/signed work.*certificate.*\$750.*\$500/);
    expect(paragraphs[2].querySelector('a')).toHaveAttribute('href', '/contact');
    expect(paragraphs[3]).toHaveTextContent('$23,000');
  });

  it('gives the cost and time before linking to the build guides', () => {
    const { container } = render(<HomeOverview />);
    const how = [...container.querySelectorAll('details')].find(
      (d) => d.querySelector('summary')!.textContent === 'How do I build one?',
    )!;
    const paragraphs = how.querySelectorAll('p');
    expect(paragraphs[0]).toHaveTextContent(/\$100–\u2060200.*about an hour.*30 minutes for soldering and 30 for assembly/);
    expect(paragraphs[1]).toHaveTextContent(/two weeks.*ten hours to print on a 256 mm bed/);
    expect(paragraphs[2].querySelector('a')).toHaveAttribute('href', '/guide/build');
  });

  it('tells a beginner what the build guide says about the board, and nothing it does not', () => {
    const { container } = render(<HomeOverview />);
    const beginner = [...container.querySelectorAll('details')].find(
      (d) => d.querySelector('summary')!.textContent === 'Can I build one as a beginner?',
    )!;
    expect(beginner.textContent).toMatch(/Every solder joint is big through-hole/);
    expect(beginner.textContent).toMatch(/first-timer can finish it/);
    expect(beginner.textContent).not.toMatch(/soldering iron/);
    // The first soldering jobs on the map, from their pins in builds.ts.
    expect(beginner.textContent).toMatch(/first-time soldering\s+jobs/);
    expect(beginner.textContent).toMatch(/Two kids in Switzerland built one each on a rainy day/);
  });

  it('answers how a pattern gets made, and leaves what the steps say to the steps', () => {
    const { container } = render(<HomeOverview />);
    const answer = (q: string) =>
      [...container.querySelectorAll('details')].find((d) => d.querySelector('summary')!.textContent === q)!
        .textContent!;
    expect(answer('Where do I make patterns?')).toMatch(/Copy its prompt into any AI and paste the\s+result back in/);
    const steps = section('Next steps').textContent!;
    const answers = section('Questions').textContent!;
    for (const said of ['No account, no install.', 'No coding needed.']) {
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

  it('separates sound on the panel from playing a set in a browser', () => {
    const { container } = render(<HomeOverview />);
    const sound = [...container.querySelectorAll('details')].find(
      (d) => d.querySelector('summary')!.textContent === 'Does it work with sound or MIDI?',
    )!;
    expect(sound).toHaveTextContent(/On the panel, the Audio edition.*microphone.*MIDI/);
    expect(sound).toHaveTextContent('The on-screen knobs work without a panel.');
    expect(sound.querySelector('a[href^="https://engmung.github.io/"]'))
      .toHaveAttribute('href', 'https://engmung.github.io/patternflow-ensemble/');
  });

  it('asks the questions someone from Instagram asks, in their order', () => {
    const { container } = render(<HomeOverview />);
    const questions = [...container.querySelectorAll('summary')].map((s) => s.textContent);
    expect(questions).toEqual([
      'Can I buy one?',
      'Can I build one as a beginner?',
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
        'https://github.com/engmung/Patternflow/blob/main/BUILD_GUIDE.md',
        '/guide/build',
        '/build',
        '/pattern-lab',
        '/community',
        '/pattern',
        '/editions',
        '/features',
        'https://engmung.github.io/patternflow-ensemble/',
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
    const named = ['Community builds', 'Use cases', 'Next steps', 'Questions', 'In the Press'].map(
      (region) => within(section(region)).getByRole('heading', { level: 2 }).textContent,
    );
    const handBuilt = builds.filter((b) => b.kind === 'build' && b.category !== 'in-use');
    expect(named).toEqual([
      `Built by hand in ${countCountries(handBuilt)} countries`,
      'Use cases',
      'Next steps',
      'Questions',
      'In the Press',
    ]);
  });

  it('gives the steps above Questions the same section rhythm and mono kicker', () => {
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
    const posts = [...section('About Patternflow').querySelectorAll('figure img')];
    expect(posts).toHaveLength(3);
    for (const img of posts.slice(0, 2)) {
      expect(sizes(img)).toBe(
        '(max-width: 900px) calc(min(26vw - 12px, 128px)), calc(min(13vw - 37px, 128px))',
      );
    }
    expect(sizes(posts[2])).toBe(
      '(max-width: 900px) calc(min(26vw - 12px, 128px) * 1.5), calc(min(13vw - 37px, 128px) * 1.5)',
    );
    const scenes = section('Use cases').querySelectorAll('img');
    expect(scenes).toHaveLength(6);
    for (const img of scenes) {
      expect(sizes(img)).toBe(
        '(max-width: 599px) calc(100vw - 72px), (max-width: 900px) 512px, (max-width: 1190px) 440px, calc(25vw - 80px)',
      );
    }
  });

  it('keeps a short excerpt beside the portrait and gives the full quote its own line', () => {
    const css = moduleCss('HomeOverview.module.css');
    const quoteRules = [...css.matchAll(/\.post\w*[^{}]*\{([^}]*)\}/g)].map((rule) => rule[1]).join('\n');
    expect(quoteRules).not.toMatch(/grid-auto-flow: column|overflow-x: auto|scroll-snap|float:/);
    expect(css).toContain('grid-template-columns: min(26%, 128px) minmax(0, 1fr)');
    expect(css).toContain("grid-template-areas: 'photo text' 'photo meta'");
    expect(css).toMatch(/\.postPhoto\s*\{[^}]*aspect-ratio: 4 \/ 5;/);
    expect(css).not.toMatch(/\.postPhoto\s*\{[^}]*margin: 0 -24px/);
    expect(css).toMatch(/\.post\[data-open='true'\]\s*\{[^}]*'photo meta' 'text text'/);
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
