"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import styles from "./Guide.module.css";
import { COPY, type StepCopy } from "./copy";
import { sceneById } from "./scenes";
import { useGuideStore, type GuideLang, type GuidePageId } from "./store";
import Extras, { LiveThumbs } from "./Extras";
import { hereFor, reportUrl } from "./report";
import { PAGES, placeAnchor, linkWay, type PageChapter } from "./pages";
import { scriptMismatches } from "./checks";
import { useDeskFits } from "./desk/query";
import DeskCue from "./desk/DeskCue";
import { caution, GuideControls, GuideHeader, MapButton, StepMap, useGuideHash } from "./ui/GuideNavigation";
import { readingOrder, stepCount, type Stop } from "./ui/reading";
import GuideLink from "./world/GuideLink";
import { useGuidePage } from "./world/usePage";
import Later, { arrived, arrivedByHistory, whenQuiet } from "./ui/Later";
import { AudioRoutes, AudioStatus, MappingLink, MidiMap } from "./ui/AudioGuide";
import { LabLink, LabPath, LabTransfer } from "./ui/LabGuide";
import OriginControls from "./ui/OriginControls";
import Preloader from "./ui/Preloader";
import Words from "./ui/Words";
import { usePanelTint } from "./ui/panelTint";
import RailResident from "./ui/resident/RailResident";
import { useReveal } from "./ui/useReveal";
import { useStepKeys } from "./ui/useStepKeys";

// A guide (pages.ts: /guide/build is "build", /guide/play "play", /guide/make
// "make", /guide/audio "audio"; /guide itself is the hub, GuideHub). A fixed stage behind, the
// story scrolling over it. The tracker below finds the step block nearest
// the middle of the viewport and hands its scene and index to the store; the
// stage takes it from there, from this page's script.
//
// Audio is the one guide whose chapters carry no number (pages.ts): one
// comes first and the rest are in no order, so its heads have no numeral,
// its rail no 01…, and its opening lists the first by itself over the rest.
//
// The stage is not this page's. Build's, Play's and Audio's is the 3D device, and it
// is mounted above the pages, once for the whole guide (world/GuideWorld,
// stage/GuideCanvas): this page says it is the one on screen (useGuidePage)
// and the stage, already up if the reader came from the hub or another
// guide, plays its script. Make's is a desk of app windows left of the story
// (desk/DeskStage) — the real Pattern Lab, a practice community, a practice
// AI, and a pointer that shows the way — on a screen big enough for it
// (desk/query.ts); below that it has no stage, and its cards show
// screenshots instead. The device leaves as the desk comes up.
//
// The ways to the guide's other pages are GuideLinks: the words leave, the
// stage stays, the next page comes in. What is this page's alone — each
// block of the story, the chapter rail, the desk — is marked [data-leaves]
// for that (Guide.module.css).
//
// How the page moves is the sheet's (Guide.module.css); what it needs from
// here is small. The first screen's lines and words arrive as the page does.
// A chapter's number rolls in and its title's words rise the first time the
// reader reaches them (ui/useReveal marks the block, once). A card's lines
// arrive the first time it comes on, and never again (the tracker marks its
// step [data-seen]). The chapter rail's marker travels (ChapterRail), and a
// card says where it is in its chapter (StepMarks). → and ←, or J and K, go
// stop by stop (ui/useStepKeys). The page's accent follows the colour on the
// panel (ui/panelTint), and on a first visit a small counter stands where the
// device will while the stage loads (ui/Preloader); the words do not wait.
//
// Entered from another page of the guide, the page's words are mounted first
// and what its cards hold besides them — the flasher's screens, the consoles,
// the parts lists — a moment later, a card at a time (ui/Later): all of it at
// once was a long frame in the middle of the stage's move.

const DeskStage = dynamic(() => import("./desk/DeskStage"), { ssr: false });

// Make with no desk (a phone, a small window) has no stage at all: its first
// screen was a card of words in an empty dark room. Four of the pack's
// patterns play at its head there — what the guide is about, and the page's
// one light (Extras.tsx LiveThumbs; never made on a screen with the desk).
const MAKE_BAND = ["0510", "0513", "0518", "0520"];

const noSubscription = () => () => {};

function useScrollTracker(root: React.RefObject<HTMLDivElement | null>, paged: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!el || paged || window.innerWidth < 900) return;
    let frame = 0;
    let settled = 0;
    // A wheel or trackpad can cross many cards. Bookmark the one the reader
    // stopped on, without making Back retrace every wheel event.
    const path = location.pathname;
    const cancelBookmark = () => clearTimeout(settled);
    const bookmark = (href: string, y: number) => {
      // Back can restore the URL before the scroll position or the next frame.
      if (location.href !== href || window.scrollY !== y || frame) return;
      const { scene, step, cardIn, leaving } = useGuideStore.getState();
      if (!el.isConnected || location.pathname !== path || window.innerWidth < 900 || leaving || el.querySelector("dialog[open]")) return;
      const target = placeAnchor(scene, step, cardIn) || "#top";
      if (location.hash === target || (!location.hash && target === "#top")) return;
      history.replaceState(history.state, "", target);
      window.dispatchEvent(new Event("guide:step"));
    };
    const measure = () => {
      frame = 0;
      const vh = window.innerHeight;
      const mid = vh * 0.5;
      const scenes = el.querySelectorAll<HTMLElement>("[data-scene]");
      let chosenScene = "opening";
      let chosenStep = 0;
      let chosenProgress = 0;
      const chosen = { el: null as HTMLElement | null };
      scenes.forEach((scene) => {
        const r = scene.getBoundingClientRect();
        const p = Math.max(0, Math.min(1, (mid - r.top) / Math.max(1, r.height)));
        // How far through the chapter the reader is, for the chapter's number
        // (it drifts, Guide.module.css .chapterNum). Written on the chapter's
        // head, which holds the number, and only when it has moved: a custom
        // property is inherited, and on the whole chapter it had the browser
        // work out the style of every card in it again, each frame of a scroll.
        const head = scene.firstElementChild as HTMLElement | null;
        if (head?.tagName === "HEADER") {
          const value = p.toFixed(4);
          if (head.style.getPropertyValue("--p") !== value) head.style.setProperty("--p", value);
        }
        if (r.top <= mid && r.bottom > mid) {
          chosenScene = scene.dataset.scene ?? "opening";
          chosenProgress = p;
          // The step whose block is closest to the middle.
          let best = Infinity;
          scene.querySelectorAll<HTMLElement>("[data-step]").forEach((stepEl) => {
            const sr = stepEl.getBoundingClientRect();
            const c = sr.top + sr.height / 2;
            const d = Math.abs(c - mid);
            const on = sr.top < vh * 0.72 && sr.bottom > vh * 0.28;
            stepEl.dataset.on = on ? "1" : "0";
            // Its card's lines arrive the first time, and only then (Guide.module.css).
            if (on && !stepEl.dataset.seen) stepEl.dataset.seen = "1";
            if (d < best) {
              best = d;
              chosenStep = Number(stepEl.dataset.step);
              chosen.el = stepEl;
            }
          });
        }
      });
      // Is that step's card on screen yet? A chapter's first step is chosen
      // while the chapter's title is still in the middle of the screen, its
      // card a screen further down (store.ts cardIn). A chapter step's block
      // holds one card; the opening and the end are their own.
      const card = chosen.el && chosen.el.children.length === 1 ? chosen.el.firstElementChild : null;
      const cardIn = !card || card.getBoundingClientRect().top < vh * 0.86;
      useGuideStore.getState().setScroll(chosenScene, chosenProgress, chosenStep, cardIn);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
      cancelBookmark();
      settled = window.setTimeout(bookmark, 180, location.href, window.scrollY);
    };
    let width = window.innerWidth;
    let height = window.innerHeight;
    const onResize = () => {
      const { scene, step, cardIn } = useGuideStore.getState();
      const anchor = placeAnchor(scene, step, cardIn) || "#top";
      if (window.innerWidth < 900) {
        history.replaceState(history.state, "", anchor);
        return;
      }
      if (width !== window.innerWidth || height !== window.innerHeight) {
        width = window.innerWidth;
        height = window.innerHeight;
        document.getElementById(anchor.slice(1))?.scrollIntoView({ behavior: "instant" });
      }
      onScroll();
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", cancelBookmark);
    // Read the desktop position before GuideWorld switches layout.
    window.addEventListener("resize", onResize, true);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize, true);
      window.removeEventListener("popstate", cancelBookmark);
      cancelBookmark();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [root, paged]);
}

/** A quiet line at the foot of a card, and at the end of the page: opens a GitHub issue that already says where. */
function Report({ label, hint, title, where, anchor }: { label: string; hint: string; title: string; where: string; anchor?: string }) {
  return (
    <a
      className={styles.report}
      href={reportUrl(title, where)}
      target="_blank"
      rel="noopener noreferrer"
      title={hint}
      // The link back to the step and the browser are only known here.
      onClick={(e) => {
        e.currentTarget.href = reportUrl(title, where, hereFor(anchor));
      }}
    >
      {label}
      <span aria-hidden="true">↗</span>
    </a>
  );
}

/**
 * Where a step is in its chapter: a mark a step at the end of the kicker's
 * line, this one longer, the ones before it done. Not a count in figures —
 * some kickers are one already, of something else ("1 / 34": the pattern).
 */
function StepMarks({ index, total }: { index: number; total: number }) {
  if (total < 2) return null;
  return (
    <span className={styles.steps} role="img" aria-label={`${index + 1} / ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} data-s={i < index ? "done" : i === index ? "on" : "todo"} />
      ))}
    </span>
  );
}

/**
 * A chapter's number, as a counter that rolls to it: each figure in a window
 * of its own, the last one coming up through the number before (01 arrives
 * through 00, 02 through 01), the tens just ahead of the units.
 */
function RollNum({ num }: { num: string }) {
  const before = String(Math.max(0, Number(num) - 1)).padStart(num.length, "0");
  return (
    <span className={styles.chapterNum} aria-hidden="true">
      {num.split("").map((figure, i) => {
        const rolls = before[i] !== figure;
        return (
          <span key={i} className={styles.digit}>
            <span className={styles.digitRoll} data-roll={rolls ? "1" : undefined} style={{ "--i": i } as CSSProperties}>
              {rolls && <span>{before[i]}</span>}
              <span>{figure}</span>
            </span>
          </span>
        );
      })}
    </span>
  );
}

function Step({
  page,
  scene,
  copy,
  index,
  total,
  chapter,
  lang,
  late,
  current,
}: {
  page: GuidePageId;
  scene: string;
  copy: StepCopy;
  index: number;
  total: number;
  /** "Play · 01 Flash": the guide, then the chapter — every guide has an 01 (Audio's have no number: "Audio · The microphone"). */
  chapter: string;
  lang: GuideLang;
  /** The card's extra comes in after its words (ui/Later). */
  late: boolean;
  current?: Stop;
}) {
  // A step the reader has to watch loop (BOOT and RST) gets a longer block,
  // and its card holds still inside it (Guide.module.css, .step[data-dwell]).
  const script = sceneById(scene, page)?.steps[index];
  const dwell = script?.dwell;
  const ui = COPY[lang].ui;
  // Steps count from 1 where people see them: #flash-3 is the third.
  const anchor = `${scene}-${index + 1}`;
  const transfer = anchor === "lab-7";
  const troubleshoot = anchor === "browser-3" || anchor === "mic-7";
  const Heading = current ? "h1" : "h3";
  const playKnobs = anchor === "knobs-2";
  const warnFirst = Boolean(current) || transfer || page === "audio";
  return (
    <article
      id={anchor}
      className={styles.step}
      data-step={index}
      data-extra={copy.extra}
      hidden={current && (current.scene !== scene || index !== current.index)}
      data-on={current?.scene === scene && current.index === index ? "1" : "0"}
      data-seen={current ? "1" : undefined}
      data-wait={late ? "" : undefined}
      data-dwell={dwell ? "1" : undefined}
      style={dwell ? ({ "--dwell": dwell } as React.CSSProperties) : undefined}
    >
      <div className={styles.card} data-leaves="">
        <p className={styles.kicker}>
          <span className={styles.kickerDot} aria-hidden="true" />
          {copy.kicker}
          <StepMarks index={index} total={total} />
        </p>
        <Heading tabIndex={-1} className={styles.stepTitle} aria-describedby={copy.warn ? anchor + "-warning" : undefined}>{copy.title}</Heading>
        {playKnobs && <OriginControls lang={lang} panel="knobs" />}
        {warnFirst && copy.warn && <p className={styles.warn} id={anchor + "-warning"}>{copy.warn}</p>}
        {anchor === "midi-3" && <MidiMap lang={lang} />}
        {transfer ? <LabTransfer lang={lang} instructions={copy.body} /> : copy.body.map((p, i) => (
          <p key={i} className={styles.body} data-model-help={playKnobs && i === 0 ? "" : undefined}>
            {troubleshoot ? <AudioStatus text={p} /> : p}
          </p>
        ))}
        {anchor === "edition-3" && <AudioRoutes lang={lang} />}
        {anchor === "mic-6" && <MappingLink lang={lang} />}
        {!warnFirst && copy.warn && <p className={styles.warn} id={anchor + "-warning"}>{copy.warn}</p>}
        {scene === "lab" && index > 0 && (
          <div className={styles.offDesk}><LabLink lang={lang} /></div>
        )}
        {page === "make" && <DeskCue scene={scene} index={index} lang={lang} />}
        {copy.extra && (
          <Later late={late}>
            <Extras kind={copy.extra} lang={lang} step={index} />
          </Later>
        )}
        {copy.note && (
          <aside className={styles.note}>
            <span className={styles.noteBy}>{ui.noteBy}</span>
            {copy.note}
          </aside>
        )}
        <Report
          label={ui.report.step}
          hint={ui.report.hint}
          title={`${chapter} · ${index + 1} — ${copy.title}`}
          where={`${chapter} · ${index + 1}/${total} — ${copy.title}`}
          anchor={anchor}
        />
      </div>
    </article>
  );
}

function Chapter({
  page,
  guide,
  chapter: { id, label, copy },
  lang,
  late,
  current,
}: {
  page: GuidePageId;
  /** The guide's name ("Play"), for the "Stuck here?" issues. */
  guide: string;
  chapter: PageChapter;
  lang: GuideLang;
  late: boolean;
  current?: Stop;
}) {
  const Heading = current ? "h1" : "h2";
  const chapter = `${guide} · ${[copy.num, label].filter(Boolean).join(" ")}`;
  return (
    <section className={styles.scene} data-scene={id} id={id} hidden={current && current.scene !== id}>
      <header hidden={current && current.index !== -1} className={styles.chapterHead} data-leaves="" data-reveal="" data-wait={late ? "" : undefined}>
        {copy.num && <RollNum num={copy.num} />}
        <Heading tabIndex={-1} className={styles.chapterTitle} data-reveal-at="">
          <Words text={copy.title} />
        </Heading>
        <p className={styles.chapterLede} data-line="">
          {copy.lede}
        </p>
        {/* The one thing this chapter needs first, and the way to it. */}
        {copy.needs && (
          <p className={styles.chapterNeeds} data-line="">
            <a href={copy.needs.href}>
              <span aria-hidden="true">↑</span>
              {copy.needs.label}
            </a>
          </p>
        )}
      </header>
      {copy.steps.map((step, i) => (
        <Step key={i} page={page} scene={id} copy={step} index={i} total={copy.steps.length} chapter={chapter} lang={lang} late={late} current={current} />
      ))}
    </section>
  );
}

// The chapter rail. Its marker is one pill that travels to the chapter the
// reader is in (measured off that chapter's item, so it fits any label in
// either language), and the line along the marker's foot fills as the
// chapter's steps go by: nothing under the chapter's title, then a share a
// step, full on the last. On top of the rail, over the tip of that line,
// stands the resident (ui/resident/RailResident): it runs along as the
// reader goes on. It is play — hidden from assistive technology, outside the
// rail's box — and the rail is what it was without it.
function ChapterRail({ chapters, label }: { chapters: PageChapter[]; label: string }) {
  const scene = useGuideStore((s) => s.scene);
  const step = useGuideStore((s) => s.step);
  const cardIn = useGuideStore((s) => s.cardIn);
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const index = chapters.findIndex((c) => c.id === scene);
  const total = index < 0 ? 0 : chapters[index].copy.steps.length;
  const fill = total ? Math.min(1, (cardIn ? step + 1 : step) / total) : 0;

  useLayoutEffect(() => {
    const el = nav.current;
    const m = marker.current;
    if (!el || !m) return;
    let frame = 0;
    const place = (travel: boolean) => {
      const item = index < 0 ? null : el.querySelectorAll<HTMLElement>("a")[index];
      if (!item || item.offsetWidth === 0) {
        m.dataset.on = "0";
        return;
      }
      // Its first place, and a place after being away, is taken, not travelled to.
      const still = !travel || m.dataset.on !== "1";
      if (still) m.dataset.still = "1";
      m.style.setProperty("--x", `${item.offsetLeft}px`);
      m.style.setProperty("--w", `${item.offsetWidth}px`);
      m.dataset.on = "1";
      el.dataset.marked = "1";
      if (still) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => delete m.dataset.still);
        });
      }
    };
    place(true);
    // The items' widths change with the window and with their fonts.
    const ro = new ResizeObserver(() => place(false));
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [index]);

  return (
    <nav ref={nav} className={styles.rail} aria-label={label} data-leaves="">
      <span ref={marker} className={styles.railMarker} style={{ "--f": fill } as CSSProperties} aria-hidden="true" />
      {chapters.map(({ id, label, copy, first }) => (
        <Fragment key={id}>
          <a href={`#${id}`} className={styles.railItem} data-active={scene === id ? "1" : "0"} aria-current={scene === id ? "true" : undefined}>
            {copy.num && <span className={styles.railNum}>{copy.num}</span>}
            <span className={styles.railLabel}>{label}</span>
          </a>
          {/* The chapter that comes first, set apart from the ones in no order (not an <a>: the marker counts those). */}
          {first && <span className={styles.railRule} aria-hidden="true" />}
        </Fragment>
      ))}
      <RailResident nav={nav} index={index} fill={fill} end={scene === "next"} />
    </nav>
  );
}

export default function GuideExperience({ lang, page = "play" }: { lang: GuideLang; page?: GuidePageId }) {
  const copy = COPY[lang];
  const text = PAGES[page].text(lang);
  const { name, opening, chapters, next } = text;
  const paged = useGuideStore((s) => s.narrow);
  const hash = useGuideHash();
  const stops = readingOrder(text);
  const at = Math.max(0, stops.findIndex((s) => s.anchor === hash.slice(1)));
  const current = paged ? stops[at] : undefined;
  const EndHeading = paged ? "h1" : "h2";
  const warning = current && current.index >= 0
    ? chapters.find((c) => c.id === current.scene)?.copy.steps[current.index].warn
    : undefined;
  const prev = stops[at - 1]?.anchor;
  const following = stops[at + 1];
  const reader = useRef<HTMLElement>(null);
  const [map, setMap] = useState<string | null>(null);
  const [address, setAddress] = useState(hash);
  if (address !== hash) {
    setAddress(hash);
    setMap(null);
  }
  function openMap() {
    const { scene, step, cardIn } = useGuideStore.getState();
    setMap(current?.anchor ?? (placeAnchor(scene, step, cardIn).slice(1) || "top"));
  }
  const root = useRef<HTMLDivElement>(null);
  const deskFits = useDeskFits();

  // Reached from another page of the guide, at its top: the cards' extras
  // come in after the words (ui/Later). Decided once, as the page mounts —
  // the store still names the page the reader came from. A page being taken
  // up from the server's markup, the same guide in its other language (the
  // reader lands mid-page) and a page reached through the history are whole
  // from the start.
  const hydrating = useSyncExternalStore(
    noSubscription,
    () => false,
    () => true,
  );
  const [late] = useState(() => {
    if (hydrating) return false;
    const s = useGuideStore.getState();
    return s.entered && s.page !== page && !arrivedByHistory();
  });
  // …and the blocks below the first screen are laid out after them, each in
  // its turn (they are marked [data-wait] as they mount; this takes the mark
  // off, a block at a time, after the extras above have had theirs).
  useEffect(() => arrived(), []);
  useEffect(() => {
    if (!late) return;
    const waiting = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-wait]") ?? []);
    const forget = waiting.map((el) => whenQuiet(() => el.removeAttribute("data-wait")));
    return () => forget.forEach((f) => f());
  }, [late]);
  // The stage plays this page's script, from its top: said before the browser
  // paints the page, and before the tracker below says where the reader is.
  // The board is the same one on every page (store.ts getSim); the Director
  // puts it in this page's state on its next frame. The document says the
  // page's language meanwhile (darkDocument.ts).
  useGuidePage(page, lang);
  // On a phone, only the text moves. Switching the address puts the next
  // step on stage even if the previous card was scrolled to the bottom.
  const wasPaged = useRef(false);
  useLayoutEffect(() => {
    if (wasPaged.current && !paged) {
      document.getElementById(location.hash.slice(1) || "top")?.scrollIntoView({ behavior: "instant" });
    }
    wasPaged.current = paged;
  }, [paged]);
  const { scene, index, count } = stops[at];
  useLayoutEffect(() => {
    if (!paged) return;
    if (reader.current) reader.current.scrollTop = 0;
    useGuideStore.getState().setScroll(scene, count ? (index + 1) / count : 0, Math.max(0, index), index !== -1 || !count);
  }, [paged, scene, index, count, lang, page]);
  useScrollTracker(root, paged);
  useReveal(root);
  useStepKeys(root, paged ? { prev, next: following?.anchor } : undefined);
  usePanelTint(root);

  // Sanity: the copy and the script must agree on how many steps each
  // chapter has, in both languages (pages.test.ts holds the same line).
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    for (const problem of scriptMismatches(page)) console.warn(`guide: ${problem}`);
  }, [page]);

  return (
    <div className={styles.page} lang={lang} ref={root} data-page={page} data-paged={paged || undefined} data-opening={(paged && !at) || undefined}>
      {/* The first visit's cover; Make has no stage to wait for. */}
      {page !== "make" && <Preloader />}
      <GuideHeader lang={lang} page={page}>
        {!paged && <ChapterRail chapters={chapters} label={copy.ui.chapters} />}
        {!paged && <MapButton lang={lang} open={openMap} />}
      </GuideHeader>
      {current && page !== "make" && <div data-guide-stage="" aria-hidden="true" />}
      {current && (
        <div className={styles.location} role="status" aria-atomic="true">
          <span>{name}</span>
          {current.scene === "opening" && <strong>{stepCount(text, lang)}</strong>}
          {current.count > 0 && <strong>{current.label}</strong>}
          {current.index >= 0 && <span>{current.index + 1} / {current.count}</span>}
          <span className={styles.spokenTitle}>{current.title}{caution(lang, warning)}</span>
        </div>
      )}
      <main className={styles.story} ref={reader} data-guide-step={current?.anchor} tabIndex={paged ? 0 : undefined}
        aria-label={current?.title}>
        <section className={`${styles.scene} ${styles.opening}`} data-scene="opening" id="top" hidden={current && current.scene !== "opening"}>
          <article className={styles.openingInner} data-step={0} data-on="1" data-leaves="">
            {page === "make" && (
              <div className={styles.offDesk}>
                <LiveThumbs slugs={MAKE_BAND} variant="band" />
              </div>
            )}
            <p className={styles.openingKicker}>{opening.kicker} <span>{stepCount(text, lang)}</span></p>
            <h1 tabIndex={-1} className={`${styles.openingTitle} ${styles.wordsNow}`}>
              <Words text={opening.title} />
            </h1>
            <p className={styles.openingLede}>{opening.lede}</p>
            {page === "play" && <OriginControls lang={lang} panel="opening" />}
            {opening.groups ? (
              // Audio: one chapter first, then the rest in no order — two
              // lists under their labels, and no numbers.
              <div className={styles.openingGroups}>
                {(
                  [
                    [opening.groups.first, chapters.filter((c) => c.first)],
                    [opening.groups.rest, chapters.filter((c) => !c.first)],
                  ] as const
                ).map(([label, list], gi) => (
                  <div key={gi} className={styles.openingGroup}>
                    <p className={styles.openingGroupLabel} id={`opening-group-${gi}`}>
                      {label}
                    </p>
                    <ul className={styles.openingChapters} aria-labelledby={`opening-group-${gi}`}>
                      {list.map((c) => (
                        <li key={c.id}>
                          <a href={`#${c.id}`}>{c.label}</a>
                        </li>
                      ))}
                      {gi === 1 && <li><MappingLink lang={lang} /></li>}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <ol className={styles.openingChapters}>
                {chapters.map((c) => (
                  <li key={c.id}>
                    <a href={`#${c.id}`}>
                      {c.copy.num && <span>{c.copy.num}</span>}
                      {c.label}
                    </a>
                  </li>
                ))}
              </ol>
            )}
            {page === "make" && <LabPath lang={lang} />}
            {!paged && page !== "make" && opening.back && (
              <p className={styles.openingBack}>
                <GuideLink to={opening.back.to} lang={lang}>
                  <span aria-hidden="true">←</span>
                  {opening.back.label}
                </GuideLink>
              </p>
            )}
            {!paged && page !== "make" && <p className={styles.scrollCue}>
              <span aria-hidden="true" className={styles.scrollLine} />
              {opening.scroll}
            </p>}
          </article>
        </section>

        {chapters.map((c) => (
          <Chapter key={c.id} page={page} guide={name} chapter={c} lang={lang} late={late} current={current} />
        ))}

        <section className={`${styles.scene} ${styles.next}`} data-scene="next" id="next" hidden={current && current.scene !== "next"}>
          <article className={styles.nextInner} data-step={0} data-on="1" data-leaves="" data-reveal="">
            <EndHeading tabIndex={-1} className={styles.nextTitle} data-reveal-at="">
              <Words text={next.title} />
            </EndHeading>
            <p className={styles.nextLede} data-line="">
              {next.lede}
            </p>
            {next.groups.map((g, gi) => {
              const items = (
                <ul className={styles.soon}>
                  {g.items.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              );
              return (
                <div key={g.label} className={styles.soonGroup} data-later={g.later ? "1" : undefined} data-line="" style={{ "--n": gi + 1 } as CSSProperties}>
                  <p className={styles.soonLabel}>{g.label}</p>
                  {g.to ? (
                    // A guide that exists: the whole group is the way there.
                    <GuideLink to={g.to} lang={lang} className={styles.soonLink}>
                      {items}
                      <span className={styles.soonArrow} aria-hidden="true">
                        →
                      </span>
                    </GuideLink>
                  ) : (
                    items
                  )}
                </div>
              );
            })}
            <p className={styles.nextUntil} data-line="" style={{ "--n": next.groups.length + 1 } as CSSProperties}>
              {next.until}
            </p>
            <div className={styles.nextLinks} data-line="" style={{ "--n": next.groups.length + 2 } as CSSProperties}>
              {next.links.map((l) => {
                const to = linkWay(l.href);
                if (to.way === "guide")
                  return (
                    <GuideLink key={l.href} to={to.page} lang={to.lang} className={styles.nextLink} data-in="">
                      {l.label}
                      <span aria-hidden="true">→</span>
                    </GuideLink>
                  );
                if (to.way === "site")
                  return (
                    <Link key={l.href} href={l.href} className={styles.nextLink} data-in="">
                      {l.label}
                      <span aria-hidden="true">→</span>
                    </Link>
                  );
                return (
                  <a key={l.href} href={l.href} className={styles.nextLink} target="_blank" rel="noopener noreferrer">
                    {l.label}
                    <span aria-hidden="true">↗</span>
                  </a>
                );
              })}
            </div>
            <div data-line="" style={{ "--n": next.groups.length + 3 } as CSSProperties}>
              <Report
                label={copy.ui.report.general}
                hint={copy.ui.report.hint}
                title={next.report?.title ?? copy.ui.report.generalTitle}
                where={next.report?.where ?? copy.ui.report.generalWhere}
              />
            </div>
          </article>
        </section>
      </main>

      {paged && (
        <GuideControls lang={lang} page={page} prev={prev} next={following?.anchor}
          hint={following?.count ? following.kicker ?? following.label : undefined} open={openMap} />
      )}
      {map && <StepMap page={page} lang={lang} current={map} close={() => setMap(null)} />}
      {page === "make" && deskFits && <DeskStage lang={lang} />}
    </div>
  );
}
