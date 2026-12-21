import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RoadmapMap from './RoadmapMap';
import { NODES } from './roadmap-data';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ json: async () => ({ issues: [] }) })),
  );
});

function mount() {
  const { container } = render(<RoadmapMap />);
  // Let the /api/roadmap answer land before the test looks around.
  return waitFor(() => expect(fetch).toHaveBeenCalled()).then(() => container.firstElementChild as HTMLElement);
}

describe('Project map language', () => {
  it('opens in Korean and says so, under an English document', async () => {
    const map = await mount();
    expect(map).toHaveAttribute('lang', 'ko');
    expect(screen.getByRole('heading', { name: 'Project map' })).toHaveAttribute('lang', 'en');
    expect(screen.getByRole('link', { name: '← Patternflow' })).toHaveAttribute('lang', 'en');
    expect(screen.getByRole('group', { name: '언어' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Patternflow 프로젝트 지도/ })).toBeInTheDocument();
  });

  it('names each language in its own language', async () => {
    await mount();
    expect(screen.getByRole('button', { name: '한글' })).toHaveAttribute('lang', 'ko');
    expect(screen.getByRole('button', { name: 'ENG' })).toHaveAttribute('lang', 'en');
  });

  it('switches the map to English and marks the pressed button', async () => {
    const map = await mount();
    const ko = screen.getByRole('button', { name: '한글' });
    const en = screen.getByRole('button', { name: 'ENG' });
    expect(ko).toHaveAttribute('aria-pressed', 'true');
    expect(en).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(en);
    expect(map).toHaveAttribute('lang', 'en');
    expect(ko).toHaveAttribute('aria-pressed', 'false');
    expect(en).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Patternflow project map/ })).toBeInTheDocument();
  });
});

describe('Project map detail level', () => {
  it('marks the overview pressed and shows the level-2 nodes once detailed is pressed', async () => {
    await mount();
    const overview = screen.getByRole('button', { name: '개요' });
    const detailed = screen.getByRole('button', { name: '상세보기' });
    const nodeCount = () =>
      screen.getAllByRole('button').filter((el) => el.tagName.toLowerCase() === 'g').length;

    expect(overview).toHaveAttribute('aria-pressed', 'true');
    expect(detailed).toHaveAttribute('aria-pressed', 'false');
    expect(nodeCount()).toBe(NODES.filter((n) => n.level === 1).length);

    fireEvent.click(detailed);
    expect(overview).toHaveAttribute('aria-pressed', 'false');
    expect(detailed).toHaveAttribute('aria-pressed', 'true');
    expect(nodeCount()).toBe(NODES.length);
  });
});

describe('Project map layout', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // The second date is past the scale's last anchor, where every later date
  // used to land on the same spot.
  it.each(['2026-12-22', '2027-04-10'])(
    'on %s keeps what is done left of the today line, what is planned right of it, and no box on another',
    async (today) => {
      vi.setSystemTime(`${today}T12:00:00+09:00`);
      const map = await mount();
      const wrong: string[] = [];
      for (const lang of ['한글', 'ENG']) {
        fireEvent.click(screen.getByRole('button', { name: lang }));
        for (const level of [/^(개요|Overview)$/, /^(상세보기|Detailed)$/]) {
          fireEvent.click(screen.getByRole('button', { name: level }));
          const now = Number(map.querySelector('.nowLine')!.getAttribute('x1'));
          const lanes = new Map<number, { name: string; left: number; right: number }[]>();
          for (const node of map.querySelectorAll('g[role="button"]')) {
            const name = node.getAttribute('aria-label')!;
            const [left, y, w] = ['x', 'y', 'width'].map((a) => Number(node.querySelector('rect')!.getAttribute(a)));
            const planned = /, (계획|planned)$/.test(name);
            if (planned ? left <= now : left + w >= now) wrong.push(`${name} is on the wrong side of today`);
            lanes.set(y, [...(lanes.get(y) ?? []), { name, left, right: left + w }]);
          }
          for (const lane of lanes.values()) {
            lane.sort((a, b) => a.left - b.left);
            lane.slice(1).forEach((n, i) => {
              if (n.left < lane[i].right) wrong.push(`${lane[i].name} runs into ${n.name}`);
            });
          }
        }
      }
      expect(wrong).toEqual([]);
    },
  );

  it('carries the months on into the next year, and names that year once', async () => {
    vi.setSystemTime('2027-03-25T12:00:00+09:00');
    const map = await mount();
    const months = [...map.querySelectorAll('.tickText')].map((el) => el.textContent);
    expect(months.slice(0, 2)).toEqual(['1월', '2월']);
    expect(months.slice(-4)).toEqual(['12월', '2027년 1월', '2월', '3월']);
  });
});

describe('Project map nodes in Korean', () => {
  it('reads each node state in Korean and closes the popup with 닫기', async () => {
    await mount();
    const done = NODES.find((n) => n.level === 1 && n.status === 'done' && n.titleKo);
    const planned = NODES.find((n) => n.level === 1 && n.status === 'planned' && n.titleKo);
    expect(done && planned).toBeTruthy();
    expect(screen.getByRole('button', { name: `${done!.titleKo}, 완료` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `${planned!.titleKo}, 계획` })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `${done!.titleKo}, 완료` }));
    expect(screen.getByRole('heading', { name: done!.titleKo })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('heading', { name: done!.titleKo })).not.toBeInTheDocument();
  });
});
