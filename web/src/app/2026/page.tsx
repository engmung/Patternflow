import type { Metadata } from 'next';
import { preload } from 'react-dom';
import { SITE_OPEN_GRAPH } from '@/lib/siteMetadata';
import YearSheet from './YearSheet';

export const metadata: Metadata = {
  title: '2026 / Patternflow',
  description: "SeungHun Lee's 2026 on one sheet of graph paper, drawn by hand for a talk. In Korean, and in English at /2026/en.",
  alternates: {
    canonical: '/2026',
    languages: { ko: '/2026', en: '/2026/en', 'x-default': '/2026/en' },
  },
  openGraph: { ...SITE_OPEN_GRAPH, url: '/2026' },
};

export default function Year2026Page() {
  preload('/2026/sheet.js', { as: 'script' });
  return <YearSheet lang="ko" />;
}
