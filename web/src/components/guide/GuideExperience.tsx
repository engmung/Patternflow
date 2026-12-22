"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import css from "./build/BuildGuide.module.css";
import Icon from "./build/BuildIcon";
import { scriptMismatches } from "./checks";
import { COPY, type ClosingCopy, type StepCopy } from "./copy";
import DeskCue from "./desk/DeskCue";
import { useDeskFits } from "./desk/query";
import Extras, { LiveThumbs } from "./Extras";
import styles from "./Guide.module.css";
import { linkWay, PAGES, type PageChapter } from "./pages";
import { useGuideStore, type GuideLang, type GuidePageId } from "./store";
import { AudioRoutes, AudioStatus, MappingLink, MidiMap } from "./ui/AudioGuide";
import { caution, GuideControls, GuideHeader, StepMap, useGuideHash } from "./ui/GuideNavigation";
import { Chapters, guideName, Progress, Report, stageStatus, StepOf, unbroken, Viewer, Warning } from "./ui/GuideShell";
import { LabLink, LabPath, LabTransfer } from "./ui/LabGuide";
import OriginControls from "./ui/OriginControls";
import { readingOrder, stepCount } from "./ui/reading";
import { stageLoad } from "./ui/stageLoad";
import { useStepKeys } from "./ui/useStepKeys";
import GuideLink from "./world/GuideLink";
import { useGuidePage } from "./world/usePage";

// Play, Make and Audio (/guide itself is the hub, GuideHub, and Build has
// its own build/BuildGuide). The screen is the one Build has: the device on
// the left, one stop at a time on the right, Back and Next under it. The
// address says which stop: #flash is a chapter's own page, #flash-3 its third
// step, nothing the opening. Every stop is in the page, for a search engine
// and for a reader without scripts, and the sheet shows the one that is on.
//
// The stage is not this page's. Play's and Audio's is the 3D device, mounted
// once above the pages (world/GuideWorld) and laid over the frame the Viewer
// leaves for it. This page tells the store where the reader is, and the
// stage plays that step. Make has a desk of app windows there instead
// (desk/DeskStage): the real Pattern Lab, a practice community, a practice
// AI, and a pointer that shows the way. A window too small for the desk
// (desk/query.ts) has no stage, and the steps show screenshots.
//
// Audio's chapters carry no number (pages.ts). One comes first and the rest
// are in no order, so there a step is counted within its own chapter.

const DeskStage = dynamic(() => import("./desk/DeskStage"), { ssr: false });

/** Four of the pack's patterns play over Make's first words where there is no desk. */
const MAKE_BAND = ["0510", "0513", "0518", "0520"];

const noSubscription = () => () => {};

/** One stop: the opening, a chapter's own page, a step or the end. */
function Stop({ id, on, children }: { id: string; on: boolean; children: ReactNode }) {
  return <section id={id} className={css.stop} data-on={on}>{children}</section>;
}

type ChapterProps = { page: GuidePageId; lang: GuideLang; chapter: PageChapter };

function Step({ page, lang, chapter: { id, label, copy: { num, steps } }, copy, index, on, late }: ChapterProps & {
  copy: StepCopy; index: number; on: boolean; late: boolean;
}) {
  const anchor = `${id}-${index + 1}`;
  const Heading = on ? "h1" : "h3";
  // Coming from another page of the guide, a step's extra is made the first
  // time the step is on: all of them at once was a long frame in the middle
  // of the stage's move. Markup from the server is whole.
  const [met, meet] = useState(on || !late);
  if (on && !met) meet(true);
  const place = `${PAGES[page].text(lang).name} · ${[num, label].filter(Boolean).join(" ")} · ${index + 1}`;
  return (
    <Stop id={anchor} on={on}>
      {page === "make" && <div className={css.kicker}>{copy.kicker}</div>}
      <Heading>{unbroken(copy.title)}</Heading>
      {copy.warn && <Warning>{copy.warn}</Warning>}
      {anchor === "knobs-2" && <OriginControls lang={lang} panel="knobs" />}
      {anchor === "midi-3" && <MidiMap lang={lang} />}
      {anchor === "lab-7" ? <LabTransfer lang={lang} instructions={copy.body} /> : copy.body.map((p, i) => (
        <p key={p} data-model-help={anchor === "knobs-2" && !i ? "" : undefined}>
          {anchor === "browser-3" || anchor === "mic-7" ? <AudioStatus text={p} /> : unbroken(p)}
        </p>
      ))}
      {copy.fix && <Warning>{copy.fix}</Warning>}
      {anchor === "edition-3" && <AudioRoutes lang={lang} />}
      {anchor === "mic-6" && <MappingLink lang={lang} />}
      {id === "lab" && index > 0 && <div className={styles.offDesk}><LabLink lang={lang} /></div>}
      {page === "make" && <DeskCue scene={id} index={index} lang={lang} />}
      {copy.extra && met && <Extras kind={copy.extra} lang={lang} step={index} />}
      {copy.note && (
        <aside className={css.note}>
          <span>{COPY[lang].ui.noteBy}</span>
          {unbroken(copy.note)}
        </aside>
      )}
      <Report lang={lang} anchor={anchor} title={`${place} — ${copy.title}`} where={`${place}/${steps.length} — ${copy.title}`} />
    </Stop>
  );
}

/** A chapter's own page: what it is for, and its steps. `from` is how many steps come before it. */
function Chapter({ page, lang, chapter, from, anchor, late }: ChapterProps & { from: number; anchor: string; late: boolean }) {
  const { id, copy } = chapter;
  const on = anchor === id;
  const Heading = on ? "h1" : "h2";
  return (
    <div data-scene={id}>
      <Stop id={id} on={on}>
        <Heading>{copy.title}</Heading>
        <p>{unbroken(copy.lede)}</p>
        {copy.needs && <a href={copy.needs.href} className={css.needs}>{copy.needs.label}<Icon name="go" size={16} /></a>}
        <nav className={css.outline} aria-label={copy.title}>
          {copy.steps.map((step, i) => (
            <a key={step.title} href={`#${id}-${i + 1}`}><span>{from + i + 1}</span><div>{unbroken(step.title)}</div><Icon name="go" size={16} /></a>
          ))}
        </nav>
      </Stop>
      {copy.steps.map((step, i) => (
        <Step key={step.title} page={page} lang={lang} chapter={chapter} copy={step} index={i} on={anchor === `${id}-${i + 1}`} late={late} />
      ))}
    </div>
  );
}

function Finish({ lang, next, on }: { lang: GuideLang; next: ClosingCopy; on: boolean }) {
  const { report } = COPY[lang].ui;
  const Heading = on ? "h1" : "h2";
  return (
    <Stop id="next" on={on}>
      <Heading>{next.title}</Heading>
      <p>{unbroken(next.lede)}</p>
      {next.groups.map(({ label, items, to }) => {
        if (!to) return <div key={label} className={css.later}><b>{label}</b>{items.join(" · ")}</div>;
        const { name, chapters } = PAGES[to].text(lang);
        // A row a chapter, where the copy names them one by one.
        const each = items.length === chapters.length;
        return (
          <nav key={label} aria-label={label} className={css.play}>
            <GuideLink to={to} lang={lang}>
              <b>{label}{!label.includes(name) && ` · ${name}`}{!each && <small>{items.join(" · ")}</small>}</b>
              <Icon name="forward" />
            </GuideLink>
            {each && items.map((item, i) => (
              <GuideLink key={item} to={to} lang={lang} anchor={`#${chapters[i].id}`}>
                {chapters[i].copy.num && <span>{chapters[i].copy.num}</span>}{item}<Icon name="go" size={16} />
              </GuideLink>
            ))}
          </nav>
        );
      })}
      <p>{next.until}</p>
      <div className={css.links}>
        {next.links.map(({ label, href }) => {
          const to = linkWay(href);
          if (to.way === "guide") return <GuideLink key={href} to={to.page} lang={to.lang}>{label} →</GuideLink>;
          if (to.way === "site") return <Link key={href} href={href}>{label} →</Link>;
          return <a key={href} href={href} target="_blank" rel="noopener noreferrer">{label} ↗</a>;
        })}
      </div>
      <Report lang={lang} title={next.report?.title ?? report.generalTitle} where={next.report?.where ?? report.generalWhere} />
    </Stop>
  );
}

export default function GuideExperience({ lang, page = "play" }: { lang: GuideLang; page?: GuidePageId }) {
  const text = PAGES[page].text(lang);
  const { opening, chapters, next } = text;
  const stops = readingOrder(text);
  const hash = useGuideHash();
  const at = Math.max(0, stops.findIndex((s) => s.anchor === hash.slice(1)));
  const { anchor, scene, index, count, title, kicker, label } = stops[at];
  const prev = stops[at - 1]?.anchor;
  const following = stops[at + 1];
  const chapter = chapters.find((c) => c.id === scene);
  const steps = stops.filter((s) => s.index >= 0 && (page !== "audio" || s.scene === scene));
  const done = steps.filter((s) => stops.indexOf(s) <= at).length;

  const reader = useRef<HTMLElement>(null);
  const status = useSyncExternalStore(stageLoad.subscribe, () => stageStatus(), () => "loading" as const);
  const staged = page !== "make";
  const failed = staged && status === "failed";
  const deskFits = useDeskFits();
  const [map, setMap] = useState(false);
  const [expanded, enlarge] = useState(false);
  const [shown, setShown] = useState(anchor);
  // History navigation can change the step while the dialog is open.
  if (shown !== anchor) {
    setShown(anchor);
    setMap(false);
    enlarge(false);
  }
  if (expanded && failed) enlarge(false);
  const toggle = () => enlarge(!expanded);

  const hydrating = useSyncExternalStore(noSubscription, () => false, () => true);
  const [late] = useState(() => {
    const s = useGuideStore.getState();
    return !hydrating && s.entered && s.page !== page;
  });

  useGuidePage(page, lang);
  useLayoutEffect(() => {
    reader.current!.scrollTop = 0;
    // On a chapter's own page its first step is on stage, not yet begun.
    useGuideStore.getState().setPlace(scene, Math.max(0, index), index >= 0 || !count);
  }, [scene, index, count, page, lang]);
  useStepKeys({ prev, next: following?.anchor, escape: () => enlarge(false) });

  // The copy and the script must agree on how many steps each chapter has
  // (pages.test.ts holds the same line).
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    for (const problem of scriptMismatches(page)) console.warn(`guide: ${problem}`);
  }, [page]);

  return (
    <main lang={lang} className={css.guide} data-page={page} data-expanded={expanded} data-opening={!at} data-failed={failed}>
      <GuideHeader lang={lang} page={page} />
      {staged && (
        <Viewer lang={lang} status={status} name={kicker ?? label} label={kicker ?? (count ? label : "Patternflow v3.9")}
          expanded={expanded} toggle={toggle} />
      )}
      {page === "make" && deskFits && <DeskStage lang={lang} />}
      <div className={css.reader}>
        {chapter && (
          <Progress key={anchor} reader={reader} lang={lang} num={chapter.copy.num} title={chapter.label}
            marks={steps.map((s, i) => ({ id: s.anchor, first: s.index === 0, past: i < done }))}>
            {index < 0 ? stepCount({ ...text, chapters: [chapter] }, lang) : <StepOf lang={lang} at={done} of={steps.length} />}
          </Progress>
        )}
        <article ref={reader} className={css.reading} tabIndex={0} aria-label={title} data-guide-step={anchor}>
          <div>
            <Stop id="top" on={!at}>
              {page === "make" && <div className={styles.offDesk}><LiveThumbs slugs={MAKE_BAND} variant="band" /></div>}
              <div className={css.kicker}>{guideName(lang, page)} <span>/</span> {stepCount(text, lang)}</div>
              {at ? <h2>{opening.title}</h2> : <h1>{opening.title}</h1>}
              {/* (Play's says to turn the knobs.) */}
              <p data-model-help={page === "play" ? "" : undefined}>{unbroken(opening.lede)}</p>
              {page === "play" && <OriginControls lang={lang} panel="opening" />}
              {opening.groups ? (
                <>
                  <div className={css.group}>{opening.groups.first}</div>
                  <Chapters lang={lang} chapters={chapters.filter((c) => c.first)} />
                  <div className={css.group}>{opening.groups.rest}</div>
                  <Chapters lang={lang} chapters={chapters.filter((c) => !c.first)}><MappingLink lang={lang} /></Chapters>
                </>
              ) : <Chapters lang={lang} chapters={chapters} />}
              {page === "make" && <LabPath lang={lang} />}
            </Stop>
            {chapters.map((c, i) => (
              <Chapter key={c.id} page={page} lang={lang} chapter={c} anchor={anchor} late={late}
                from={page === "audio" ? 0 : chapters.slice(0, i).reduce((n, { copy }) => n + copy.steps.length, 0)} />
            ))}
            <Finish lang={lang} next={next} on={anchor === "next"} />
          </div>
        </article>
      </div>
      <div role="status" aria-atomic="true" className={css.announce}>
        {index < 0 ? title : `${done} / ${steps.length} · ${label} · ${title}${caution(lang, chapter?.copy.steps[index].warn)}`}
      </div>
      {at > 0 && <Chapters lang={lang} chapters={chapters} scene={scene} />}
      <GuideControls lang={lang} page={page} open={() => setMap(true)} prev={prev} next={following?.anchor}
        hint={following?.count ? following.kicker ?? following.label : undefined} />
      {map && <StepMap page={page} lang={lang} current={anchor} close={() => setMap(false)} />}
    </main>
  );
}
