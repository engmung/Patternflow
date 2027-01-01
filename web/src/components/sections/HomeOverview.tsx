'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { communityHref } from '@/lib/community/apiBase';
import { CROWD_SUPPLY_URL } from '@/lib/crowdSupply';
import { captureEvent } from '@/lib/posthogEvents';
import { builds, countCountries, ENSEMBLE_URL } from './InsideGlobe/builds';
import HomeLoop from './HomeLoop';
import TabLink from './TabLink';
import styles from './HomeOverview.module.css';

interface PosterBlock {
  title: string;
  body: string;
  // The builder whose build and words stand under the block.
  voice: BuilderQuote;
}

interface BuildShot {
  slug: string;
  src: string;
  alt: string;
}

interface BuilderQuote {
  slug: string;
  // Use a photo with the panel lit where the pin has one.
  photo: number;
  // For a photo where the build is a small part of the room: how many times
  // over the photo is drawn, and the point it grows from, so the build
  // fills the post.
  zoom?: { scale: number; origin: string };
  excerpt: string;
  quote: string;
  author: string;
}

interface PressItem {
  name: string;
  href: string;
  logo: string;
  // The file's own width and height, for its shape.
  size: [number, number];
  // How dark its own ink is in grey on white, 0 to 1: 1 for black, 0.68
  // for DigiKey's red. A logo of two greys gives its darker one.
  dark: number;
  // How much of its box the logo covers in ink, as it is drawn on the
  // cream: the box's darkening, as square pixels of black, over the box's
  // own square pixels. Measured at 1440 on 12 December 2026: 0.36 for
  // Hackster's filled square, 0.10 for Mixmag's thin letters.
  ink: number;
  invertToInk?: boolean;
}

interface Question {
  q: string;
  a: ReactNode;
}

interface SceneItem {
  slug: string;
  photo: number;
  position: string;
  title: string;
  // Direct link for the photo. Defaults to /inside/<slug>.
  href?: string;
  ariaLabel?: string;
  note: ReactNode;
}

const SHOT_COUNT = 12;
const away = { target: '_blank', rel: 'noopener noreferrer' } as const;

// The maker's three blocks, each with one builder's build and words under
// it. Each post shows what the block over it says. jof's Patternflood, a
// birch box cut at a community makerspace and shared in the Build tab,
// stands under "People keep sharing their own enclosures"; SimonePDA's
// clear acrylic laser-cut case and "patterns designed and coded using even
// simple chatbots" under "Use AI to create your own pattern"; and
// saladman's, built "for me and my kids to jam with", under "Easy and fun".
// The quotes are as their writers wrote them.
const POSTER_BLOCKS: PosterBlock[] = [
  {
    title: 'Open-source hardware',
    body:
      'The schematics and build guide are public online, so anyone in the world can build and play one. People keep sharing their own enclosures and variations of light.',
    voice: {
      slug: 'jof-patternflood-usa',
      photo: 0,
      excerpt: "it's like a nice crossover of hacker culture and arts",
      quote:
        "in a world with so much bullshit, rent-seeking, and general misery having something so simple and pure like this to share with other people feels like an important way to connect in an honest way. it's like a nice crossover of hacker culture and arts",
      author: 'jof',
    },
  },
  {
    title: 'Media art anyone can make',
    body:
      "Even if you've never soldered before, you can finish the hardware. You don't need to write code either. Use AI to create your own pattern and share it with everyone.",
    voice: {
      slug: 'simonepda-lasercut-uae',
      photo: 0,
      excerpt: 'fully Open Sourced and very well documented, that is the true meaning of open sourcing a project.',
      quote:
        'This one stands out because it is both huge and interactive. Generative Art using AI to code is another cool recent development and this design is made explicitly to include patterns designed and coded using even simple chatbots. Last but not least important is fully Open Sourced and very well documented, that is the true meaning of open sourcing a project.',
      author: 'SimonePDA',
    },
  },
  {
    title: 'Easy and fun',
    body:
      'Skill grows out of curiosity. Starting should be easy and fun. Each attempt adds up, and together they become a living ecosystem.',
    voice: {
      slug: 'saladman-uk',
      photo: 0,
      // The panel is on the shelf below the boomboxes, on the left.
      zoom: { scale: 1.5, origin: '2% 88%' },
      excerpt: 'I had to build one for me and my kids to jam with.',
      quote:
        'Patternflow is such a crazy, cool and unique thing I had to build one for me and my kids to jam with. This is the start of a beautiful journey',
      author: 'saladman',
    },
  },
];

// Only builds made by other people — never exhibitions, sales, or Seunghun's own units.
const COMMUNITY_BUILDS = builds.filter(
  (b) => b.category === 'builds' && b.maker !== 'Seunghun LEE' && b.images && b.images.length > 0,
);
// Count every hand-built Patternflow on the map (standard builds plus
// hardware projects like Belgium's norns mirror, excluding showings and
// in-use pins) so the wall agrees with the globe beside it: 15 countries on
// 13 December 2026.
const HAND_BUILT_COUNTRIES = countCountries(
  builds.filter((b) => b.kind === 'build' && b.category !== 'in-use'),
);

// The wall is the first thing under the hero, so each build stands there with
// its panel lit: these are the pin's photos that show it, by their place in
// the pin's list. The wall picked from all of them, and on 12 December 2026
// a first screen at 390px held a bare PCB, an unlit panel on a board and a
// case in a hand among its nine. A photo where the lit panel is a small
// part of a room or of a breadboard is left out too: the wall crops each to
// a square of 128px on a phone. A pin missing from this list shows any of
// its photos, so a new build reaches the wall before anyone lists it here;
// an empty list keeps a build off it. SimonePDA's laser-cut cases are shown
// switched off, from the back and with the board in its box.
const LIT_PHOTOS: Record<string, number[]> = {
  'nath-uk': [0],
  'shooter-poland': [0],
  'enerjoy-norway': [0],
  'simonepda-uae': [],
  'nick-usa': [0],
  'jon-usa': [1],
  'alfredo-mexico': [0, 2],
  'slowrush-uk': [0, 1, 2],
  'philipppp-germany': [0],
  'mbchars-ukraine': [0, 1],
  'zuperzuche-russia': [0, 1],
  'simonepda-lasercut-uae': [],
  'besoiobiy-russia': [0],
  'dmitryleeo-russia': [0, 1, 2, 3],
  'angryrobot-usa': [0, 2],
  'philill-switzerland': [0, 1, 3],
  'zeddi-australia': [0],
  'jackyli-china': [0, 2],
  'roobydog-usa': [0, 1],
  'mrtn2433-germany': [0, 1, 2],
};

// The wall's photos that are wider than its 3 by 4 tiles, by how many tile
// widths each is drawn across to fill the tile's height. The optimizer is
// asked for that width: asked for the tile's own, it sent shooter's 3263 by
// 1296 photo at a third of the width it is drawn at, and on a 360px phone
// the panel in it was a blur.
const WIDE_PHOTOS: Record<string, number> = {
  '/builds/shooter/main.jpg': 3.36, // 3263 by 1296
  '/builds/philill/table.jpg': 1.78, // 2000 by 1500
  '/builds/mbchars/front.jpg': 1.34, // 2000 by 2000
  '/builds/mbchars/angle.jpg': 1.34, // 2000 by 2000
  '/builds/slowrush/clock.jpg': 1.19, // 1773 by 2000
  '/builds/roobydog/green.jpg': 1.78, // 2000 by 1500
  '/builds/roobydog/wave.jpg': 2.38, // 854 by 480
};

// A third of the column, and a quarter of it from a 680px column (a 1645px
// window): 190px at 1440, 204px at 1920 and 287px at 2560, where it said
// 150px for every desktop window. Times WIDE_PHOTOS for a wide photo.
function wallSizes(src: string): string {
  const wide = WIDE_PHOTOS[src];
  const width = (tile: string) => (wide ? `calc((${tile}) * ${wide})` : `calc(${tile})`);
  return `(max-width: 900px) ${width('min(33vw, 190px)')}, (max-width: 1644px) ${width('16.6vw - 49px')}, ${width('12.5vw - 35px')}`;
}

function litPhotos(build: (typeof COMMUNITY_BUILDS)[number]) {
  const lit = LIT_PHOTOS[build.slug];
  return lit ? lit.map((i) => build.images![i]).filter(Boolean) : build.images!;
}

// The builds shown in the builder posts and in Use cases below are
// left out of the wall, so no build appears on the page twice, and so is a
// build with no lit photo: 14 of the 19 on 13 December 2026.
function pickRandomShots(count: number): BuildShot[] {
  const pool = COMMUNITY_BUILDS.filter((b) => !SHOWN_BELOW.has(b.slug) && litPhotos(b).length > 0);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count).map((b) => {
    const imgs = litPhotos(b);
    const picked = imgs[Math.floor(Math.random() * imgs.length)];
    return { slug: b.slug, src: picked.src, alt: picked.alt };
  });
}

// The wall is twelve builds picked at random, and a column of three a row
// shows the first nine (HomeOverview.module.css). The server picks them when
// it draws the page, which for the front page is once per build of the site,
// and sends them as photos in the HTML, with their sources written in the
// wall's data-shots. The browser reads its twelve back from there, so the
// wall it wakes up to is the one already on the screen. A front page opened
// from another page of the site comes with no HTML of the server's, and
// there the browser picks its own twelve. Either way the pick is kept for
// the life of the page, so leaving the front and coming back shows the same
// wall.
//
// The server sent twelve empty tiles until 12 December 2026, and the browser
// filled them once its scripts had woken. With a phone's CPU at a quarter of
// the speed and 1.6 Mbps, the throttle Lighthouse tests a phone with, the
// poster was drawn at 1.3 s and the tiles stood empty under "Built by hand
// in 14 countries" until 7.4 s; their first row was drawn at 8.8 s. Before
// that the server sent the twelve newest, which the browser swapped for its
// own twelve as soon as it woke: a wall that changed under the reader's eye.
let pickedShots: BuildShot[] | null = null;
const noSubscription = () => () => {};
const WALL_SHOTS = 'data-shots';

function wallInPage(): BuildShot[] | null {
  if (typeof document === 'undefined') return null;
  const listed = document.querySelector(`[${WALL_SHOTS}]`)?.getAttribute(WALL_SHOTS);
  if (!listed) return null;
  const shots: BuildShot[] = [];
  for (const src of listed.split(' ')) {
    const build = COMMUNITY_BUILDS.find((b) => b.images!.some((image) => image.src === src));
    const image = build?.images!.find((im) => im.src === src);
    if (!build || !image) return null;
    shots.push({ slug: build.slug, src, alt: image.alt });
  }
  return shots.length ? shots : null;
}

const wallShots = () => (pickedShots ??= wallInPage() ?? pickRandomShots(SHOT_COUNT));

// Each photo opens its build. The last one goes to the film of all eight.
const SCENES: SceneItem[] = [
  {
    slug: 'seunghun-sdsc-seoul',
    photo: 0,
    position: '50% 28%',
    title: 'Christmas on the big screen',
    note: (
      <>
        In Patternflow Ensemble, press Play and drag the fourth knob up. The tree sparkles and the sleigh bells come in.{' '}
        <a href={`${ENSEMBLE_URL}#christmas`} {...away}>Try it without a panel</a>
        {' · '}
        <a href="https://www.instagram.com/p/Dg68BQmyeos/" {...away}>Watch on Instagram</a>
      </>
    ),
  },
  {
    slug: 'dmitryleeo-russia',
    photo: 0,
    position: '26% 50%',
    title: 'Figures',
    note: (
      <>
        Dmitry Lee&#39;O gives each shape a rhythm and a pitch. As the shapes change, the lights follow.{' '}
        <a href="https://www.youtube.com/@dmitryleeo/streams" {...away}>Watch on YouTube</a>
      </>
    ),
  },
  {
    slug: 'rele-connect-italy',
    photo: 0,
    position: '50% 40%',
    title: 'RELE in Naples',
    note: (
      <>
        RELE put Patternflow on the wall so anyone at the party could play it.{' '}
        <a href="https://www.instagram.com/p/Dg5oiVxCJnE/" {...away}>Watch on Instagram</a>
      </>
    ),
  },
  {
    slug: 'seunghun-san-francisco',
    photo: 0,
    position: '50% 70%',
    title: 'A signed artwork',
    note: (
      <>
        The first Patternflow sold for $500. It went on show at{' '}
        <a href="https://www.instagram.com/userexperience.place" {...away}>USER EXPERIENCE</a>{' '}
        in San Francisco.
      </>
    ),
  },
  {
    slug: 'seunghun-anbu-seoul',
    photo: 0,
    position: '50% 76%',
    title: 'Playing a painting',
    note: (
      <>
        Visitors played paintings at Anbu in Seoul, with sound from Ableton Live.{' '}
        <a href="https://github.com/engmung/patternflow-exhibition-2026" {...away}>Setup on GitHub</a>
      </>
    ),
  },
  {
    slug: 'seunghun-sdf-seoul',
    photo: 2,
    position: '38% 50%',
    title: 'Eight panels in sync',
    href: 'https://www.instagram.com/p/DgTXBUSSGrv/',
    ariaLabel: 'Watch eight Patternflows running together at Seoul Design Festival on Instagram',
    note: (
      <>
        Patternflow Ensemble ran all eight panels at Seoul Design Festival.{' '}
        <a href="https://www.instagram.com/p/DgTXBUSSGrv/" {...away}>Watch on Instagram</a>
      </>
    ),
  },
];

const SHOWN_BELOW = new Set([
  ...POSTER_BLOCKS.map((block) => block.voice.slug),
  ...SCENES.map((scene) => scene.slug),
]);

function sceneImage(item: SceneItem) {
  return builds.find((b) => b.slug === item.slug)?.images?.[item.photo] ?? null;
}

// Match the portrait beside each excerpt, including the shelf photo's zoom.
function quoteSizes(scale = 1): string {
  const times = scale === 1 ? '' : ` * ${scale}`;
  return `(max-width: 900px) calc(min(26vw - 12px, 128px)${times}), calc(min(13vw - 37px, 128px)${times})`;
}

function sceneSizes(index: number) {
  const spansBothColumns = index === 0 && SCENES.length % 2 === 1;
  const desktop = spansBothColumns ? 'calc(50vw - 140px)' : 'calc(25vw - 80px)';
  return `(max-width: 599px) calc(100vw - 72px), (max-width: 900px) 512px, (max-width: 1190px) 440px, ${desktop}`;
}

// The photo and the place come from the same pin.
function quotePin(item: BuilderQuote) {
  const build = builds.find((b) => b.slug === item.slug);
  return {
    place: build?.location.label ?? null,
    image: build?.images?.[item.photo] ?? null,
  };
}

function BuilderPost({ voice }: { voice: BuilderQuote }) {
  const [open, setOpen] = useState(false);
  const post = useRef<HTMLElement>(null);
  const { image, place } = quotePin(voice);
  const id = `quote-${voice.slug}`;

  useEffect(() => {
    if (!open) return;
    post.current?.scrollIntoView?.({
      block: 'nearest',
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [open]);

  return (
    <figure className={styles.post} ref={post} data-open={open}>
      {image && (
        <TabLink href={`/inside/${voice.slug}`} className={styles.postPhoto}>
          <span
            className={styles.postZoom}
            style={voice.zoom && {
              transform: `scale(${voice.zoom.scale})`,
              transformOrigin: voice.zoom.origin,
            }}
          >
            <Image src={image.src} alt={image.alt} fill sizes={quoteSizes(voice.zoom?.scale)} className={styles.photoImg} />
          </span>
        </TabLink>
      )}
      <blockquote className={styles.postText} id={id} aria-live="polite">
        {open ? voice.quote : voice.excerpt}
      </blockquote>
      <figcaption className={styles.postMeta}>
        <button
          type="button"
          className={styles.quoteToggle}
          aria-controls={id}
          aria-expanded={open}
          aria-label={open ? `Collapse quote by ${voice.author}` : `Read full quote by ${voice.author}`}
          onClick={() => setOpen(!open)}
        >
          <span className={styles.postName}>{voice.author}</span>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M2 8h12" />
            <path className={styles.quoteUpright} d="M8 2v12" />
          </svg>
        </button>
        {open && place && <span className={styles.postPlace}>{place}</span>}
      </figcaption>
    </figure>
  );
}

const PRESS: PressItem[] = [
  {
    name: 'CreativeApplications.Net',
    href: 'https://www.creativeapplications.net/news/patternflow-an-open-source-led-synthesizer-reinterpreting-participation-tv/',
    logo: '/press/can.png',
    size: [246, 240],
    dark: 1,
    ink: 0.31,
  },
  {
    name: 'Mixmag Asia',
    href: 'https://mixmag.asia/read/patternflow-open-source-led-synthesizer-seunghun-lee-community-made-tech/',
    logo: '/press/mixmag.svg',
    size: [160, 35],
    dark: 1,
    ink: 0.1,
    invertToInk: true,
  },
  {
    name: 'Yanko Design',
    href: 'https://www.instagram.com/p/DYUYZzxMBa6/',
    logo: '/press/yanko.png',
    size: [465, 180],
    dark: 1,
    ink: 0.11,
  },
  {
    name: 'Synthtopia',
    href: 'https://www.synthtopia.com/content/2026/08/30/patternflow-is-an-open-source-light-synthesizer-music-controller/',
    logo: '/press/synthtopia.png',
    size: [240, 240],
    dark: 0.98,
    ink: 0.31,
  },
  {
    name: 'Hackster.io',
    href: 'https://www.hackster.io/news/you-ll-want-this-led-pattern-generator-on-your-desk-007c411e74e4',
    logo: '/press/hackster.png',
    size: [240, 240],
    dark: 0.42,
    ink: 0.36,
  },
  {
    name: 'AMAZONA.de',
    href: 'https://www.amazona.de/engmung-patternflow-visualisierungs-synthesizer/',
    logo: '/press/amazona.svg',
    size: [728.5, 128.1],
    dark: 0.66,
    ink: 0.2,
  },
  {
    name: 'DigiKey',
    href: 'https://www.youtube.com/watch?v=3Y-rTNgBq6w&t=18s',
    logo: '/press/digikey.svg',
    size: [1986, 555],
    dark: 0.68,
    ink: 0.26,
  },
  {
    name: 'How-To Geek',
    href: 'https://www.howtogeek.com/beautiful-esp32-projects-to-make-this-weekend-jul-3-5/',
    logo: '/press/howtogeek.png',
    size: [207, 173],
    dark: 0.8,
    ink: 0.16,
  },
];

// One weight for eight logos of every shape. A logo's height falls as it
// widens, by the 0.4th power of its width over its height, and as its ink
// thickens, by the 0.25th power of its ink over the eight's middle (their
// geometric mean). The box a logo takes grows as the square root of how
// thin its ink is: Hackster's filled square is 31px, How-To Geek's outline
// 36px, and Mixmag's thin letters 23px high and 105px wide where AMAZONA's
// heavier ones are 18 by 102.
//
// Sized by shape alone, the eight carried from 176 to 468 square pixels of
// black at 390 on 12 December 2026 (274 to 731 at 1440): Mixmag and Yanko
// Design read as half the weight of DigiKey beside them. Given all the same
// ink, the filled squares fell to 27px and Mixmag ran 126px wide. Halfway
// in square roots, they carry 239 to 374 at 390.
const PRESS_SQUARE = 36;
const PRESS_INK = Math.exp(PRESS.reduce((sum, item) => sum + Math.log(item.ink), 0) / PRESS.length);
function pressSize([w, h]: [number, number], ink: number): { width: number; height: number } {
  const ratio = w / h;
  const height = Math.round(PRESS_SQUARE * ratio ** -0.4 * (ink / PRESS_INK) ** -0.25);
  return { width: Math.round(height * ratio), height };
}

// Then one grey. Each logo is drawn at the opacity that brings its own ink to
// PRESS_TONE on the cream, 105 of the cream's 239 in grey: a black one at
// 0.56, DigiKey's red at 0.82. Hackster's grey square is lighter than that
// at full strength, and stays at 1. The logos were drawn by how much ink
// each carried, so the thin black words of Mixmag and Yanko Design stood at
// full strength among six greys of 103 to 158, the two blackest things under
// the questions on 12 December 2026.
const PRESS_TONE = 0.56;
function pressTone(dark: number): number {
  return Math.min(1, Math.round((PRESS_TONE / dark) * 100) / 100);
}

const githubClick = (surface: 'home_open_source' | 'home_faq') => () =>
  captureEvent('github_cta_clicked', { surface, destination: 'github_repository' });

// The build times come from BUILD_GUIDE.md. The first soldering jobs are
// Enerjoy's, mbchars's and philill's pins in builds.ts.
const QUESTIONS: Question[] = [
  {
    q: 'Can I buy one?',
    a: (
      <>
        <p>
          For an assembled Patternflow, check availability on{' '}
          <a
            href={CROWD_SUPPLY_URL}
            {...away}
            onClick={() =>
              captureEvent('crowd_supply_clicked', {
                surface: 'home_faq',
                destination: 'crowd_supply',
                via: 'faq',
              })
            }
          >
            Crowd Supply
          </a>
          .
        </p>
        <p>We still recommend <Link href="/guide/build">building your own</Link>.</p>
        <p>
          <Link href="/contact">Contact us</Link> for a signed work with a certificate.
          The next one is $750.{' '}
          <TabLink href="/inside/seunghun-san-francisco">The first one</TabLink> sold for $500.
        </p>
        <p>The original Crowd Supply campaign raised about $23,000.</p>
      </>
    ),
  },
  {
    q: 'Can I build one as a beginner?',
    a: (
      <>
        <p>
          Yes. Every solder joint is big through-hole. The board is kept simple on purpose so a
          first-timer can finish it.
        </p>
        <p>
          Enerjoy&rsquo;s black unit and mbchars&rsquo;s orange one were both first-time soldering
          jobs. Two kids in Switzerland built one each on a rainy day and play Tetris and Pong on
          theirs.
        </p>
      </>
    ),
  },
  {
    q: 'How do I build one?',
    a: (
      <>
        <p>
          Parts cost $100–&#8288;200. Allow about an hour (30 minutes for soldering and 30 for
          assembly).
        </p>
        <p>
          Parts usually arrive in two weeks. The case takes about ten hours to print on a
          256&nbsp;mm bed.
        </p>
        <p>
          Follow the <Link href="/guide/build">3D build guide</Link> or read the steps on{' '}
          <a href="https://github.com/engmung/Patternflow/blob/main/BUILD_GUIDE.md" {...away} onClick={githubClick('home_faq')}>
            GitHub
          </a>
          . The <TabLink href="/build">Build tab</TabLink> has case files from other builders.
        </p>
      </>
    ),
  },
  {
    q: 'Where do I make patterns?',
    a: (
      <>
        <p>
          In <Link href="/pattern-lab">Pattern Lab</Link>. Copy its prompt into any AI and paste the
          result back in. Publish the pattern to <a href={communityHref()}>Community</a> and it
          plays on every Patternflow.
        </p>
        <p>
          You don&rsquo;t need hardware to start.{' '}
          <TabLink href="/pattern">Try the four knobs</TabLink> in your browser.
        </p>
      </>
    ),
  },
  {
    q: 'Does it work with sound or MIDI?',
    a: (
      <>
        <p>
          On the panel, the Audio edition lets you add a microphone for sound-reactive patterns or
          connect over MIDI from Ableton, Logic or Bitwig.
        </p>
        <p>
          The default firmware skips audio to leave more memory for patterns. Switch to Audio in one
          click from <Link href="/editions">Editions</Link>, and back anytime. See them running on{' '}
          <Link href="/features">Features</Link>.
        </p>
        <p>
          To play music and visuals on a laptop, open{' '}
          <a href={ENSEMBLE_URL} {...away}>Patternflow Ensemble</a> in Chrome or Edge.
          The on-screen knobs work without a panel.
        </p>
      </>
    ),
  },
  {
    q: 'What if I get stuck?',
    a: (
      <p>
        Ask on{' '}
        <a href="https://discord.gg/Vr9QtsxeTk" {...away}>
          Discord
        </a>
        , open an issue on{' '}
        <a href="https://github.com/engmung/Patternflow/issues" {...away} onClick={githubClick('home_faq')}>
          GitHub
        </a>
        , or send a DM on{' '}
        <a href="https://www.instagram.com/patternflow.work/" {...away}>
          Instagram
        </a>
        . Every step in the <Link href="/guide">Guide</Link> also has a &ldquo;Stuck here?&rdquo;
        link.
      </p>
    ),
  },
];

// The end photos sit against the page margins. The others snap to the centre.
function sceneOffset(row: HTMLDivElement, index: number) {
  const card = row.children[index] as HTMLElement;
  const centre = card.offsetLeft + (card.offsetWidth - row.clientWidth) / 2;
  return Math.max(0, Math.min(centre, row.scrollWidth - row.clientWidth));
}

function UseCases() {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const drag = useRef<{ id: number; x: number; left: number; index: number } | null>(null);
  const dragged = useRef(false);

  function goTo(target: number) {
    const row = strip.current;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const page = Math.max(0, Math.min(target, SCENES.length - 1));
    row.scrollTo({ left: sceneOffset(row, page) });
  }

  function finishDrag(event: React.PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    drag.current = null;
    if (!dragged.current) return;
    const row = event.currentTarget;
    delete row.dataset.dragging;
    const distance = start.x - event.clientX;
    const advance = event.type === 'pointerup' && Math.abs(distance) >= Math.min(48, row.clientWidth * 0.14);
    goTo(start.index + (advance ? Math.sign(distance) : 0));
  }

  return (
    <section className={styles.section} aria-label="Use cases">
      <div className={styles.sceneHead}>
        <h2 className={styles.display}>Use cases</h2>
        <div className={styles.sceneNav}>
          <button type="button" aria-label="Previous use case" aria-controls="use-cases" disabled={index === 0} onClick={() => goTo(index - 1)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M17 10H3m6-6-6 6 6 6" />
            </svg>
          </button>
          <span className={styles.sceneDots} aria-hidden="true">
            {SCENES.map((item, i) => <span key={item.slug} data-current={index === i} />)}
          </span>
          <span className="sr-only" role="status">{index + 1} of {SCENES.length}. {SCENES[index].title}</span>
          <button type="button" aria-label="Next use case" aria-controls="use-cases" disabled={index === SCENES.length - 1} onClick={() => goTo(index + 1)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 10h14m-6-6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
      <div
        id="use-cases"
        ref={strip}
        className={styles.sceneGrid}
        onDragStart={(event) => {
          if (drag.current) event.preventDefault();
        }}
        onPointerDown={(event) => {
          dragged.current = false;
          const row = event.currentTarget;
          if (event.pointerType !== 'mouse' || event.button !== 0 || row.scrollWidth <= row.clientWidth) return;
          if ((event.target as Element).closest('figcaption')) return;
          drag.current = { id: event.pointerId, x: event.clientX, left: row.scrollLeft, index };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start || start.id !== event.pointerId) return;
          const row = event.currentTarget;
          const distance = start.x - event.clientX;
          if (!dragged.current) {
            if (Math.abs(distance) < 6) return;
            row.setPointerCapture(event.pointerId);
            row.dataset.dragging = 'true';
            dragged.current = true;
          }
          row.scrollLeft = start.left + distance;
        }}
        onPointerLeave={(event) => {
          if (!dragged.current) finishDrag(event);
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onScroll={({ currentTarget: row }) => {
          if (!row.clientWidth || row.scrollWidth <= row.clientWidth) return;
          const distances = SCENES.map((_, i) => Math.abs(row.scrollLeft - sceneOffset(row, i)));
          setIndex(distances.indexOf(Math.min(...distances)));
        }}
      >
        {SCENES.map((item, i) => {
          const image = sceneImage(item);
          const photo = image && (
            <Image
              src={image.src}
              alt={image.alt}
              fill
              draggable={false}
              sizes={sceneSizes(i)}
              style={{ objectPosition: item.position }}
              className={styles.photoImg}
            />
          );
          return (
            <figure
              key={item.slug}
              className={styles.scene}
              data-active={i === index}
              onClickCapture={(event) => {
                const row = strip.current;
                if (!event.detail || !row || row.scrollWidth <= row.clientWidth) return;
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                if (!dragged.current && i === index) return;
                event.preventDefault();
                event.stopPropagation();
                if (!dragged.current) goTo(i);
              }}
            >
              {photo && (
                item.href ? (
                  <a href={item.href} {...away} aria-label={item.ariaLabel ?? item.title} className={styles.scenePhoto}>
                    {photo}
                  </a>
                ) : (
                  <TabLink href={`/inside/${item.slug}`} className={styles.scenePhoto}>
                    {photo}
                  </TabLink>
                )
              )}
              <figcaption className={styles.sceneBody}>
                <span className={styles.sceneTitle}>{item.title}</span>
                <p className={styles.sceneNote}>{item.note}</p>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

export default function HomeOverview() {
  const shots = useSyncExternalStore(noSubscription, wallShots, wallShots);

  return (
    <div className={styles.wrap}>
      {/* Nine of other people's builds, first under the hero (twelve in a
          column with room for four a row): someone from Instagram sees
          that people make these before reading a word of why. On a phone the prose stood here, and the first screen
          ended on grey text; the wall began at 1,618px. Its line is the
          first thing the page says after the hero, so it is said at the
          size of the maker's three titles and not in the kickers' mono. */}
      <section className={`${styles.section} ${styles.leadSection}`} aria-label="Community builds">
        <h2 className={`${styles.display} ${styles.displayHead}`}>
          Built by hand in {HAND_BUILT_COUNTRIES} countries
        </h2>
        {/* The first row is on a phone's first screen, so its three photos
            load with the page and do not wait for the browser to lay it out. */}
        <div className={styles.photoWall} data-shots={shots.map((shot) => shot.src).join(' ')}>
          {shots.map((shot, i) => (
            <TabLink key={shot.slug} href={`/inside/${shot.slug}`} className={styles.photoTile}>
              <Image
                src={shot.src}
                alt={shot.alt}
                fill
                sizes={wallSizes(shot.src)}
                loading={i < 3 ? 'eager' : 'lazy'}
                className={styles.photoImg}
              />
            </TabLink>
          ))}
        </div>
        <p className={styles.photoNote}>
          <TabLink href="/inside" className={styles.inlineLink}>
            Meet the builders <span aria-hidden="true">→</span>
          </TabLink>
        </p>
      </section>

      {/* The maker's words stay in full. Each builder's quote opens in place. */}
      <section className={styles.section} aria-label="About Patternflow">
        <a
          className={styles.repoLink}
          href="https://github.com/engmung/Patternflow"
          {...away}
          onClick={githubClick('home_open_source')}
        >
          All project files on GitHub
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 13 13 3M4 3h9v9" stroke="currentColor" strokeWidth="1.6" fill="none" />
          </svg>
        </a>
        <div className={styles.blocks}>
          {POSTER_BLOCKS.map((item) => (
            <div key={item.title} className={styles.block}>
              <h2 className={`${styles.display} ${styles.blockTitle}`}>{item.title}</h2>
              <p className={styles.blockBody}>{item.body}</p>
              <BuilderPost voice={item.voice} />
            </div>
          ))}
        </div>
      </section>

      <UseCases />

      <HomeLoop />

      {/* Practical Q&A — holds the links and routes out of the poster prose */}
      <section className={`${styles.section} ${styles.listSection}`} aria-label="Questions">
        <div className={styles.sectionHead}>
          <h2 className={styles.kicker}>Questions</h2>
        </div>

        <div className={styles.faqList}>
          {QUESTIONS.map((item) => (
            <details key={item.q} className={styles.faqItem}>
              <summary className={styles.faqQ}>
                <span>{item.q}</span>
                <svg
                  className={styles.faqPlus}
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M2.5 8h11" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path
                    className={styles.faqPlusUpright}
                    d="M8 2.5v11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                </svg>
              </summary>
              <div className={styles.faqA}>{item.a}</div>
            </details>
          ))}
        </div>
      </section>

      {/* In the Press — one row of logos at one weight */}
      <section className={styles.section} aria-label="In the Press">
        <div className={styles.sectionHead}>
          <h2 className={styles.kicker}>In the Press</h2>
        </div>
        <div className={styles.pressGrid}>
          {PRESS.map((item) => {
            const { width, height } = pressSize(item.size, item.ink);
            return (
              <a
                key={item.name}
                href={item.href}
                {...away}
                className={styles.pressCell}
                aria-label={item.name}
                title={item.name}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG/PNG press logos at a size worked out from each one's shape */}
                <img
                  src={item.logo}
                  alt={item.name}
                  width={width}
                  height={height}
                  loading="lazy"
                  className={`${styles.pressLogo} ${item.invertToInk ? styles.pressLogoInk : ''}`}
                  style={{ '--tone': pressTone(item.dark), '--w': `${width}px` } as CSSProperties}
                />
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}
