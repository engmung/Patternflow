'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import HeroJournalLink from "@/components/journal/HeroJournalLink";
import { captureEvent } from "@/lib/posthogEvents";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { useAppStore } from "@/store/useAppStore";

// The film. The hero plays it muted with no controls, and a click on the frame
// opens it on YouTube in a new tab, with sound.
const FILM_ID = '1tkV8-AgdpA';
const FILM_URL = `https://www.youtube.com/watch?v=${FILM_ID}`;

// The player's state in a message from the YouTube player, or null if the
// message does not carry one. The player sends JSON strings, and says each
// state twice: as a state change, and as playerState in its regular report.
// 0 is ended, 1 is playing.
function playerState(raw: unknown): number | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof data !== 'object' || data === null) return null;
  const { event, info } = data as { event?: unknown; info?: unknown };
  if (event === 'onStateChange' && typeof info === 'number') return info;
  if (event === 'infoDelivery' && typeof info === 'object' && info !== null) {
    const state = (info as { playerState?: unknown }).playerState;
    if (typeof state === 'number') return state;
  }
  return null;
}

// One play of the video, from the start. The film's length is not written
// down here: the player says when it ends. It reports only to a page that has
// said it is listening, so the embed is told that every 250 ms from load until
// its first answer, as YouTube's own iframe API does.
//
// The frame shows once the player has said it is playing, and not before its
// first 3 seconds, while YouTube's title and controls are still over the film.
// A player that never says so leaves the poster in place. The frame used to
// show at 3 seconds whatever the player had said, so where youtube.com does
// not load (a blocked network) the poster went under the browser's error page
// at 3 seconds, and where autoplay is refused, under a still frame whose play
// button takes no tap.
function HeroEmbed({ onEnded, onShown }: { onEnded: () => void; onShown: () => void }) {
  const [waited, setWaited] = useState(false);
  const [playing, setPlaying] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const heardRef = useRef(false);
  const captionsOffRef = useRef(false);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const showTimer = setTimeout(() => {
      setWaited(true);
    }, 3000);

    const onMessage = (e: MessageEvent) => {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow) return;
      heardRef.current = true;
      const state = playerState(e.data);
      if (state === 1) setPlaying(true);
      // The film's caption track turns itself on, and cc_load_policy=0 does
      // not stop it. The player loads captions when it starts playing, so
      // they are unloaded then, once per play.
      if (state === 1 && !captionsOffRef.current) {
        captionsOffRef.current = true;
        frameRef.current.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'unloadModule', args: ['captions'] }),
          'https://www.youtube.com',
        );
      }
      if (state === 0) {
        setPlaying(false);
        onEnded();
      }
    };
    window.addEventListener('message', onMessage);

    return () => {
      clearTimeout(showTimer);
      window.removeEventListener('message', onMessage);
      if (pingRef.current) clearInterval(pingRef.current);
    };
  }, [onEnded]);

  const listen = () => {
    if (pingRef.current) clearInterval(pingRef.current);
    let pings = 0;
    const ping = () => {
      if (heardRef.current || pings++ >= 40) {
        if (pingRef.current) clearInterval(pingRef.current);
        return;
      }
      frameRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        'https://www.youtube.com',
      );
    };
    ping();
    pingRef.current = setInterval(ping, 250);
  };

  const isVideoVisible = waited && playing;

  useEffect(() => {
    if (isVideoVisible) onShown();
  }, [isVideoVisible, onShown]);

  // The frame takes no clicks, and no keys either: the link over it and the
  // Stop button are the ways in, so Tab passes it by. It was the one stop in
  // the hero with no focus ring, on a frame that was not yet showing.
  return (
    <iframe
      ref={frameRef}
      onLoad={listen}
      src={`https://www.youtube.com/embed/${FILM_ID}?autoplay=1&mute=1&controls=0&modestbranding=1&disablekb=1&playsinline=1&rel=0&cc_load_policy=0&enablejsapi=1`}
      title="Patternflow Demo Video"
      tabIndex={-1}
      aria-hidden="true"
      frameBorder="0"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        display: 'block',
        pointerEvents: 'none',
        opacity: isVideoVisible ? 1 : 0,
        transition: 'opacity 0.6s ease-in-out',
      }}
    />
  );
}

// Mounted only while motion is welcome. Turning reduced motion off again
// mounts a fresh one, which hides for its first three seconds like the first.
// The embed takes no clicks, so the button over it is the one way to stop the
// video before it ends (WCAG 2.2.2). A click anywhere else on the frame goes
// to the link over the embed. Stop takes the embed away
// and the poster under it stays. Play mounts a fresh embed, which starts from
// the top, and so does Play after the video has ended.
//
// The button comes when the video first shows. Before that the poster is a
// still photo with nothing on it moving, and where the video never shows
// (youtube.com blocked, autoplay refused) a Stop square sat on that photo for
// the whole visit, 44px of a 342 by 192px frame on a 390px phone. Once it has
// come, or been pressed, it stays through Stop and Play, so focus stays where
// the hand left it.
function HeroVideo() {
  const [state, setState] = useState<'playing' | 'ended' | 'stopped'>('playing');
  const [take, setTake] = useState(0);
  const [shown, setShown] = useState(false);
  const onEnded = useCallback(() => setState('ended'), []);
  const onShown = useCallback(() => setShown(true), []);
  const playing = state === 'playing';

  return (
    <>
      {state !== 'stopped' && <HeroEmbed key={take} onEnded={onEnded} onShown={onShown} />}
      {(shown || !playing) && (
        <button
          type="button"
          className="hero-video-toggle"
          aria-label={playing ? 'Stop the video' : 'Play the video'}
          onClick={() => {
            setShown(true);
            if (playing) {
              setState('stopped');
            } else {
              setTake((n) => n + 1);
              setState('playing');
            }
          }}
        >
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
            {playing ? (
              <rect x="1" y="1" width="10" height="10" fill="currentColor" />
            ) : (
              <path d="M2 0.5 11.5 6 2 11.5Z" fill="currentColor" />
            )}
          </svg>
        </button>
      )}
    </>
  );
}

export default function Hero() {
  // The embed starts by itself, so someone who has asked their system for less
  // motion gets the poster and no embed at all. The server cannot know, so it
  // sends the poster alone and the client adds the video after hydration.
  // Also unmount the embed while another home tab (Build, Pattern, Inside) is
  // open so the hidden iframe stops decoding video behind the 3D viewer.
  const reducedMotion = useReducedMotion();
  const onHero = useAppStore((state) => state.homeTab === 'hero');

  return (
    <section className="hero">
      <HeroJournalLink />
      <div className="hero-copy">
        <h1>
          <svg
            className="hero-mark"
            viewBox="45 90 236 220"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="45" y="90" width="110" height="220" fill="currentColor" />
            <circle cx="209" cy="114" r="18" fill="currentColor" />
            <circle cx="263" cy="114" r="18" fill="currentColor" />
            <circle cx="209" cy="168" r="18" fill="currentColor" />
            <circle cx="263" cy="168" r="18" fill="currentColor" />
          </svg>
          <em className="wordmark">Patternflow</em>
        </h1>
        <div className="kicker">
          An open-source LED synthesizer.
          <br />
          Play light with your fingertips.
        </div>
        <div className="hero-film">
          {/* Static fallback and loading placeholder. The file is the 4032-wide
              camera original, 2.1 MB, drawn in a frame of 390px on a phone and
              578px at most on a desktop, so it goes through the image optimizer
              at the column's width. The column is the viewport less the deck's 24px
              gutters up to 900px, and the copy's 580px cap above. Under
              600px the frame runs past the gutters to the screen's edges, as
              the wall under it does, so it is drawn at the viewport's width
              there. It is the largest thing on the first screen, so it
              loads at once.
              It is drawn 1.5 times over, from a point 58% across and 69% down.
              The device is 31 to 74.5% across the file and 29 to 83.5% down,
              so it fills 65% of the frame's width and 82% of its height, with
              9% of grey over its knobs and 9% under its case: 254 by 179px on
              a 390px phone. At 1.25 times from 52% and 57% it filled 54% by
              68% and sat low, 22% of grey over the knobs and 10% under. It is
              the first screen's photo wherever the video does not play, and
              for its first 3 seconds where it does. The optimizer is asked
              for 1.5 times the frame's width, the width it is drawn at. */}
          <Image
            src="/product_v2.jpg"
            alt="Patternflow physical device"
            fill
            sizes="(max-width: 599px) calc(100vw * 1.5), (max-width: 900px) calc((100vw - 48px) * 1.5), 870px"
            loading="eager"
            fetchPriority="high"
            style={{ objectFit: 'cover', transform: 'scale(1.5)', transformOrigin: '58% 69%' }}
          />
          {/* The whole frame opens the film on YouTube, poster or video, and
              with reduced motion too. It lies over the embed and under the
              Stop button, which keeps its own click. */}
          <a
            className="hero-video-link"
            href={FILM_URL}
            target="_blank"
            rel="noopener"
            aria-label="Watch the film on YouTube"
            onClick={() => captureEvent('youtube_film_clicked', {
              surface: 'hero',
              destination: 'youtube',
            })}
          />
          {!reducedMotion && onHero && <HeroVideo />}
        </div>
      </div>
    </section>
  );
}
