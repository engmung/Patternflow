import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { SectionContent } from '@/lib/content';
import { useAppStore } from '@/store/useAppStore';
import RightPanel from './RightPanel';
import TabLink from './TabLink';

// The section tabs on /, /build, /pattern and /inside. The desktop column and
// the phone's bar are two navs with one label, and CSS shows one at a time;
// either way the open tab reads as pressed, its ✕ stays out of its name, and
// the panel under them is the page's main landmark.

vi.mock('./Hero', () => ({ default: () => <section>hero</section> }));
vi.mock('./HomeOverview', () => ({
  default: () => <TabLink href="/inside/alfredo-mexico">Mexico City</TabLink>,
}));
vi.mock('../layout/Footer', () => ({ default: () => null }));
vi.mock('./BuildPanel', () => ({ default: () => <section>build panel</section> }));
vi.mock('./PatternPanel', () => ({
  default: ({ isActive }: { isActive: boolean }) => (
    <section data-testid="pattern-panel" data-active={String(isActive)}>
      pattern panel
    </section>
  ),
}));
vi.mock('./InsidePanel', () => ({ default: () => <section>inside panel</section> }));
vi.mock('@/lib/posthogEvents', () => ({ captureEvent: () => {} }));

const content: SectionContent = { title: '', subtitle: '', content: '' };

beforeEach(() => {
  useAppStore.setState({ selectedBuildId: null, homeTab: 'hero' });
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('scrollTo', () => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAt(path: string, tab: 'hero' | 'build' | 'pattern' | 'inside') {
  window.history.replaceState(null, '', path);
  return render(
    <RightPanel initialTab={tab} buildContent={content} patternContent={content} insideContent={content} />,
  );
}

const pressed = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.textContent?.replace('✕', ''));

describe('RightPanel', () => {
  it('names both tab rows Sections and marks the open tab pressed in each', () => {
    renderAt('/build', 'build');
    const navs = screen.getAllByRole('navigation', { name: 'Sections' });
    expect(navs).toHaveLength(2);
    for (const [index, nav] of navs.entries()) {
      expect(pressed(nav)).toEqual(['Build']);
      for (const name of [index === 0 ? 'Pattern' : 'Play', 'Inside']) {
        expect(within(nav).getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
      }
    }
  });

  it('keeps the ✕ on the open desktop tab out of its name', () => {
    renderAt('/build', 'build');
    const [desktop] = screen.getAllByRole('navigation', { name: 'Sections' });
    const build = within(desktop).getByRole('button', { name: 'Build' });
    expect(build).toHaveTextContent('✕');
    expect(build).toHaveAttribute('aria-pressed', 'true');
  });

  it('draws the same ✕ on the phone bar\'s open tab, and on no other', () => {
    renderAt('/build', 'build');
    const [, phone] = screen.getAllByRole('navigation', { name: 'Sections' });
    const build = within(phone).getByRole('button', { name: 'Build' });
    expect(build).toHaveTextContent('✕');
    expect(build.querySelector('[aria-hidden="true"]')).toHaveTextContent('✕');
    for (const name of ['Play', 'Inside']) {
      expect(within(phone).getByRole('button', { name })).not.toHaveTextContent('✕');
    }

    fireEvent.click(build);
    expect(within(phone).getByRole('button', { name: 'Build' })).not.toHaveTextContent('✕');
    expect(window.location.pathname).toBe('/');
  });

  it('moves pressed with a click, and a second click on the open tab closes it', () => {
    renderAt('/', 'hero');
    const [desktop, phone] = screen.getAllByRole('navigation', { name: 'Sections' });
    expect(pressed(desktop)).toEqual([]);

    fireEvent.click(within(desktop).getByRole('button', { name: 'Pattern' }));
    expect(pressed(desktop)).toEqual(['Pattern']);
    expect(pressed(phone)).toEqual(['Play']);
    expect(window.location.pathname).toBe('/pattern');

    fireEvent.click(within(desktop).getByRole('button', { name: 'Pattern' }));
    expect(pressed(desktop)).toEqual([]);
    expect(window.location.pathname).toBe('/');
  });

  it('labels the phone tab Play and shows the close mark only while it is open', () => {
    renderAt('/', 'hero');
    const play = screen.getByRole('button', { name: 'Play' });
    expect(play).toHaveTextContent(/^Play$/);
    expect(play.querySelector('svg')).toBeNull();
    fireEvent.click(play);
    expect(window.location.pathname).toBe('/pattern');
    expect(play).toHaveAttribute('aria-pressed', 'true');
    expect(play).toHaveTextContent('✕');
    fireEvent.click(play);
    expect(play).toHaveTextContent(/^Play$/);
    expect(window.location.pathname).toBe('/');
  });

  it('restores the desktop reading position after visiting more than one tab', () => {
    renderAt('/', 'hero');
    const main = screen.getByRole('main');
    main.scrollTop = 4251;
    fireEvent.click(screen.getByRole('link', { name: 'Mexico City' }));
    expect(main.scrollTop).toBe(0);
    main.scrollTop = 100;
    const [desktop] = screen.getAllByRole('navigation', { name: 'Sections' });
    const pattern = within(desktop).getByRole('button', { name: 'Pattern' });
    fireEvent.click(pattern);
    expect(main.scrollTop).toBe(0);
    fireEvent.click(pattern);
    expect(main.scrollTop).toBe(4251);
  });

  it('puts the panels in one main, outside the tabs', () => {
    renderAt('/inside', 'inside');
    const main = screen.getByRole('main');
    expect(main).toHaveTextContent('inside panel');
    for (const nav of screen.getAllByRole('navigation', { name: 'Sections' })) {
      expect(main.contains(nav)).toBe(false);
    }
  });

  it('tells the Pattern panel when its tab is open, so the editor waits for it', () => {
    renderAt('/', 'hero');
    const panel = screen.getByTestId('pattern-panel');
    expect(panel).toHaveAttribute('data-active', 'false');

    const [desktop] = screen.getAllByRole('navigation', { name: 'Sections' });
    fireEvent.click(within(desktop).getByRole('button', { name: 'Pattern' }));
    expect(panel).toHaveAttribute('data-active', 'true');

    fireEvent.click(within(desktop).getByRole('button', { name: 'Build' }));
    expect(panel).toHaveAttribute('data-active', 'false');
  });
});

describe('RightPanel on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query,
      matches: query === '(max-width: 900px)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });

  it('opens the photo in place and restores its position when closing Inside', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    renderAt('/', 'hero');
    scrollTo.mockClear();
    vi.stubGlobal('scrollY', 4558);
    fireEvent.click(screen.getByRole('link', { name: 'Mexico City' }));
    expect(window.location.pathname).toBe('/inside/alfredo-mexico');
    expect(scrollTo).not.toHaveBeenCalled();
    vi.stubGlobal('scrollY', 632);
    const [, phone] = screen.getAllByRole('navigation', { name: 'Sections' });
    fireEvent.click(within(phone).getByRole('button', { name: 'Inside' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 4558, behavior: 'auto' });
    expect(window.location.pathname).toBe('/');
  });

  it('follows Back and Forward without pushing another history entry', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    renderAt('/', 'hero');
    vi.stubGlobal('scrollY', 2480);
    const play = screen.getByRole('button', { name: 'Play' });
    fireEvent.click(play);
    const push = vi.spyOn(window.history, 'pushState');
    const go = (path: string) => act(() => {
      window.history.replaceState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    go('/');
    expect(play).toHaveAttribute('aria-pressed', 'false');
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 2480, behavior: 'auto' });
    go('/pattern');
    expect(play).toHaveAttribute('aria-pressed', 'true');
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });
    expect(push).not.toHaveBeenCalled();
  });

  it('opens the top of home if a visitor entered at a shared pin', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    renderAt('/inside/alfredo-mexico', 'inside');
    expect(scrollTo).not.toHaveBeenCalled();
    const [, phone] = screen.getAllByRole('navigation', { name: 'Sections' });
    fireEvent.click(within(phone).getByRole('button', { name: 'Inside' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('does not reset mobile scroll to top when opening Inside straight onto a picked build', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    renderAt('/', 'hero');
    scrollTo.mockClear();

    // Tapping a home build photo sets selectedBuildId before RightPanel's popstate opens Inside.
    act(() => {
      useAppStore.getState().setSelectedBuildId('mexico-alfredo');
      window.history.pushState(null, '', '/inside/alfredo-mexico');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(scrollTo).not.toHaveBeenCalled();

    // Opening another tab with no picked build still resets scroll to top.
    const [, phone] = screen.getAllByRole('navigation', { name: 'Sections' });
    fireEvent.click(within(phone).getByRole('button', { name: 'Build' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });
});
