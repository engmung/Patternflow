'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { communityHref } from '@/lib/community/apiBase';
import { captureEvent } from '@/lib/posthogEvents';
import { SHOP_URL } from '@/lib/shop';
import styles from './MobileHeader.module.css';

// Mobile-only top header (<= 900px, CSS hides it on desktop where
// HeroJournalLink and the inline wordmark lockup sit). Holds the device mark
// on the left and a menu button on the right, gathering the scattered site
// pages into one clean drawer so the wordmark below stands alone with room.

function Mark() {
  return (
    <svg
      className={styles.mark}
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
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={styles.menuIcon}
      viewBox="0 0 22 22"
      width="22"
      height="22"
      aria-hidden="true"
      focusable="false"
    >
      {open ? (
        <path d="M4.5 4.5 17.5 17.5M17.5 4.5 4.5 17.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      ) : (
        <path d="M2 7h18M2 15h18" fill="none" stroke="currentColor" strokeWidth="1.6" />
      )}
    </svg>
  );
}

const MENU_ID = 'mobile-site-menu';

export default function MobileHeader() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.dataset.mobileMenu = 'open';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      delete document.documentElement.dataset.mobileMenu;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const shopClick = () => {
    captureEvent('shop_clicked', { surface: 'mobile_menu', destination: 'shop' });
    setOpen(false);
  };

  const onBrandClick = (event: MouseEvent<HTMLAnchorElement>) => {
    setOpen(false);
    if (window.location.pathname === '/') {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <>
      <header className={styles.barWrap}>
        <div className={styles.bar}>
          <Link href="/" prefetch={false} className={styles.brand} aria-label="Patternflow home" onClick={onBrandClick}>
            <Mark />
          </Link>
          <button
            ref={triggerRef}
            type="button"
            className={styles.toggle}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls={MENU_ID}
            onClick={() => setOpen(true)}
          >
            <MenuIcon open={false} />
          </button>
        </div>
      </header>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={MENU_ID}
            className={styles.backdrop}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
          >
            <div className={styles.sheet}>
              <div className={styles.sheetInner}>
                <div className={styles.bar}>
                  <Link href="/" prefetch={false} className={styles.brand} aria-label="Patternflow home" onClick={onBrandClick}>
                    <Mark />
                  </Link>
                  <button
                    ref={closeRef}
                    type="button"
                    className={styles.toggle}
                    aria-label="Close menu"
                    aria-expanded={true}
                    aria-controls={MENU_ID}
                    onClick={close}
                  >
                    <MenuIcon open={true} />
                  </button>
                </div>

                <nav className={styles.nav} aria-label="Mobile menu">
                  <ul className={styles.list}>
                    <li className={styles.item}>
                      <Link href="/guide" className={styles.link} onClick={() => setOpen(false)}>
                        <span>Guide</span>
                        <span className={styles.glyph} aria-hidden="true">→</span>
                      </Link>
                    </li>
                    <li className={styles.item}>
                      <a href={communityHref()} className={styles.link} onClick={() => setOpen(false)}>
                        <span>Community</span>
                        <span className={styles.glyph} aria-hidden="true">→</span>
                      </a>
                    </li>
                    <li className={styles.item}>
                      <Link href="/journal" className={styles.link} onClick={() => setOpen(false)}>
                        <span>Journal</span>
                        <span className={styles.glyph} aria-hidden="true">→</span>
                      </Link>
                    </li>
                    <li className={styles.item}>
                      <a
                        href={SHOP_URL}
                        target="_blank"
                        rel="noopener"
                        className={styles.link}
                        onClick={shopClick}
                      >
                        <span>Shop</span>
                        <span className={styles.glyph} aria-hidden="true">↗</span>
                      </a>
                    </li>
                  </ul>

                  <div className={styles.awayRow}>
                    <a
                      href="https://github.com/engmung/Patternflow"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setOpen(false)}
                    >
                      GitHub ↗
                    </a>
                    <a
                      href="https://discord.gg/Vr9QtsxeTk"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setOpen(false)}
                    >
                      Discord ↗
                    </a>
                    <a
                      href="https://www.instagram.com/patternflow.work/"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setOpen(false)}
                    >
                      Instagram ↗
                    </a>
                    <Link href="/contact" onClick={() => setOpen(false)}>
                      Contact
                    </Link>
                  </div>
                </nav>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
