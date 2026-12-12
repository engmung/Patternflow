'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import PhotoLightbox from './PhotoLightbox';
import PinLink from './PinLink';
import { formatBuildDate, CARD_TILES } from './builds';
import { useBuildSelection } from './useBuildSelection';
import { useAppStore } from '@/store/useAppStore';
import styles from './BuildCard.module.css';

// Mobile-only companion to the globe. The viewer is pinned to the top 44vh on
// phones, which leaves no room for photos and a description on top of the map,
// so the picked build's details are rendered down here in the Inside panel
// instead. Hidden entirely on desktop, where the globe overlay does the job.
export default function BuildCard() {
  const { selectedId, select, visibleBuilds } = useBuildSelection();
  const homeTab = useAppStore((state) => state.homeTab);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const prevTabRef = useRef(homeTab);

  const selectedIndex = useMemo(
    () => visibleBuilds.findIndex((build) => build.id === selectedId),
    [selectedId, visibleBuilds],
  );
  const selected = selectedIndex === -1 ? null : visibleBuilds[selectedIndex];
  const images = selected?.images;
  // Two tiles fit side by side; the last one carries a count of what is left.
  const tiles = images?.slice(0, CARD_TILES);
  const hidden = (images?.length ?? 0) - CARD_TILES;

  // Bring the card into view when a pin is opened on mobile — the globe is
  // fixed over the top of the screen, so without this the photos and text
  // sit off-screen under the Inside header and Join band. Jump straight there
  // when arriving from another tab (such as tapping a photo on the home wall),
  // and scroll smoothly when picking pins while already in Inside.
  useEffect(() => {
    const arrivedFromOtherTab = prevTabRef.current !== 'inside';
    prevTabRef.current = homeTab;
    if (!selectedId || homeTab !== 'inside') return;
    const card = cardRef.current;
    if (!card || window.matchMedia('(min-width: 901px)').matches) return;

    const frame = window.requestAnimationFrame(() => {
      const styleOf = getComputedStyle(document.documentElement);
      const viewerHeight = parseFloat(styleOf.getPropertyValue('--mb-viewer-h')) || 0;
      const navHeight = parseFloat(styleOf.getPropertyValue('--mb-nav-h')) || 0;
      // --mb-viewer-h is in vh; --mb-nav-h in px.
      const offset = (window.innerHeight * viewerHeight) / 100 + navHeight + 12;

      window.scrollTo({
        top: Math.max(0, card.getBoundingClientRect().top + window.scrollY - offset),
        behavior: arrivedFromOtherTab ? 'auto' : 'smooth',
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [selectedId, homeTab]);

  const step = (delta: number) => {
    if (selectedIndex === -1) return;
    const next = (selectedIndex + delta + visibleBuilds.length) % visibleBuilds.length;
    select(visibleBuilds[next].id);
    setGalleryIndex(null);
  };

  return (
    <div className={styles.card} ref={cardRef}>
      {!selected ? (
        <p className={styles.empty}>Pick a marker or a title to explore.</p>
      ) : (
        <>
          <div className={styles.head}>
            <div className={styles.headText}>
              <strong className={styles.maker}>{selected.maker}</strong>
              <span className={styles.meta}>
                {selected.location.label} · {formatBuildDate(selected.date)}
              </span>
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={() => select(null)}
              aria-label="Clear selection"
            >
              close
            </button>
          </div>

          {selected.links && selected.links.length > 0 && (
            <div className={styles.links}>
              {selected.links.map((link) => (
                <PinLink key={link.href} className={styles.link} href={link.href} label={link.label} />
              ))}
            </div>
          )}

          {/* A two-tile preview, not the whole set — a taller strip pushed the
              description off-screen, so you could not tell it was there. Any
              tile opens the full run of photos in the lightbox. */}
          {tiles && tiles.length > 0 && (
            <div className={styles.photos}>
              {tiles.map((image, index) => (
                <button
                  key={image.src}
                  type="button"
                  className={styles.photo}
                  onClick={() => setGalleryIndex(index)}
                  aria-label={image.alt}
                >
                  <Image src={image.src} alt="" fill sizes="45vw" />
                  {index === tiles.length - 1 && hidden > 0 && (
                    <span className={styles.more}>+{hidden}</span>
                  )}
                </button>
              ))}
            </div>
          )}

          <p className={styles.desc}>{selected.description}</p>

          {visibleBuilds.length > 1 && (
            <div className={styles.pager}>
              <button type="button" onClick={() => step(-1)} aria-label="Previous entry">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 4 7 12l8 8" />
                </svg>
              </button>
              <span className={styles.counter}>
                {String(selectedIndex + 1).padStart(2, '0')} /{' '}
                {String(visibleBuilds.length).padStart(2, '0')}
              </span>
              <button type="button" onClick={() => step(1)} aria-label="Next entry">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 4l8 8-8 8" />
                </svg>
              </button>
            </div>
          )}
        </>
      )}

      {galleryIndex !== null && images && images.length > 0 && (
        <PhotoLightbox
          images={images}
          index={galleryIndex}
          onIndexChange={setGalleryIndex}
          onClose={() => setGalleryIndex(null)}
        />
      )}
    </div>
  );
}
