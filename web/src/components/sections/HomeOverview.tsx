'use client';

import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { communityHref } from '@/lib/community/apiBase';
import { CROWD_SUPPLY_URL } from '@/lib/crowdSupply';
import { captureEvent } from '@/lib/posthogEvents';
import { builds, countCountries } from './InsideGlobe/builds';
import HomeLoop from './HomeLoop';
import TabLink from './TabLink';
import styles from './HomeOverview.module.css';

interface PosterBlock {
  title: string;
  body: string;
}

interface BuildShot {
  slug: string;
  src: string;
  alt: string;
}

interface BuilderQuote {
  slug: string;
  // Which of the pin's photos stands over the words: one with the panel lit
  // where the pin has one.
  photo: number;
  quote: string;
  author: string;
}

interface PressItem {
  name: string;
  href: string;
  logo: string;
  // The file's own width and height, for its shape.
  size: [number, number];
  // Its ink at full strength, drawn at its size on the cream: the sum over
  // its pixels of how much darker than the cream each one is, in CSS px².
  ink: number;
  invertToInk?: boolean;
}

interface Question {
  q: string;
  a: ReactNode;
}

const SHOT_COUNT = 12;

const POSTER_BLOCKS: PosterBlock[] = [
  {
    title: 'Open-source hardware',
    body:
      'The schematics and build guide are public online, so anyone in the world can build and play one. People keep sharing their own enclosures and variations of light.',
  },
  {
    title: 'Media art, made easy to make',
    body:
      'Even if you have never soldered before, you can finish the hardware. You do not need to write code either. Use AI to create your own pattern and share it with everyone.',
  },
  {
    title: 'Easy and fun',
    body:
      'Skill grows out of curiosity. Starting should be easy and fun. Each attempt adds up, and together they become a living ecosystem.',
  },
];

// Only builds made by other people — never exhibitions, sales, or Seunghun's own units.
const COMMUNITY_BUILDS = builds.filter(
  (b) => b.category === 'builds' && b.maker !== 'Seunghun LEE' && b.images && b.images.length > 0,
);
// The line over the wall counts every pin built by hand, the set the globe
// beside it on a desktop counts ("24 Patternflows built by hand in 14
// countries", GlobeViewer). Counted from the wall's own photos it said 11
// countries, under a globe that said 14. Counted from the pins, so it moves
// when one is added: 14 on 12 December 2026.
const HAND_BUILT_COUNTRIES = countCountries(builds.filter((b) => b.category === 'builds'));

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
  'nick-usa': [0],
  'jon-usa': [1],
  'alfredo-mexico': [0, 2],
  'slowrush-uk': [0, 1, 2],
  'philipppp-germany': [0],
  'mbchars-ukraine': [0, 1],
  'zuperzuche-russia': [0, 1],
  'simonepda-lasercut-uae': [],
  'besoiobiy-russia': [0],
  'dmitryleeo-russia': [0, 1, 2],
  'angryrobot-usa': [0, 2],
  'philill-switzerland': [0, 1, 3],
  'zeddi-australia': [0],
};

function litPhotos(build: (typeof COMMUNITY_BUILDS)[number]) {
  const lit = LIT_PHOTOS[build.slug];
  return lit ? lit.map((i) => build.images![i]).filter(Boolean) : build.images!;
}

// The three builds whose words stand further down, each over its own photo,
// are left out of it, so no build is on the page twice, and so is a build
// with no lit photo: 15 of the 19 on 12 December 2026.
function pickRandomShots(count: number): BuildShot[] {
  const pool = COMMUNITY_BUILDS.filter((b) => !QUOTED.has(b.slug) && litPhotos(b).length > 0);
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

// The wall is twelve builds picked at random, once per page load. The server
// cannot pick for the browser without the two disagreeing, and it used to send
// the twelve newest, which the browser swapped for its own twelve as soon as
// it woke: a wall that changed under the reader's eye. Now the server sends
// twelve empty tiles and the browser fills them once. The pick is kept for the
// life of the page, so leaving the front and coming back shows the same wall.
let pickedShots: BuildShot[] | null = null;
const noSubscription = () => () => {};
const clientShots = () => (pickedShots ??= pickRandomShots(SHOT_COUNT));
const serverShots = () => null;

// Three builders' own words, each under a photo of the Patternflow they
// built. They stood as quotations with a rule down the left and the name in
// spaced capitals under them, the shape of a testimonial on any product's
// page, and none of the builds was in it. Now the build is the picture and
// the words are its caption, the way a post reads on Instagram, where most
// people arrive from. The longest words come first: on a phone the three
// stand in one row, as tall as its tallest, and with saladman's four lines
// first there were 189px between them and the next rule at 390px, where
// every other section has 48.
const BUILDER_QUOTES: BuilderQuote[] = [
  {
    slug: 'simonepda-uae',
    photo: 3,
    quote:
      'This one stands out because it is both huge and interactive. Generative Art using AI to code is another cool recent development and this design is made explicitly to include patterns designed and coded using even simple chatbots. Last but not least important is fully Open Sourced and very well documented, that is the true meaning of open sourcing a project.',
    author: 'SimonePDA',
  },
  {
    slug: 'jof-patternflood-usa',
    photo: 0,
    quote:
      "in a world with so much bullshit, rent-seeking, and general misery having something so simple and pure like this to share with other people feels like an important way to connect in an honest way. it's like a nice crossover of hacker culture and arts",
    author: 'jof',
  },
  {
    slug: 'saladman-uk',
    photo: 0,
    quote:
      'Patternflow is such a crazy, cool and unique thing I had to build one for me and my kids to jam with. This is the start of a beautiful journey',
    author: 'saladman',
  },
];

const QUOTED = new Set(BUILDER_QUOTES.map((q) => q.slug));

// Where each speaker's build is and the photo over their words, from its pin.
function quotePin(item: BuilderQuote) {
  const build = builds.find((b) => b.slug === item.slug);
  return {
    place: build?.location.label ?? null,
    image: build?.images?.[item.photo] ?? null,
  };
}

const PRESS: PressItem[] = [
  {
    name: 'CreativeApplications.Net',
    href: 'https://www.creativeapplications.net/news/patternflow-an-open-source-led-synthesizer-reinterpreting-participation-tv/',
    logo: '/press/can.png',
    size: [246, 240],
    ink: 804,
  },
  {
    name: 'Mixmag Asia',
    href: 'https://mixmag.asia/read/patternflow-open-source-led-synthesizer-seunghun-lee-community-made-tech/',
    logo: '/press/mixmag.svg',
    size: [160, 35],
    ink: 355,
    invertToInk: true,
  },
  {
    name: 'Yanko Design',
    href: 'https://www.instagram.com/p/DYUYZzxMBa6/',
    logo: '/press/yanko.png',
    size: [465, 180],
    ink: 337,
  },
  {
    name: 'Synthtopia',
    href: 'https://www.synthtopia.com/content/2026/08/30/patternflow-is-an-open-source-light-synthesizer-music-controller/',
    logo: '/press/synthtopia.png',
    size: [240, 240],
    ink: 743,
  },
  {
    name: 'Hackster.io',
    href: 'https://www.hackster.io/news/you-ll-want-this-led-pattern-generator-on-your-desk-007c411e74e4',
    logo: '/press/hackster.png',
    size: [240, 240],
    ink: 500,
  },
  {
    name: 'DigiKey',
    href: 'https://www.youtube.com/watch?v=3Y-rTNgBq6w&t=18s',
    logo: '/press/digikey.svg',
    size: [1986, 555],
    ink: 577,
  },
  {
    name: 'AMAZONA.de',
    href: 'https://www.amazona.de/engmung-patternflow-visualisierungs-synthesizer/',
    logo: '/press/amazona.svg',
    size: [728.5, 128.1],
    ink: 462,
  },
  {
    name: 'How-To Geek',
    href: 'https://www.howtogeek.com/beautiful-esp32-projects-to-make-this-weekend-jul-3-5/',
    logo: '/press/howtogeek.png',
    size: [207, 173],
    ink: 331,
  },
];

// One weight for eight logos of every shape. A logo's height falls as it
// widens, by the 0.4th power of its width over its height: a square one is
// 36px, Yanko's 2.6:1 is 25px, AMAZONA's 5.7:1 is 18px and 102px wide. At
// one height the wide ones were four times the square ones' ink; at one area
// they were slivers.
const PRESS_SQUARE = 36;
function pressSize([w, h]: [number, number]): { width: number; height: number } {
  const ratio = w / h;
  const height = Math.round(PRESS_SQUARE * ratio ** -0.4);
  return { width: Math.round(height * ratio), height };
}

// Then one tone. A logo with more ink than PRESS_INK is drawn lighter, by as
// much as it has too much, and one with less is drawn at full strength. At
// one opacity of 0.85, CreativeApplications' solid disc and Synthtopia's dark
// square carried 680 and 627 against How-To Geek's 281, 2.4 times the
// lightest, measured on 12 December 2026. Drawn this way the eight carry 331
// to 400.
const PRESS_INK = 400;
function pressTone(ink: number): number {
  return Math.min(1, Math.round((PRESS_INK / ink) * 100) / 100);
}

const githubClick = () =>
  captureEvent('github_cta_clicked', { surface: 'home_faq', destination: 'github_repository' });

const away = { target: '_blank', rel: 'noopener noreferrer' } as const;

// The questions someone from Instagram asks first, in that order: can I have
// one, can I make one if I have never built anything, how, then patterns,
// sound and where to ask. Every answer says what the site already says (the
// times and the printer bed are the build guide's, the prompt for any AI is
// Pattern Lab's own), and links only where the site already links. The four
// steps over them already say "a 3D Patternflow you can turn", "no account
// and no install" and "you do not need to write code", so the answers say
// what the steps do not: how the build goes, and how a pattern gets made.
const QUESTIONS: Question[] = [
  {
    q: 'Can I buy one?',
    a: (
      <>
        <p>
          Patternflow was crowdfunded on{' '}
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
          , where it raised about $23,000. Have a look there if you are curious.
        </p>
        <p>
          We still recommend building your own. It is quicker and cheaper that way, and more fun.
        </p>
      </>
    ),
  },
  {
    q: 'Can I build one if I am a beginner?',
    a: (
      <p>
        Yes. You buy the parts and print the case, then solder the board yourself. Every joint is
        through-hole, so a basic soldering iron is enough. The board was kept that simple on purpose,
        and it makes a good first hardware project. Several people started with it, and said it was
        fun.
      </p>
    ),
  },
  {
    q: 'How do I build one?',
    a: (
      <>
        <p>
          Everything is on{' '}
          <a href="https://github.com/engmung/Patternflow" {...away} onClick={githubClick}>
            GitHub
          </a>
          , the build guide included. The <Link href="/guide/build">Guide</Link> on this site walks
          through the same build in 3D, and its simulation shows you the device before you start.
        </p>
        <p>
          The parts cost about $100–&#8288;200 and take about two weeks to arrive. The case prints in
          about ten hours on a 256&nbsp;mm bed, and the soldering and assembly take an hour or so.
        </p>
        <p>
          Cases other people designed, each with its files, are in the{' '}
          <TabLink href="/build">Build tab</TabLink>.
        </p>
      </>
    ),
  },
  {
    q: 'Where do I make patterns?',
    a: (
      <>
        <p>
          In <Link href="/pattern-lab">Pattern Lab</Link>. It gives you a prompt for any AI, and you
          paste the code that comes back into the Lab, so you never write code yourself. Publish
          the pattern to <a href={communityHref()}>Community</a> and it plays on every Patternflow
          in the world.
        </p>
        <p>
          You can start before you have a device. The{' '}
          <TabLink href="/pattern">Pattern tab</TabLink> is a Patternflow in your browser, with the
          same four knobs.
        </p>
      </>
    ),
  },
  {
    q: 'Does it work with sound or MIDI?',
    a: (
      <p>
        Yes, with the Audio edition. The default firmware leaves sound out, so the board keeps the
        most room for patterns. Audio hears the room through a microphone soldered to the board, and
        makes the panel a MIDI port in Ableton, Logic or Bitwig. You switch to it in one click from{' '}
        <Link href="/editions">Editions</Link>, and back the same way.{' '}
        <Link href="/features">Features</Link> shows each of them running.
      </p>
    ),
  },
  {
    q: 'What if I get stuck?',
    a: (
      <p>
        Ask in whatever way suits you. Join the{' '}
        <a href="https://discord.gg/Vr9QtsxeTk" {...away}>
          Discord
        </a>{' '}
        and ask there, open an issue on{' '}
        <a href="https://github.com/engmung/Patternflow/issues" {...away} onClick={githubClick}>
          GitHub
        </a>
        , or send a DM on{' '}
        <a href="https://www.instagram.com/patternflow.work/" {...away}>
          Instagram
        </a>
        . Each step of the <Link href="/guide">Guide</Link> also has a &ldquo;Stuck here?&rdquo; link.
      </p>
    ),
  },
];

export default function HomeOverview() {
  const shots = useSyncExternalStore(noSubscription, clientShots, serverShots);

  return (
    <div className={styles.wrap}>
      {/* Twelve of other people's builds, first under the hero: someone
          from Instagram sees that people make these before reading a word
          of why. On a phone the prose stood here, and the first screen
          ended on grey text; the wall began at 1,618px. */}
      <section className={styles.section} aria-label="Community builds">
        <div className={styles.sectionHead}>
          <h2 className={styles.kicker}>Built by hand in {HAND_BUILT_COUNTRIES} countries</h2>
        </div>
        <div className={styles.photoWall}>
          {shots
            ? shots.map((shot) => (
                <TabLink key={shot.slug} href={`/inside/${shot.slug}`} className={styles.photoTile}>
                  <Image
                    src={shot.src}
                    alt={shot.alt}
                    fill
                    sizes="(max-width: 900px) min(33vw, 190px), 150px"
                    className={styles.photoImg}
                  />
                </TabLink>
              ))
            : Array.from({ length: SHOT_COUNT }, (_, i) => (
                <span key={i} className={styles.photoTile} aria-hidden="true" />
              ))}
        </div>
        <p className={styles.photoNote}>
          Select a photo for the story behind it. Every build is on the map in the{' '}
          <TabLink href="/inside" className={styles.inlineLink}>
            Inside tab
          </TabLink>
          .
        </p>
      </section>

      {/* The three blocks are the maker's own words. Plain prose, no links.
          Each title is a name like a section's, and the words under it are
          the page's reading text, in ink. They were a bold title over a grey
          paragraph three times, the shape of a product's three features. */}
      <section className={styles.section} aria-label="About Patternflow">
        <div className={styles.blocks}>
          {POSTER_BLOCKS.map((item) => (
            <div key={item.title} className={styles.block}>
              <h2 className={`${styles.kicker} ${styles.blockTitle}`}>{item.title}</h2>
              <p className={styles.blockBody}>{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <HomeLoop />

      {/* Voices from people who built one */}
      <section className={styles.section} aria-label="From builders">
        <div className={styles.sectionHead}>
          <h2 className={styles.kicker}>From people who built one</h2>
        </div>

        <div className={styles.posts}>
          {BUILDER_QUOTES.map((item) => {
            const { place, image } = quotePin(item);
            return (
              <figure key={item.slug} className={styles.post}>
                {image && (
                  <TabLink href={`/inside/${item.slug}`} className={styles.postPhoto}>
                    <Image
                      src={image.src}
                      alt={image.alt}
                      fill
                      sizes="(max-width: 900px) 280px, 260px"
                      className={styles.photoImg}
                    />
                  </TabLink>
                )}
                <figcaption className={styles.postCaption}>
                  <p className={styles.postMeta}>
                    <span className={styles.postName}>{item.author}</span>
                    {place && <span className={styles.postPlace}>{place}</span>}
                  </p>
                  <blockquote className={styles.postText}>{item.quote}</blockquote>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </section>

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
            const { width, height } = pressSize(item.size);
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
                  style={{ '--tone': pressTone(item.ink) } as CSSProperties}
                />
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}
