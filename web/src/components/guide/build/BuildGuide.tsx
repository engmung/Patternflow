"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { COPY } from "../copy";
import { BUILD_COPY, BUILD_GUIDE_MD } from "../copy/build";
import { PAGES } from "../pages";
import { beatIndex, beatSeconds } from "../stage/build/beats";
import { detailFor } from "../stage/build/details";
import { setBuildApart } from "../stage/explodeParts";
import { useGuideStore, type GuideLang } from "../store";
import { caution, GuideControls, GuideHeader, StepMap, useGuideHash } from "../ui/GuideNavigation";
import { Chapters, guideName, Progress, Report, stageStatus, StepOf, Viewer, Warning } from "../ui/GuideShell";
import { stageLoad } from "../ui/stageLoad";
import { useStepKeys } from "../ui/useStepKeys";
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
    steps: "steps", apart: "Take apart", whole: "Put together", written: "Written build guide",
  },
  ko: {
    steps: "단계", apart: "분해해 보기", whole: "조립해 보기", written: "글로 보는 조립 가이드",
  },
};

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

function BuildReport({ lang, step }: { lang: GuideLang; step?: BuildStep }) {
  const { name, next } = BUILD_COPY[lang];
  const { report } = COPY[lang].ui;
  const prefix = step && `${name} · ${step.chapter.num} ${step.shortTitle} · ${step.index + 1}`;
  const title = step ? `${prefix} · ${step.text.title}` : next.report?.title ?? report.generalTitle;
  const where = step ? `${prefix}/${step.chapter.steps.length} · ${step.text.title}` : next.report?.where ?? report.generalWhere;
  return <Report lang={lang} title={title} where={where} anchor={step?.anchor} />;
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
      <BuildReport lang={lang} />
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
      {text.warn && <Warning>{text.warn}</Warning>}
      {text.body.map((p) => <p key={p}>{p}</p>)}
      {text.extra && <BuildCards card={text.extra.slice(6) as BuildCard} lang={lang} step={index} />}
      <BuildReport lang={lang} step={step} />
    </>
  );
}

export default function BuildGuide({ lang }: { lang: GuideLang }) {
  const steps = stepsByLang[lang];
  const { opening, next } = BUILD_COPY[lang];
  const { chapters } = PAGES.build.text(lang);
  const words = labels[lang];
  const guide = guideName(lang, "build");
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
  const toggle = () => enlarge(!expanded);

  useGuidePage("build", lang);
  useBuildPartNames(lang);
  useLayoutEffect(() => {
    useGuideStore.getState().setPlace(step?.scene ?? (end ? "next" : "opening"), step?.index ?? 0);
  }, [step, end]);

  useStepKeys({ prev: at ? prev : undefined, next: end ? undefined : forward, escape: () => enlarge(false) });

  return (
    <main lang={lang} className={css.guide} data-page="build" data-expanded={expanded} data-opening={!at} data-failed={status === "failed"}>
      <GuideHeader lang={lang} page="build" />
      <noscript className={css.noScript}>
        <a href={BUILD_GUIDE_MD}>{words.written} ↗</a>
      </noscript>
      <Viewer lang={lang} status={status} name={step?.text.kicker ?? guide} label={step?.text.kicker ?? "Patternflow v3.9"}
        expanded={expanded} toggle={toggle} help={<a href={BUILD_GUIDE_MD} target="_blank" rel="noopener noreferrer">{words.written} ↗</a>}>
        {!end && <AssemblyView key={step?.anchor} step={step} lang={lang} />}
      </Viewer>
      <div className={css.reader}>
        {step && (
          <Progress key={`progress-${anchor}`} reader={reader} lang={lang} num={step.chapter.num} title={step.chapter.title}
            marks={steps.map((s, i) => ({ id: s.anchor, first: s.index === 0, past: i < at }))}>
            <StepOf lang={lang} at={at} of={steps.length} />
          </Progress>
        )}
        <article key={anchor} ref={reader} className={css.reading} tabIndex={0} aria-label={step?.text.title ?? guide} data-build-step={anchor}>
          <div>
            {step ? <Instructions lang={lang} step={step} /> : end ? <Finish lang={lang} /> : (
              <>
                <div className={css.kicker}>{guide} <span>/</span> {steps.length}{lang === "en" && " "}{words.steps}</div>
                <h1>{opening.title}</h1>
                <p>{opening.lede}</p>
                <Chapters lang={lang} chapters={chapters} />
              </>
            )}
          </div>
        </article>
      </div>
      <div role="status" aria-atomic="true" className={css.announce}>
        {step ? `${at} / ${steps.length} · ${step.chapter.title} · ${step.text.title}${caution(lang, step.text.warn)}` : end ? next.title : opening.title}
      </div>
      {at > 0 && <Chapters lang={lang} chapters={chapters} scene={step?.scene} />}
      <GuideControls lang={lang} page="build" open={() => setMap(true)}
        prev={at ? prev : undefined} next={end ? undefined : forward}
        hint={following && (following.index ? following.text.kicker : following.shortTitle)} />
      {map && <StepMap page="build" lang={lang} current={anchor} close={() => setMap(false)} />}
    </main>
  );
}
