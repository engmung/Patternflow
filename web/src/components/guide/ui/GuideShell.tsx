"use client";

import { useEffect, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import css from "../build/BuildGuide.module.css";
import Icon from "../build/BuildIcon";
import { COPY } from "../copy";
import { PAGES, type PageChapter } from "../pages";
import { hereFor, reportUrl } from "../report";
import type { GuideLang, GuidePageId } from "../store";
import { stageLoad } from "./stageLoad";

// The parts of the screen the four guides share: the stage in its frame, the
// chapters, and the bar over the words that says how far along the reader is.
// Build was laid out this way first, so the sheet and the icons are in build/.

const labels = {
  en: {
    more: "Read more", top: "Back to instructions", pins: "Pins",
    expand: "Enlarge 3D view", fit: "Show instructions",
    loading: "Loading 3D parts", unavailable: "3D unavailable",
  },
  ko: {
    more: "설명 더 보기", top: "설명 처음으로", pins: "단자",
    expand: "3D 크게 보기", fit: "설명 보기",
    loading: "3D 부품을 불러오는 중", unavailable: "3D를 불러오지 못했어요",
  },
};

/** "Play guide". */
export function guideName(lang: GuideLang, page: GuidePageId) {
  return PAGES[page].text(lang).name + (lang === "en" ? " guide" : " 가이드");
}

/** Is the stage there yet? Build's steps also wait for its bench. */
export function stageStatus(bench = false) {
  const { failed, ready, benchReady } = stageLoad.get();
  if (failed) return "failed";
  return ready && (!bench || benchReady) ? "ready" : "loading";
}

/**
 * The frame the canvas is laid over (world/GuideWorld measures the slot), and
 * the row of tools under it. `children` are the guide's own tools.
 */
export function Viewer({ lang, name, label, status, expanded, toggle, help, children }: {
  lang: GuideLang; name: string; label: string; status: ReturnType<typeof stageStatus>;
  expanded: boolean; toggle: () => void; help?: ReactNode; children?: ReactNode;
}) {
  const words = labels[lang];
  const title = expanded ? words.fit : words.expand;
  if (status === "failed") {
    return <div className={css.fallback} role="status">{words.unavailable}{help}</div>;
  }
  return (
    <section className={css.viewer} aria-label={name}>
      <div className={css.slot} data-guide-stage="" data-expanded={expanded}>
        {status === "loading" && (
          <div role="status" className={css.status}>
            <Icon name="layers" size={32} />{words.loading}
          </div>
        )}
      </div>
      <div className={css.tools}>
        <span><Icon name="cube" size={18} />{label}</span>
        {status === "ready" && children}
        <button type="button" onClick={toggle} aria-label={title} title={title} aria-pressed={expanded}>
          <Icon name={expanded ? "fit" : "expand"} />
        </button>
      </div>
    </section>
  );
}

/** The chapters: in the opening, and along the foot of a wide window. */
export function Chapters({ lang, chapters, scene, children }: {
  lang: GuideLang; chapters: PageChapter[]; scene?: string; children?: ReactNode;
}) {
  return (
    <nav className={css.chapters} aria-label={COPY[lang].ui.chapters} style={{ "--chapters": chapters.length } as CSSProperties}>
      {chapters.map(({ id, label, copy, first }) => (
        <a key={id} href={`#${id}`} aria-current={scene === id ? "step" : undefined} data-first={first}>
          {copy.num && <span>{copy.num}</span>}{label}<Icon name="go" size={16} />
        </a>
      ))}
      {children}
    </nav>
  );
}

// A tap moves a long parts list down by one screen, keeping the last line
// in view. The two wiring steps can jump straight to the terminal diagram.
function ReadMore({ reader, lang }: { reader: RefObject<HTMLElement | null>; lang: GuideLang }) {
  const words = labels[lang];
  const [direction, setDirection] = useState<"up" | "down" | "pins" | null>(null);
  useEffect(() => {
    const el = reader.current!;
    const measure = () => {
      const room = el.scrollHeight - el.clientHeight;
      const bottom = room - el.scrollTop < 8;
      const diagram = el.querySelector("figure[data-lit]");
      const pins = diagram && diagram.getBoundingClientRect().top > el.getBoundingClientRect().top + 20;
      setDirection(room < 8 ? null : bottom ? "up" : pins ? "pins" : "down");
    };
    const size = new ResizeObserver(measure);
    size.observe(el);
    size.observe(el.firstElementChild!);
    el.addEventListener("scroll", measure);
    return () => {
      size.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [reader]);

  if (!direction) return null;
  function scroll() {
    const el = reader.current!;
    if (direction === "pins") el.querySelector("figure[data-lit]")?.scrollIntoView({ block: "start" });
    else if (direction === "up") el.scrollTo({ top: 0 });
    else el.scrollBy({ top: Math.max(44, el.clientHeight - 32) });
  }
  const label = direction === "pins" ? words.pins : direction === "up" ? words.top : words.more;
  return (
    <button type="button" onClick={scroll} aria-label={label} title={label}>
      {direction === "pins" && words.pins}
      <Icon name={direction === "up" ? "up" : "down"} size={18} />
    </button>
  );
}

/** "Step 3 / 27". */
export function StepOf({ lang, at, of }: { lang: GuideLang; at: number; of: number }) {
  return <>{lang === "en" && "Step "}<b>{at}</b> / {of}{lang === "ko" && " 단계"}</>;
}

/** `marks`: a segment a step, a gap before each chapter's first. */
export function Progress({ lang, num, title, marks, reader, children }: {
  lang: GuideLang; num?: string; title: string; marks: { id: string; first: boolean; past: boolean }[];
  reader: RefObject<HTMLElement | null>; children: ReactNode;
}) {
  return (
    <div className={css.progress}>
      <div>
        <h2>{num && <span>{num}</span>}{title}</h2>
        <span>{children}</span>
        <ReadMore reader={reader} lang={lang} />
      </div>
      <div aria-hidden="true" className={css.meter}>
        {marks.map(({ id, first, past }) => <i key={id} data-first={first} data-past={past} />)}
      </div>
    </div>
  );
}

/** The words, with a short one that has a hyphen in it kept on one line: Wi-Fi, USB-C, Ctrl-M. */
export function unbroken(text: string): ReactNode {
  return text.split(/(\b\w{2,5}-\w{1,3}\b)/).map((part, i) => i % 2 ? <span key={i} className={css.whole}>{part}</span> : part);
}

export function Warning({ children }: { children: string }) {
  return <aside className={css.warning}><Icon name="warning" /><span>{unbroken(children)}</span></aside>;
}

/** The last line of a step, and of the guide: opens a GitHub issue that already says where. */
export function Report({ lang, title, where, anchor }: { lang: GuideLang; title: string; where: string; anchor?: string }) {
  const { report } = COPY[lang].ui;
  return (
    // The link back to the step and the browser are only known on the click.
    <a href={reportUrl(title, where)} className={css.report} target="_blank" rel="noopener noreferrer" title={report.hint}
      onClick={(e) => { e.currentTarget.href = reportUrl(title, where, hereFor(anchor)); }}>
      {anchor ? report.step : report.general} ↗
    </a>
  );
}
