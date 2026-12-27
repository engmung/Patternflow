'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { inEnglish } from './words.en';
import styles from './YearSheet.module.css';

// The sheet is public/2026/sheet.js, which scripts/build-2026.ts writes. It
// draws on the canvas and says where it is: at the first stop, at the last
// one, and whether the pen has finished and waits for a press. It writes in
// Korean, and asks `words` first when it is given some.
type Place = { first: boolean; last: boolean; drawn: boolean };
type OpenSheet = { next(): void; back(): void; close(): void };

declare global {
  interface Window {
    openYearSheet?: (canvas: HTMLCanvasElement, onChange: (place: Place) => void, words?: typeof inEnglish) => OpenSheet;
  }
}

const LANGUAGES = {
  ko: { href: '/2026', sheet: '모눈종이 한 장에 그린 2026년', back: '이전', next: '다음' },
  en: { href: '/2026/en', sheet: '2026 on one sheet of graph paper', back: 'Back', next: 'Next' },
};
type Lang = keyof typeof LANGUAGES;

let script: Promise<void> | undefined;

function loadScript() {
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = '/2026/sheet.js';
    tag.onload = () => resolve();
    tag.onerror = () => {
      script = undefined;
      tag.remove();
      reject(new Error('/2026/sheet.js did not load'));
    };
    document.head.append(tag);
  });
  return script;
}

function Arrow() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M7 24.6C17 22.8 28 25.2 40.6 23.7M30.2 13.8C33.6 17.6 37 21 41 23.7C37.4 26.6 34 30 31.2 34.4" />
    </svg>
  );
}

export default function YearSheet({ lang }: { lang: Lang }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<OpenSheet>(undefined);
  const [place, setPlace] = useState<Place>();
  const label = LANGUAGES[lang];

  useEffect(() => {
    let left = false;
    Promise.all([lang === 'en' ? import('./words.en') : undefined, loadScript()]).then(
      ([words]) => {
        if (!left && canvas.current) sheet.current = window.openYearSheet?.(canvas.current, setPlace, words?.inEnglish);
      },
      (error) => console.error(error),
    );
    return () => {
      left = true;
      sheet.current?.close();
      sheet.current = undefined;
    };
  }, [lang]);

  return (
    <main className={styles.page} lang={lang}>
      <h1 className="sr-only">2026</h1>
      <canvas ref={canvas} className={styles.sheet} role="img" aria-label={label.sheet} />
      {(place?.first || place?.last) && (
        <>
          <Link className={styles.home} href="/" prefetch={false} lang="en">
            ← Patternflow
          </Link>
          <nav className={styles.languages} aria-label="Language" lang="en">
            {(Object.keys(LANGUAGES) as Lang[]).map((to) => (
              <Link key={to} href={LANGUAGES[to].href} hrefLang={to} prefetch={false} aria-current={to === lang ? 'page' : undefined}>
                {to}
              </Link>
            ))}
          </nav>
        </>
      )}
      {place && !place.first && (
        <button type="button" className={styles.back} aria-label={label.back} onClick={() => sheet.current?.back()}>
          <Arrow />
        </button>
      )}
      {place && !place.last && (
        <button
          type="button"
          className={styles.next}
          aria-label={label.next}
          data-first={place.first || undefined}
          data-drawn={place.drawn}
          onClick={() => sheet.current?.next()}
        >
          <Arrow />
        </button>
      )}
    </main>
  );
}
