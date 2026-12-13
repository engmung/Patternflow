'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { communityHref } from '@/lib/community/apiBase';
import TabLink from './TabLink';
import home from './HomeOverview.module.css';
import styles from './HomeLoop.module.css';

interface Step {
  title: string;
  body: ReactNode;
  href: string;
  kind: 'page' | 'tab' | 'away';
}

const STEPS: Step[] = [
  {
    title: 'Try it in your browser',
    body: <>Turn the four knobs to shape the light.<br />No account, no install.</>,
    href: '/pattern',
    kind: 'tab',
  },
  {
    title: 'Build one',
    body: 'See the 3D guide. Parts cost $100–\u2060200.',
    href: '/guide/build',
    kind: 'page',
  },
  {
    title: 'Make a pattern',
    body: 'Start in Pattern Lab. No coding needed.',
    href: '/pattern-lab',
    kind: 'page',
  },
  {
    title: 'Explore community patterns',
    body: 'Play a pattern someone else made.',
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
      <span className={styles.title}>{item.title}</span>
      <span className={styles.body}>{item.body}</span>
      <Arrow />
    </>
  );
  if (item.kind === 'tab') {
    return (
      <TabLink href={item.href} className={`${styles.row} ${styles.tryIt}`}>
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
    <section className={`${home.section} ${home.listSection}`} aria-label="Next steps">
      <div className={home.sectionHead}>
        <h2 className={home.kicker}>Next steps</h2>
      </div>
      <ul className={styles.list}>
        {STEPS.map((item) => (
          <li key={item.title} className={styles.item}>
            <Row item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
