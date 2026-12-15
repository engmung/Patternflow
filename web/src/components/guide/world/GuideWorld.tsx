"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Component, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { preload } from "react-dom";
import { hasWebGL } from "@/lib/webgl";
import styles from "../Guide.module.css";
import { useDarkDocument } from "../darkDocument";
import { screenAt } from "../pages";
import { useGuideStore, type GuideScreen } from "../store";
import { loadBench } from "../stage/loadBench";
import { stageSlot } from "../stage/viewport";
import { stageLoad } from "../ui/stageLoad";
import { BUILD_MODELS, DEVICE_MODELS, DRACO_FILES } from "../stage/files";

// The guide's world: one stage for /guide, /guide/build, /guide/play and
// /guide/make, in both languages. app/guide/layout.tsx mounts this once and
// the pages come and go inside it, so moving between them is a scene on the
// same stage and not a page load: the canvas is never taken down, the board,
// the camera and the loaded models carry over.
//
//   <div .world data-screen data-leaving data-going data-foot data-cut>
//     <div .stage>   the room's glow · the canvas (world/WorldStage) · grain
//     {children}     the page: GuideHub or GuideExperience
//
// What is here and what is the page's:
//   - A page says it is on screen with useGuidePage (world/usePage.ts →
//     store.enterPage). The stage plays that page's script from then on.
//   - The stage reads everything else from the store: the hub's pointed-at
//     guide (store.preview), a way out being taken (store.leaving, from
//     world/GuideLink).
//   - The room's light and the canvas's mask are CSS on [data-screen], which
//     is read off the address, so the server's first paint already has them.
//   - Make has a desk instead of the device: the canvas stays mounted but
//     fades and rests (Guide.module.css, GuideCanvas). A reader who arrives
//     on Make never loads the stage at all until they go to a page with it.

// three.js, the models and the simulated board: after the page's words.
const WorldStage = dynamic(() => import("./WorldStage"), { ssr: false });

// A browser that cannot give the stage a WebGL 2 context (turned off, an old
// machine, a blocked GPU) gets the guide without it: the words, the cards and
// the pictures are all there. Asked (lib/webgl) before the stage's chunk is;
// the stage used to be loaded regardless, throw as it made its renderer, and
// leave the page waiting on a canvas that would never draw.

/**
 * The stage is the guide's picture, not the guide. If it throws as it is
 * made or drawn — the context refused after all, a model that did not arrive
 * — it is taken off and the page stays whole: the words, the cards and the
 * figures never depended on it. (Uncaught, the error went up to the site's
 * error screen and took the page with it.) Whoever waits for the stage is
 * told, as where there is no WebGL at all.
 */
class StageGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    stageLoad.set({ failed: true });
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** How long the hub's floor fade stays on the canvas after the hub is left: its ease down off the screen (Guide.module.css), ms. */
const FOOT_LINGER_MS = 1000;
/** A cut (store.requestCut): how long the canvas stays out before it comes back, ms. Its fade out is 0.14 s; the stage jumps at 0.17 s. */
const CUT_MS = 300;
/** A page that was asked for and never came (offline, a failed load): the words come back after this, ms. */
const LEAVE_GIVE_UP_MS = 6000;

export default function GuideWorld({ children }: { children: ReactNode }) {
  const screen = screenAt(usePathname() ?? "")?.page ?? null;
  // An address under /guide that is no page of the guide (the site's own
  // "not found"): no stage, no dark room — the site's page as it is.
  if (!screen) return <>{children}</>;
  return <World screen={screen}>{children}</World>;
}

function World({ screen, children }: { screen: GuideScreen; children: ReactNode }) {
  const page = useGuideStore((s) => s.page);
  const failed = useSyncExternalStore(stageLoad.subscribe, () => stageLoad.get().failed, () => false);
  const entered = useGuideStore((s) => s.entered);
  const leaving = useGuideStore((s) => s.leaving);
  const hubTop = useGuideStore((s) => s.hubTop);
  const slotLang = useGuideStore((s) => s.entered && stageSlot(s) ? s.lang : null);
  const canvas = useRef<HTMLDivElement>(null);

  // Build and the phone layouts of Play and Audio leave a rectangle for
  // the device. The reader can scroll the words without moving the canvas.
  useLayoutEffect(() => {
    if (screen !== page || !slotLang) return;
    const box = canvas.current;
    const world = box?.closest("[data-guide-world]");
    if (!box || !world) return;
    const selector = page === "build" ? "[data-build-stage]" : "[data-guide-stage]";
    let slot = world.querySelector<HTMLElement>(selector);
    const fit = () => {
      if (!slot) return;
      const { left, top, width, height } = slot.getBoundingClientRect();
      if (!width || !height) return;
      Object.assign(box.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
      const counter = world.querySelector<HTMLElement>("[data-preloader]");
      counter?.style.setProperty("--at-x", `${left + width / 2}px`);
      counter?.style.setProperty("--at-y", `${top + height / 2}px`);
      counter?.style.setProperty("--slot-width", `${width}px`);
      counter?.style.setProperty("--slot-height", `${height}px`);
    };
    const size = new ResizeObserver(fit);
    const expanded = new MutationObserver(fit);
    const attach = () => {
      if (!slot) return;
      size.observe(slot);
      expanded.observe(slot, { attributes: true, attributeFilter: ["data-expanded"] });
      fit();
    };
    // On a direct visit the phone layout can mount after the world.
    const pending = new MutationObserver(() => {
      slot = world.querySelector<HTMLElement>(selector);
      if (slot) {
        pending.disconnect();
        attach();
      }
    });
    if (slot) attach();
    else pending.observe(world, { childList: true, subtree: true });
    const stop = useGuideStore.subscribe((s, before) => {
      if (s.scene !== before.scene || s.step !== before.step) fit();
    });
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", fit, { passive: true });
    return () => {
      stop();
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", fit);
      pending.disconnect();
      expanded.disconnect();
      size.disconnect();
      Object.assign(box.style, { left: "", top: "", width: "", height: "" });
      const counter = world.querySelector<HTMLElement>("[data-preloader]");
      counter?.style.removeProperty("--at-x");
      counter?.style.removeProperty("--at-y");
      counter?.style.removeProperty("--slot-width");
      counter?.style.removeProperty("--slot-height");
    };
  }, [screen, page, slotLang]);

  // The stage loads the first time a page with the device is on screen, and stays.
  const [staged, setStaged] = useState(false);
  if (!staged && entered && page !== "make" && hasWebGL()) setStaged(true);
  // The stage's models, and the decoder they are packed for, start down with
  // its code, not after it. They were asked for only once three.js had
  // arrived and run (the decoder once the first model was in), and on a slow
  // line that is seconds. The stage fetches them the same way later (same
  // address, CORS, no credentials of another site's) and the browser hands
  // it these.
  useEffect(() => {
    if (!staged) return;
    for (const url of [...DEVICE_MODELS, ...DRACO_FILES]) preload(url, { as: "fetch", crossOrigin: "anonymous" });
  }, [staged]);
  // On a phone the opening uses the hub's exploded device alone. Start
  // the print plates and split case with the first visit to a step.
  const bench = useGuideStore((s) => s.page === "build" && (!s.narrow || s.scene !== "opening"));
  useEffect(() => {
    if (!staged || !bench || failed) return;
    for (const url of BUILD_MODELS) preload(url, { as: "fetch", crossOrigin: "anonymous" });
    void loadBench().catch(() => stageLoad.set({ failed: true }));
  }, [staged, bench, failed]);
  // No stage is coming: whoever waits for it (the first visit's counter) is told.
  useEffect(() => {
    if (entered && page !== "make" && !hasWebGL()) stageLoad.set({ failed: true });
  }, [entered, page]);

  // The hub's floor fade: on with the hub, and until its ease away has run.
  const [foot, setFoot] = useState(screen === "hub");
  if (screen === "hub" && !foot) setFoot(true);
  useEffect(() => {
    if (screen === "hub" || !foot) return;
    const timer = window.setTimeout(() => setFoot(false), FOOT_LINGER_MS);
    return () => window.clearTimeout(timer);
  }, [screen, foot]);

  // A cut: the canvas dips to dark while the stage jumps, and comes back.
  const cut = useGuideStore((s) => s.cut);
  const [cutShown, setCutShown] = useState(cut);
  useEffect(() => {
    if (cut === cutShown) return;
    const timer = window.setTimeout(() => setCutShown(cut), CUT_MS);
    return () => window.clearTimeout(timer);
  }, [cut, cutShown]);

  // The document goes dark while the guide is open (darkDocument.ts).
  useDarkDocument();

  // Decide before the first model preloads.
  useLayoutEffect(() => {
    const onResize = () => useGuideStore.getState().setNarrow(window.innerWidth < 900);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // The words left for a page that never arrived: back they come.
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => useGuideStore.getState().leaveFor(null), LEAVE_GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  // Out of the guide altogether: the next visit starts from nothing.
  useEffect(
    () => () => {
      stageLoad.set({ failed: false });
      useGuideStore.setState({ entered: false, preview: null, leaving: null, buildLive: false });
    },
    [],
  );

  return (
    <div
      className={styles.world}
      data-guide-world=""
      data-screen={screen}
      data-failed={failed || undefined}
      data-leaving={leaving ? "1" : undefined}
      data-going={leaving ?? undefined}
      data-foot={foot ? "1" : undefined}
      data-cut={cut !== cutShown ? "1" : undefined}
    >
      <div className={styles.stage} aria-hidden="true" style={hubTop > 0 ? ({ "--hub-top": `${hubTop}px` } as CSSProperties) : undefined}>
        <div className={styles.stageGlow} />
        <div className={styles.hubGlow} />
        <div ref={canvas} className={styles.canvasBox}>
          {staged && !failed && (
            <StageGuard>
              <WorldStage />
            </StageGuard>
          )}
        </div>
        <div className={styles.grain} />
      </div>
      {children}
    </div>
  );
}
