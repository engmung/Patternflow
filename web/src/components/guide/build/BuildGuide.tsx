"use client";

import { caution, GuideControls, GuideHeader, StepMap, useGuideHash } from "../ui/GuideNavigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { COPY } from "../copy";
import { BUILD_COPY, BUILD_GUIDE_MD } from "../copy/build";
import { PAGES } from "../pages";
import { hereFor, reportUrl } from "../report";
import { beatIndex, beatSeconds } from "../stage/build/beats";
import { detailFor } from "../stage/build/details";
import { setBuildApart } from "../stage/explodeParts";
import { useGuideStore, type GuideLang } from "../store";
import { stageLoad } from "../ui/stageLoad";
import { busy } from "../ui/useStepKeys";
import GuideLink from "../world/GuideLink";
import { useGuidePage } from "../world/usePage";
import BuildCards, { useBuildPartNames } from "./BuildCards";
import Icon from "./BuildIcon";
import type { BuildCard } from "./cards";
import { buildSteps, position, type BuildStep } from "./steps";
import css from "./BuildGuide.module.css";

const stepsByLang = { en: buildSteps(BUILD_COPY.en), ko: buildSteps(BUILD_COPY.ko) };

const labels = {
  en: {
    guide: "Build guide", steps: "steps",
    more: "Read more", top: "Back to instructions", pins: "Pins",
    expand: "Enlarge 3D view", fit: "Show instructions", apart: "Take apart", whole: "Put together",
    loading: "Loading 3D parts", unavailable: "3D unavailable", written: "Written build guide",
  },
  ko: {
    guide: "조립 가이드", steps: "단계",
    more: "설명 더 보기", top: "설명 처음으로", pins: "단자",
    expand: "3D 크게 보기", fit: "설명 보기", apart: "분해해 보기", whole: "조립해 보기",
    loading: "3D 부품을 불러오는 중", unavailable: "3D를 불러오지 못했어요", written: "글로 보는 조립 가이드",
  },
};

function stageStatus(bench: boolean) {
  const { failed, ready, benchReady } = stageLoad.get();
  if (failed) return "failed";
  return ready && (!bench || benchReady) ? "ready" : "loading";
}

function AssemblyView({ lang, step }: { lang: GuideLang; step?: BuildStep }) {
  const words = labels[lang];
  const reduced = useReducedMotion();
  const detail = useGuideStore((s) => s.buildDetail);
  const [choice, choose] = useState<boolean | null>(null);
  const apart = choice ?? !reduced;
  useLayoutEffect(() => {
    setBuildApart(choice);
    return () => setBuildApart(null);
  }, [choice]);

  if (!step) {
    return (
      <button type="button" onClick={() => choose(!apart)}>
        <Icon name={apart ? "cube" : "layers"} size={18} />{apart ? words.whole : words.apart}
      </button>
    );
  }
  const views = detailFor(step.anchor);
  const replay = COPY[lang].ui.replay;
  return (
    <>
      {views && (
        <button type="button" className={css.switchView}
          onClick={() => useGuideStore.setState({ buildDetail: !detail })}>
          <Icon name="layers" size={17} />{views[lang][detail ? 1 : 0]}
        </button>
      )}
      {!reduced && beatSeconds(beatIndex(step.anchor)) >= 2.5 && (
        <button type="button" aria-label={replay} title={replay} onClick={() => useGuideStore.getState().replayStep()}>
          <Icon name="replay" size={18} /><span className={css.replay}>{replay}</span>
        </button>
      )}
    </>
  );
}

function Viewer({ lang, step, end, expanded, toggle, status }: {
  lang: GuideLang; step?: BuildStep; end: boolean; expanded: boolean;
  toggle: () => void; status: ReturnType<typeof stageStatus>;
}) {
  const words = labels[lang];
  const title = expanded ? words.fit : words.expand;
  if (status === "failed") {
    return (
      <div className={css.fallback} role="status">
        {words.unavailable}
        <a href={BUILD_GUIDE_MD} target="_blank" rel="noopener noreferrer">{words.written} ↗</a>
      </div>
    );
  }
  return (
    <section className={css.viewer} aria-label={step?.text.kicker ?? words.guide}>
      <div className={css.slot} data-build-stage="" data-expanded={expanded}>
        {status === "loading" && (
          <div role="status" className={css.status}>
            <Icon name="layers" size={32} />{words.loading}
          </div>
        )}
      </div>
      <div className={css.tools}>
        <span><Icon name="cube" size={18} />{step?.text.kicker ?? "Patternflow v3.9"}</span>
        {!end && status === "ready" && <AssemblyView key={step?.anchor} step={step} lang={lang} />}
        <button type="button" onClick={toggle} aria-label={title} title={title} aria-pressed={expanded}>
          <Icon name={expanded ? "fit" : "expand"} />
        </button>
      </div>
    </section>
  );
}

function Chapters({ lang, scene }: { lang: GuideLang; scene?: string }) {
  const { opening, chapters } = BUILD_COPY[lang];
  return (
    <nav className={css.chapters} aria-label={COPY[lang].ui.chapters}>
      {chapters.map(({ id, copy }, i) => (
        <a key={id} href={`#${id}`} aria-current={scene === id ? "step" : undefined}>
          <span>{copy.num}</span>{opening.chapters[i]}<Icon name="go" size={16} />
        </a>
      ))}
    </nav>
  );
}

function Report({ lang, step }: { lang: GuideLang; step?: BuildStep }) {
  const { name, next } = BUILD_COPY[lang];
  const { report } = COPY[lang].ui;
  const prefix = step && `${name} · ${step.chapter.num} ${step.shortTitle} · ${step.index + 1}`;
  const title = step ? `${prefix} · ${step.text.title}` : next.report?.title ?? report.generalTitle;
  const where = step ? `${prefix}/${step.chapter.steps.length} · ${step.text.title}` : next.report?.where ?? report.generalWhere;
  return (
    <a href={reportUrl(title, where)} className={css.report} target="_blank" rel="noopener noreferrer" title={report.hint}
      onClick={(e) => { e.currentTarget.href = reportUrl(title, where, hereFor(step?.anchor)); }}>
      {step ? report.step : report.general} ↗
    </a>
  );
}

function Finish({ lang }: { lang: GuideLang }) {
  const { next } = BUILD_COPY[lang];
  const play = PAGES.play.text(lang);
  const chapters = play.chapters.filter((c) => c.id !== "flash");
  return (
    <>
      <h1>{next.title}</h1>
      <p>{next.lede}</p>
      {next.groups.map(({ label, items, to }) => to && (
        <nav key={label} aria-label={label} className={css.play}>
          <GuideLink to={to} lang={lang}>
            {label} · {play.name}<Icon name="forward" />
          </GuideLink>
          {items.map((item, i) => (
            <GuideLink key={item} to={to} lang={lang} anchor={`#${chapters[i].id}`}>
              <span>{chapters[i].copy.num}</span>{item}<Icon name="go" size={16} />
            </GuideLink>
          ))}
        </nav>
      ))}
      <p>{next.until}</p>
      <div className={css.links}>
        {next.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>)}
      </div>
      <Report lang={lang} />
    </>
  );
}

function Instructions({ step, lang }: { step: BuildStep; lang: GuideLang }) {
  const { text, index } = step;
  return (
    <>
      {step.scene === "solder" && (
        <nav className={css.parts} aria-label={step.chapter.title}>
          {BUILD_COPY[lang].cards.order.steps.map((name, i) =>
            <a key={name} href={`#solder-${i + 1}`} aria-current={i === index ? "step" : undefined}>{name}</a>
          )}
        </nav>
      )}
      <h1>{text.title}</h1>
      {text.warn && <aside className={css.warning}><Icon name="warning" />{text.warn}</aside>}
      {text.body.map((p) => <p key={p}>{p}</p>)}
      {text.extra && <BuildCards card={text.extra.slice(6) as BuildCard} lang={lang} step={index} />}
      <Report lang={lang} step={step} />
    </>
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

function Progress({ step, at, lang, reader }: {
  step: BuildStep; at: number; lang: GuideLang; reader: RefObject<HTMLElement | null>;
}) {
  const steps = stepsByLang[lang];
  return (
    <div className={css.progress}>
      <div>
        <h2><span>{step.chapter.num}</span>{step.chapter.title}</h2>
        <span>{lang === "en" && "Step "}<b>{at}</b> / {steps.length}{lang === "ko" && " 단계"}</span>
        <ReadMore reader={reader} lang={lang} />
      </div>
      <div aria-hidden="true" className={css.meter}>
        {steps.map((s, i) => <i key={s.anchor} data-first={s.index === 0} data-past={i < at} />)}
      </div>
    </div>
  );
}

export default function BuildGuide({ lang }: { lang: GuideLang }) {
  const steps = stepsByLang[lang];
  const { opening, next } = BUILD_COPY[lang];
  const words = labels[lang];
  const hash = useGuideHash();
  const at = position(steps, hash);
  const step = steps[at - 1];
  const end = at > steps.length;
  const anchor = step?.anchor ?? (end ? "next" : "top");
  const prev = steps[at - 2]?.anchor ?? "top";
  const following = steps[at];
  const forward = following?.anchor ?? "next";
  const reader = useRef<HTMLElement>(null);
  const status = useSyncExternalStore(stageLoad.subscribe, () => stageStatus(at > 0), () => "loading" as const);
  const [map, setMap] = useState(false);
  const [expanded, enlarge] = useState(false);
  const [shown, setShown] = useState(anchor);
  // History navigation can change the step while the dialog is open.
  if (shown !== anchor) {
    setShown(anchor);
    setMap(false);
    enlarge(false);
  }
  if (expanded && status === "failed") enlarge(false);

  useGuidePage("build", lang);
  useBuildPartNames(lang);
  useLayoutEffect(() => {
    useGuideStore.getState().setScroll(step?.scene ?? (end ? "next" : "opening"),
      step ? (step.index + 1) / step.chapter.steps.length : 0, step?.index ?? 0, true);
  }, [step, end]);

  useEffect(() => {
    function move(e: KeyboardEvent) {
      if (map || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || busy(e.target) || busy(document.activeElement)) return;
      if (e.key === "Escape") enlarge(false);
      const right = e.key === "ArrowRight" || e.key.toLowerCase() === "j";
      const left = e.key === "ArrowLeft" || e.key.toLowerCase() === "k";
      if ((right && !end) || (left && at > 0)) {
        e.preventDefault();
        location.hash = right ? forward : prev;
      }
    }
    window.addEventListener("keydown", move);
    return () => window.removeEventListener("keydown", move);
  }, [at, end, forward, prev, map]);

  return (
    <main lang={lang} className={css.guide} data-page="build" data-expanded={expanded} data-opening={!at} data-failed={status === "failed"}>
      <GuideHeader lang={lang} page="build" />
      <noscript className={css.noScript}>
        <a href={BUILD_GUIDE_MD}>{words.written} ↗</a>
      </noscript>
      <Viewer lang={lang} status={status} step={step} end={end} expanded={expanded} toggle={() => enlarge(!expanded)} />
      <div className={css.reader}>
        {step && <Progress key={`progress-${anchor}`} reader={reader} lang={lang} step={step} at={at} />}
        <article key={anchor} ref={reader} className={css.reading} tabIndex={0} aria-label={step?.text.title ?? words.guide} data-build-step={anchor}>
          <div>
            {step ? <Instructions lang={lang} step={step} /> : end ? <Finish lang={lang} /> : (
              <>
                <div className={css.kicker}>{words.guide} <span>/</span> {steps.length}{lang === "en" && " "}{words.steps}</div>
                <h1>{opening.title}</h1>
                <p>{opening.lede}</p>
                <Chapters lang={lang} />
              </>
            )}
          </div>
        </article>
      </div>
      <div role="status" aria-atomic="true" className={css.announce}>
        {step ? `${at} / ${steps.length} · ${step.chapter.title} · ${step.text.title}${caution(lang, step.text.warn)}` : end ? next.title : opening.title}
      </div>
      {at > 0 && <Chapters lang={lang} scene={step?.scene} />}
      <GuideControls lang={lang} page="build" open={() => setMap(true)}
        prev={at ? prev : undefined} next={end ? undefined : forward}
        hint={following && (following.index ? following.text.kicker : following.shortTitle)} />
      {map && <StepMap page="build" lang={lang} current={anchor} close={() => setMap(false)} />}
    </main>
  );
}
