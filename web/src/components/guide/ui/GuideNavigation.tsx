"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { COPY } from "../copy";
import { PAGES } from "../pages";
import type { GuideLang, GuidePageId, GuideScreen } from "../store";
import GuideLink from "../world/GuideLink";
import Icon from "../build/BuildIcon";
import css from "../build/BuildGuide.module.css";
import nav from "./GuideNavigation.module.css";

const labels = {
  en: { prev: "Back", next: "Next", map: "Map", intro: "Overview", close: "Close", finish: "Finish", start: "Start" },
  ko: { prev: "이전", next: "다음", map: "전체 지도", intro: "처음으로", close: "닫기", finish: "마무리", start: "시작" },
};

function watchAddress(update: () => void) {
  window.addEventListener("hashchange", update);
  window.addEventListener("popstate", update);
  window.addEventListener("guide:step", update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener("popstate", update);
    window.removeEventListener("guide:step", update);
  };
}

const readHash = () => location.hash;
const initialHash = () => "";
export function useGuideHash() {
  return useSyncExternalStore(watchAddress, readHash, initialHash);
}

type Page = { page: GuidePageId; lang: GuideLang };

export function GuideHeader({ lang, page, children }: { lang: GuideLang; page: GuideScreen; children?: ReactNode }) {
  const other = lang === "en" ? "ko" : "en";
  const { brand, langSwitch, ui } = COPY[lang];
  const back = page !== "hub" && PAGES[page].text(lang).opening.back;
  return (
    <header className={`${css.header} ${nav.bar}`} data-guide={page}>
      <Link href="/" prefetch={false} className={css.brand}>
        <svg width="25" height="24" viewBox="0 0 24 22" fill="currentColor" aria-hidden="true">
          <path d="M0 0h11v22H0z" />
          <circle cx="16.5" cy="2.5" r="2" /><circle cx="22" cy="2.5" r="2" />
          <circle cx="16.5" cy="8" r="2" /><circle cx="22" cy="8" r="2" />
        </svg>
        {brand}
      </Link>
      {back && <GuideLink to={back.to} lang={lang} prefetch={false} className={css.hub}>{back.label}</GuideLink>}
      <span className={css.wip} title={ui.wip}>WIP</span>
      {children}
      <GuideLink to={page} lang={other} keepPlace={page !== "hub"} hrefLang={other} prefetch={false} className={css.language}>
        <Icon name="globe" size={17} /><span lang={other}>{langSwitch.label}</span>
      </GuideLink>
    </header>
  );
}

export function MapButton({ lang, open }: { lang: GuideLang; open: () => void }) {
  return (
    <button type="button" onClick={open} aria-haspopup="dialog">
      <Icon name="map" />{labels[lang].map}
    </button>
  );
}

type Controls = Page & {
  open: () => void;
  prev?: string;
  next?: string;
  hint?: string;
};

export function GuideControls({ lang, page, prev, next, hint, open }: Controls) {
  const words = labels[lang];
  const build = page === "build";
  const text = PAGES[page].text(lang);
  const start = build ? (lang === "en" ? "Start building" : "조립 시작") : words.start;
  // Follow the first guide offered in the closing card. The board is
  // already running after Build, so go straight to the knobs in Play.
  const onward = next ? undefined : text.next.groups.find((group) => group.to)?.to;
  const target = onward && PAGES[onward].text(lang);
  const knobs = build && target?.chapters.find((chapter) => chapter.id === "knobs");
  const end = target?.name ?? text.opening.back?.label;
  const label = !prev ? start : next === "next" ? words.finish : words.next;
  return (
    <nav className={`${css.controls} ${nav.controls}`} data-start={!prev} aria-label={text.opening.kicker}>
      {prev && <a href={`#${prev}`} data-prev=""><Icon name="back" />{words.prev}</a>}
      <MapButton lang={lang} open={open} />
      {next ? (
        <a href={`#${next}`} data-next="" className={css.primary}>
          {hint ? <span>{label}<small>{hint}</small></span> : label}
          <Icon name="forward" />
        </a>
      ) : (
        <GuideLink to={onward ?? "hub"} anchor={knobs ? `#${knobs.id}` : undefined} lang={lang} className={css.primary}>
          {knobs ? <span>{end}<small>{knobs.copy.num} {knobs.label}</small></span> : end}
          <Icon name="forward" />
        </GuideLink>
      )}
    </nav>
  );
}

export function caution(lang: GuideLang, warning?: string) {
  if (!warning) return "";
  return (lang === "en" ? " Warning. " : " 주의. ") + warning;
}

export function StepMap({ lang, page, current, close }: Page & { current: string; close: () => void }) {
  const map = useRef<HTMLDialogElement>(null);
  const { chapters, name } = PAGES[page].text(lang);
  const words = labels[lang];
  useLayoutEffect(() => {
    const dialog = map.current!;
    dialog.showModal();
    const selected = dialog.querySelector<HTMLElement>("[aria-current]");
    selected?.focus({ preventScroll: true });
    const center = () => selected?.scrollIntoView({ block: "center", behavior: "instant" });
    center();
    const resize = () => {
      if (selected === document.activeElement) center();
    };
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      dialog.close();
    };
  }, []);

  return (
    <dialog ref={map} className={`${css.map} ${nav.sheet}`} aria-labelledby="guide-map-title" onCancel={close}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <header>
        <h2 id="guide-map-title"><Icon name="map" />{name} · {words.map}</h2>
        <button type="button" onClick={close} aria-label={words.close}><Icon name="close" /></button>
      </header>
      <div className={css.mapList}>
        <a href="#top" onClick={close} aria-current={current === "top" ? "page" : undefined}>{words.intro}<Icon name="go" size={16} /></a>
        {chapters.map(({ id, copy }, c) => {
          const offset = page === "build" ? chapters.slice(0, c).reduce((n, item) => n + item.copy.steps.length, 0) : 0;
          const title = <>{copy.num && <span>{copy.num}</span>}{copy.title}</>;
          return (
            <section key={id}>
              <h3>{page === "build" ? title : (
                <a href={`#${id}`} onClick={close} aria-current={current === id ? "location" : undefined}>
                  {title}<Icon name="go" size={16} />
                </a>
              )}</h3>
              <p>{copy.lede}</p>
              <div>
                {copy.steps.map((step, i) => {
                  const anchor = `${id}-${i + 1}`;
                  return (
                    <a key={anchor} href={`#${anchor}`} onClick={close}
                      aria-current={anchor === current ? "step" : undefined} className={nav.destination}>
                      <span>{String(offset + i + 1).padStart(2, "0")}</span>
                      <div>
                        <strong>{step.kicker}</strong>
                        <small>{step.title}</small>
                      </div>
                    </a>
                  );
                })}
              </div>
            </section>
          );
        })}
        <a href="#next" onClick={close} aria-current={current === "next" ? "page" : undefined}>{words.finish}<Icon name="go" size={16} /></a>
      </div>
    </dialog>
  );
}
