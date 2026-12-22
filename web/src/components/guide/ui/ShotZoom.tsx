"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../build/BuildIcon";
import type { GuideLang } from "../store";
import css from "./ShotZoom.module.css";

const words = {
  en: { open: "Enlarge screenshot", close: "Close", fit: "Fit", zoom: "Zoom in", prev: "Previous screen", next: "Next screen" },
  ko: { open: "화면 크게 보기", close: "닫기", fit: "한눈에", zoom: "확대", prev: "이전 화면", next: "다음 화면" },
};

type Props = {
  lang: GuideLang;
  src: string;
  alt: string;
  title: string;
  caption: string;
  /** Fractions of the original image, before any padding or cropping in the card. */
  rings: { x: number; y: number; w: number; h: number }[];
  index: number;
  count: number;
  select: (index: number) => void;
};

function Viewer({ lang, src, alt, title, caption, rings, index, count, select, close }: Props & { close: (restore: boolean) => void }) {
  const ui = words[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [manualZoom, setZoom] = useState<boolean>();
  const zoom = manualZoom ?? (window.innerWidth < 640 && rings.length === 1 && rings[0].w < 0.48 && rings[0].h < 0.48);
  const dismiss = () => close(true);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const leave = () => close(false);
    window.addEventListener("hashchange", leave);
    window.addEventListener("popstate", leave);
    return () => {
      window.removeEventListener("hashchange", leave);
      window.removeEventListener("popstate", leave);
      el.close();
    };
  }, [close]);

  // On a phone, fit wide or multiple marks. Zoom in on a single control,
  // including when the same capture is reused for two different controls.
  const ring = rings[0];
  const x = ring ? ring.x + ring.w / 2 : 0.5;
  const y = ring ? ring.y + ring.h / 2 : 0.5;
  useLayoutEffect(() => {
    const box = viewport.current!;
    const img = image.current!;
    const fit = () => {
      if (!img.naturalWidth) return;
      const width = Math.min(box.clientWidth, box.clientHeight * img.naturalWidth / img.naturalHeight);
      img.style.width = `${width * (zoom ? 2 : 1)}px`;
      box.scrollLeft = img.offsetWidth * x - box.clientWidth / 2;
      box.scrollTop = img.offsetHeight * y - box.clientHeight / 2;
    };
    fit();
    img.addEventListener("load", fit);
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => {
      img.removeEventListener("load", fit);
      observer.disconnect();
    };
  }, [src, x, y, zoom]);

  return (
    <dialog className={css.dialog} ref={dialog} lang={lang} aria-label={title} onCancel={dismiss}
      onClick={(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <div className={css.viewer}>
        <div className={css.tools}>
          {count > 1 && <>
            <button type="button" aria-label={ui.prev} onClick={() => select((index + count - 1) % count)}><Icon name="back" /></button>
            <span>{index + 1} / {count}</span>
            <button type="button" aria-label={ui.next} onClick={() => select((index + 1) % count)}><Icon name="forward" /></button>
          </>}
          <button className={css.scale} type="button" onClick={() => setZoom(!zoom)}>
            <Icon name={zoom ? "fit" : "expand"} size={17} />{zoom ? ui.fit : ui.zoom}
          </button>
          <button type="button" aria-label={ui.close} onClick={dismiss}><Icon name="close" /></button>
        </div>
        <div className={css.viewport} ref={viewport} role="region" aria-label={title} tabIndex={zoom ? 0 : -1}>
          <div className={css.picture}>
            {/* eslint-disable-next-line @next/next/no-img-element -- inspect the same file as the card at its original aspect ratio */}
            <img key={src} ref={image} src={src} alt={alt} draggable={false} />
            {rings.map((r, i) => (
              <span key={i} aria-hidden="true" style={{
                left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`,
              }} />
            ))}
          </div>
        </div>
        <p className={css.caption} aria-live="polite" aria-atomic="true" tabIndex={0}>
          <strong>{title}</strong> {caption}
        </p>
      </div>
    </dialog>
  );
}

/** Fill the card's picture with one button. Keep its marked screen on return. */
export default function ShotZoom(props: Props) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  const close = useCallback((returnToPicture: boolean) => {
    restore.current = returnToPicture;
    setOpen(false);
  }, []);
  useLayoutEffect(() => {
    if (open || !restore.current) return;
    restore.current = false;
    const button = opener.current;
    if (!button || button.closest("[hidden], [inert]")) return;
    button.focus({ preventScroll: true });
    // A rotated phone can put the picture below the reader's bottom bar.
    if (button.closest("[data-guide-step]")) button.scrollIntoView({ behavior: "instant", block: "center", inline: "nearest" });
  }, [open]);
  const label = words[props.lang].open;
  const top = props.rings.some((r) => r.x + r.w > 0.8 && r.y + r.h > 0.78);
  return (
    <>
      <button ref={opener} className={css.open} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label} · ${props.title}`} title={label}
        onClick={() => { props.select(props.index); setOpen(true); }}>
        <span data-top={top || undefined}><Icon name="expand" size={17} /></span>
      </button>
      {open && createPortal(<Viewer {...props} close={close} />, document.body)}
    </>
  );
}
