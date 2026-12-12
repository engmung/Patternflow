'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { communityHref } from '@/lib/community/apiBase';
import TabLink from './TabLink';
import home from './HomeOverview.module.css';
import styles from './HomeLoop.module.css';

// The four things someone can do next, in the order the manifesto's pipeline
// runs (docs/manifesto.md §10): build one, try it, make a pattern, share it,
// and the pattern plays on every Patternflow in the world. It stands under the
// three blocks of prose, whose last word is the ecosystem these steps make.
// Each row is one link, so the whole row is a finger's target on a phone.

interface Step {
  step: string;
  title: string;
  body: string;
  href: string;
  kind: 'page' | 'tab' | 'away';
}

const STEPS: Step[] = [
  {
    step: 'Build',
    title: 'Build one',
    body: 'The guide shows every step on a 3D Patternflow you can turn. Parts cost about $100–\u2060200.',
    href: '/guide/build',
    kind: 'page',
  },
  {
    step: 'Play',
    title: 'Try it in your browser',
    body: 'Turn the four knobs on a virtual Patternflow, with no account and no install.',
    href: '/pattern',
    kind: 'tab',
  },
  {
    step: 'Make',
    title: 'Make a pattern',
    body: 'Pattern Lab helps you make one with AI, so you do not need to write code.',
    href: '/pattern-lab',
    kind: 'page',
  },
  {
    step: 'Share',
    title: 'Share it on Community',
    body: 'A pattern is a small file, and it runs on any Patternflow in the world.',
    href: '',
    kind: 'away',
  },
];

function Arrow() {
  return (
    <svg className={styles.arrow} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function Row({ item }: { item: Step }) {
  const inner: ReactNode = (
    <>
      <span className={styles.step}>{item.step}</span>
      <span className={styles.title}>{item.title}</span>
      <span className={styles.body}>{item.body}</span>
      <Arrow />
    </>
  );
  if (item.kind === 'tab') {
    return (
      <TabLink href={item.href} className={styles.row}>
        {inner}
      </TabLink>
    );
  }
  if (item.kind === 'page') {
    return (
      <Link href={item.href} className={styles.row}>
        {inner}
      </Link>
    );
  }
  return (
    <a href={communityHref()} className={styles.row}>
      {inner}
    </a>
  );
}

export default function HomeLoop() {
  return (
    <section className={`${home.section} ${home.listSection}`} aria-label="Start where you are">
      <div className={home.sectionHead}>
        <h2 className={home.kicker}>Start where you are</h2>
      </div>
      <ul className={styles.list}>
        {STEPS.map((item) => (
          <li key={item.step} className={styles.item}>
            <Row item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
