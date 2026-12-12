import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Hero from './Hero';

// The hero's video is a YouTube embed that starts by itself and takes no
// clicks. A button over it stops it and plays it again, and the rest of the
// frame is a link to the film on YouTube. Someone whose system asks for reduced
// motion gets the poster under it and no embed at all, and the server, which
// cannot know, sends the poster alone. The film ends when the player says so.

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

const REDUCE = '(prefers-reduced-motion: reduce)';

// One reduced-motion setting for the page, which a test can flip the way the
// system settings would, firing change on every query that listens.
let reduce = false;
const listeners = new Set<() => void>();
function setReduce(next: boolean) {
  reduce = next;
  act(() => listeners.forEach((fn) => fn()));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  reduce = false;
  listeners.clear();
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    get matches() {
      return query === REDUCE ? reduce : false;
    },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const poster = (root: ParentNode) => root.querySelector('img[alt="Patternflow physical device"]');
const video = (root: ParentNode) => root.querySelector('iframe');
const stopButton = () => screen.getByRole('button', { name: 'Stop the video' });
const playButton = () => screen.getByRole('button', { name: 'Play the video' });
const FILM = 'https://www.youtube.com/watch?v=1tkV8-AgdpA';

// A message from the player, as YouTube's embed sends it: a JSON string from
// the iframe's window. By default it says the film has ended.
function playerSays(
  frame: HTMLIFrameElement | null,
  data: object = { event: 'onStateChange', info: 0, id: 1, channel: 'widget' },
  source: Window | null = frame?.contentWindow ?? null,
) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data), source }));
  });
}

// The player saying the film is playing.
const playerPlays = (frame: HTMLIFrameElement | null) =>
  playerSays(frame, { event: 'onStateChange', info: 1, id: 1, channel: 'widget' });

describe('Hero', () => {
  it('plays the video over the poster, hidden while the player loads', () => {
    const { container } = render(<Hero />);
    expect(poster(container)).not.toBeNull();
    expect(video(container)?.getAttribute('src')).toContain('youtube.com/embed/1tkV8-AgdpA?');
    expect(video(container)?.getAttribute('src')).toContain('enablejsapi=1');
    expect(video(container)?.style.opacity).toBe('0');

    act(() => vi.advanceTimersByTime(3000));
    expect(video(container)?.style.opacity).toBe('0');
    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');

    // No clock decides the end: past the old film's 89 seconds it still plays.
    act(() => vi.advanceTimersByTime(600000));
    expect(video(container)?.style.opacity).toBe('1');
    expect(stopButton()).not.toBeNull();

    playerSays(video(container));
    expect(video(container)?.style.opacity).toBe('0');
    expect(playButton()).not.toBeNull();
  });

  it('ends on the player\'s regular report too', () => {
    const { container } = render(<Hero />);
    act(() => vi.advanceTimersByTime(3000));
    playerSays(video(container), { event: 'infoDelivery', info: { playerState: 1 }, id: 1, channel: 'widget' });
    expect(video(container)?.style.opacity).toBe('1');

    playerSays(video(container), { event: 'infoDelivery', info: { playerState: 0 }, id: 1, channel: 'widget' });
    expect(video(container)?.style.opacity).toBe('0');
    expect(playButton()).not.toBeNull();
  });

  // Where youtube.com does not load, the frame holds the browser's error
  // page, and where autoplay is refused, a still frame. The player says
  // nothing about playing in either, and the poster stays.
  it('keeps the poster while the player has not said it is playing', () => {
    const { container } = render(<Hero />);
    act(() => vi.advanceTimersByTime(60000));
    expect(video(container)?.style.opacity).toBe('0');
    expect(poster(container)).not.toBeNull();

    playerSays(video(container), { event: 'onReady', id: 1, channel: 'widget' });
    playerSays(video(container), { event: 'infoDelivery', info: { playerState: -1 }, id: 1, channel: 'widget' });
    expect(video(container)?.style.opacity).toBe('0');

    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');
  });

  it('waits out the first three seconds even when the player plays at once', () => {
    const { container } = render(<Hero />);
    playerPlays(video(container));
    act(() => vi.advanceTimersByTime(2900));
    expect(video(container)?.style.opacity).toBe('0');
    act(() => vi.advanceTimersByTime(100));
    expect(video(container)?.style.opacity).toBe('1');
  });

  it('keeps the frame out of the Tab order and away from screen readers', () => {
    const { container } = render(<Hero />);
    expect(video(container)?.getAttribute('tabindex')).toBe('-1');
    expect(video(container)?.getAttribute('aria-hidden')).toBe('true');
  });

  it('takes the end only from its own player', () => {
    const { container } = render(<Hero />);
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    playerSays(video(container), undefined, window);
    playerSays(video(container), undefined, null);
    expect(video(container)?.style.opacity).toBe('1');
    expect(stopButton()).not.toBeNull();
  });

  it('tells the player it is listening until the player answers', () => {
    const { container } = render(<Hero />);
    const frame = video(container)!;
    const post = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
    fireEvent.load(frame);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
      'https://www.youtube.com',
    );
    act(() => vi.advanceTimersByTime(500));
    expect(post).toHaveBeenCalledTimes(3);

    playerSays(frame, { event: 'onReady', id: 1, channel: 'widget' });
    act(() => vi.advanceTimersByTime(5000));
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('gives up telling a player that never answers after ten seconds', () => {
    const { container } = render(<Hero />);
    const frame = video(container)!;
    const post = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
    fireEvent.load(frame);
    act(() => vi.advanceTimersByTime(60000));
    expect(post).toHaveBeenCalledTimes(40);
  });

  it('links the whole frame to the film on YouTube, in a new tab', () => {
    const html = renderToString(<Hero />);
    const fromServer = new DOMParser().parseFromString(html, 'text/html').querySelector('a.hero-video-link');
    expect(fromServer?.getAttribute('href')).toBe(FILM);
    expect(fromServer?.getAttribute('target')).toBe('_blank');
    expect(fromServer?.getAttribute('rel')).toBe('noopener');

    const { container } = render(<Hero />);
    const link = screen.getByRole('link', { name: 'Watch the film on YouTube' });
    expect(link.getAttribute('href')).toBe(FILM);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.parentElement).toBe(video(container)?.parentElement);
  });

  it('keeps the link when reduced motion is on', () => {
    reduce = true;
    render(<Hero />);
    expect(screen.getByRole('link', { name: 'Watch the film on YouTube' }).getAttribute('href')).toBe(FILM);
  });

  it('shows the poster alone when reduced motion is on', () => {
    reduce = true;
    const { container } = render(<Hero />);
    expect(poster(container)).not.toBeNull();
    expect(video(container)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();

    act(() => vi.advanceTimersByTime(10000));
    expect(video(container)).toBeNull();
  });

  it('drops the video when reduced motion turns on, and starts it hidden again when it turns off', () => {
    const { container } = render(<Hero />);
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');

    setReduce(true);
    expect(video(container)).toBeNull();
    expect(poster(container)).not.toBeNull();

    setReduce(false);
    expect(video(container)?.style.opacity).toBe('0');
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');
  });

  it('sends the poster without the embed from the server', () => {
    const html = renderToString(<Hero />);
    expect(html).toContain('Patternflow physical device');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('<button');
  });

  // The original is 4032 wide and 2.1 MB, and it was the first screen's
  // largest paint: 8.7 s on a phone at 9 Mbps. The poster asks the optimizer
  // for the column's width instead, and starts loading with the page.
  it('sends a poster sized to the column, never the original, loading at once', () => {
    const html = renderToString(<Hero />);
    const img = new DOMParser().parseFromString(html, 'text/html').querySelector('img');
    expect(img?.getAttribute('alt')).toBe('Patternflow physical device');
    expect(img?.getAttribute('src')).toMatch(/^\/_next\/image\?url=%2Fproduct_v2\.jpg&/);
    expect(img?.getAttribute('srcset')).toContain('/_next/image?url=%2Fproduct_v2.jpg&w=1080&q=75 1080w');
    // Under 600px the frame runs the screen's width, past the gutters. The
    // photo is drawn 1.5 times the frame's width, so it asks for that: a
    // 390px phone at 2x takes the 1200w file, where it took 828w for a
    // photo drawn at 1,170 device pixels. Each width is in calc(): next/image
    // reads a bare 100vw as the smallest the photo is drawn at.
    expect(img?.getAttribute('sizes')).toBe(
      '(max-width: 599px) calc(100vw * 1.5), (max-width: 900px) calc((100vw - 48px) * 1.5), 870px',
    );
    expect(img?.getAttribute('srcset')).toContain('/_next/image?url=%2Fproduct_v2.jpg&w=1200&q=75 1200w');
    expect(img?.getAttribute('style')).toContain('transform:scale(1.5)');
    expect(img?.getAttribute('style')).toContain('transform-origin:58% 69%');
    expect(img?.getAttribute('loading')).toBe('eager');
    expect(img?.getAttribute('fetchpriority')).toBe('high');
    expect(html).not.toMatch(/(src|srcSet|imageSrcSet)="\/product_v2\.jpg"/);
  });

  it('stops the video from its button and plays it again from the top', () => {
    const { container } = render(<Hero />);
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');

    fireEvent.click(stopButton());
    expect(video(container)).toBeNull();
    expect(poster(container)).not.toBeNull();
    act(() => vi.advanceTimersByTime(100000));
    expect(video(container)).toBeNull();

    // The same button, so focus stays where the hand left it.
    const button = playButton();
    fireEvent.click(button);
    expect(stopButton()).toBe(button);
    expect(video(container)?.style.opacity).toBe('0');
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');
  });

  it('offers Play once the video has ended, and Play starts a fresh one', () => {
    const { container } = render(<Hero />);
    act(() => vi.advanceTimersByTime(3000));
    playerSays(video(container));
    const ended = video(container);
    expect(ended?.style.opacity).toBe('0');

    fireEvent.click(playButton());
    expect(video(container)).not.toBe(ended);
    expect(video(container)?.style.opacity).toBe('0');
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');
    expect(stopButton()).not.toBeNull();
  });

  it('takes the button away with the video when reduced motion turns on', () => {
    const { container } = render(<Hero />);
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    fireEvent.click(stopButton());
    setReduce(true);
    expect(screen.queryByRole('button')).toBeNull();

    // A fresh video, hidden for its first three seconds as the first was,
    // and its button with it.
    setReduce(false);
    expect(screen.queryByRole('button')).toBeNull();
    act(() => vi.advanceTimersByTime(3000));
    playerPlays(video(container));
    expect(stopButton()).not.toBeNull();
  });

  // 12 December 2026: where youtube.com did not load or autoplay was
  // refused, the poster stayed, and a Stop square sat on it for the whole
  // visit with nothing playing.
  it('puts no Stop button on a poster the video never covers', () => {
    const { container } = render(<Hero />);
    expect(screen.queryByRole('button')).toBeNull();
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.queryByRole('button')).toBeNull();

    playerPlays(video(container));
    expect(video(container)?.style.opacity).toBe('1');
    const button = stopButton();

    // Once it has come it stays, so a press of Play keeps the focus on it
    // while the fresh video loads behind the poster.
    fireEvent.click(button);
    fireEvent.click(playButton());
    expect(video(container)?.style.opacity).toBe('0');
    expect(stopButton()).toBe(button);
  });
});
