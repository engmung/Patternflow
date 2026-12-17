"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore, type FocusEvent, type PointerEvent } from "react";
import styles from "./Build.module.css";
import { BUILD_COPY, type BuildLink } from "../copy/build";
import type { GuideLang } from "../store";
import { BOM_URL, PANEL_PART, bomKey, dashed, times, type BomRow } from "./bom";
import { useBom } from "./BomContext";
import { CHECK_CARDS, LINK_CARDS, type BuildCard, type CheckCard, type LinkCard } from "./cards";
import { cardTouch, nameParts, stageTouch, subscribeTouch, touchFromCard } from "../stage/build/touchState";

// The cards inside the Build guide's steps (a step's `extra`, "build:<card>",
// copy/build.ts): the parts list — the BOM file itself, read when the page
// was built, shown a line at a time — what else is on the bench, which case file to print, the
// soldering video, the two screw terminals' polarity, the knobs to tick off,
// and the way to the Play guide for the firmware. Every word is in
// copy/build.ts `cards`.

// ── links ───────────────────────────────────────────────────────────────────

function Links({ links }: { links: BuildLink[] }) {
  return (
    <div className={styles.links}>
      {links.map((l) =>
        l.href.startsWith("/") ? (
          <Link key={l.href} href={l.href} className={styles.link}>
            {l.label}
            <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <a key={l.href} href={l.href} className={styles.link} target="_blank" rel="noopener noreferrer">
            {l.label}
            <span aria-hidden="true">↗</span>
          </a>
        ),
      )}
    </div>
  );
}

// ── ticks, kept in this browser ─────────────────────────────────────────────

// A checklist's ticks live in memory and, where the browser allows it, in
// localStorage — so they survive a reload, and a private window or blocked
// storage only loses that. Read through useSyncExternalStore: the server
// (and the first paint) has no ticks.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function readTicks(key: string): string {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeTicks(key: string, value: string) {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage off: the memory copy is enough for this visit.
  }
  listeners.forEach((l) => l());
}

function subscribeTicks(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function useTicks(key: string): [Set<number>, (i: number) => void] {
  const raw = useSyncExternalStore(
    subscribeTicks,
    () => readTicks(key),
    () => "",
  );
  const ticks = new Set(
    raw
      .split(",")
      .filter(Boolean)
      .map(Number)
      .filter((n) => Number.isInteger(n)),
  );
  const toggle = (i: number) => {
    const next = new Set(ticks);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    writeTicks(
      key,
      [...next].sort((a, b) => a - b).join(","),
    );
  };
  return [ticks, toggle];
}

function Checklist({ id, items }: { id: string; items: { label: string; aside?: React.ReactNode }[] }) {
  const [ticks, toggle] = useTicks(`pf.guide.build.${id}`);
  return (
    <ul className={styles.checks}>
      {items.map((item, i) => (
        <li key={item.label} data-done={ticks.has(i) ? "1" : "0"}>
          <label>
            <input type="checkbox" checked={ticks.has(i)} onChange={() => toggle(i)} />
            <span className={styles.box} aria-hidden="true" />
            <span>{item.label}</span>
          </label>
          {item.aside}
        </li>
      ))}
    </ul>
  );
}

// ── the parts list ──────────────────────────────────────────────────────────

// A list to scan, not to study: per line the quantity, the part, its
// reference on the board and a few words. What a line is ordered by — its
// spec and part number, straight from the file — and any alternate are behind
// it, one tap away (a <details>, so it works without script and from the
// keyboard; the lines of a card share a name, so opening one shuts the last
// and the card only ever grows by one line's details). The file's long notes
// are not on the page: the card links the file and BUILD_GUIDE §1.
//
// One line is not folded away: the LED panel. It is bought by its listing,
// and it is the part that goes wrong — so its line carries the listing
// BUILD_GUIDE §1 recommends and the way to docs/panel-compatibility.md.
//
// A tap on a line lights its part on the bench. Pointing at a part on the
// bench lights its line here (stage/build/touchState.ts).

/** What a line's part is called beside it on the stage: its reference and its name, as the line has them. */
function stageName(r: BomRow, name: string): string {
  return r.ref === "-" ? name : `${dashed(r.ref.replace(" (sockets)", ""))} · ${name}`;
}

/** Keep the names on stage even when a link skips the parts list. */
export function useBuildPartNames(lang: GuideLang) {
  const rows = useBom();
  const names = BUILD_COPY[lang].cards.bom.names;
  useEffect(() => {
    if (rows) nameParts(Object.fromEntries(rows.map((r) => [bomKey(r), stageName(r, names?.[bomKey(r)] ?? r.part)])));
  }, [names, rows]);
}

function usePartTouch(key: string) {
  const lit = useSyncExternalStore(
    subscribeTouch,
    () => stageTouch() === key || cardTouch() === key,
    () => false,
  );
  const away = () => {
    if (cardTouch() === key) touchFromCard(null);
  };
  return {
    "data-lit": lit ? "1" : undefined,
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "mouse") touchFromCard(key);
    },
    // A finger leaves the screen on every tap. Keep its part lit.
    onPointerUp: (e: PointerEvent) => {
      if (e.pointerType !== "mouse") touchFromCard(key);
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === "mouse") away();
    },
    onFocus: () => touchFromCard(key),
    onBlur: (e: FocusEvent) => {
      // (Not while the keyboard only moves on inside the same line.)
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) away();
    },
  };
}

function BomLine({ row: r, lang }: { row: BomRow; lang: GuideLang }) {
  const words = BUILD_COPY[lang].cards.bom;
  const key = bomKey(r);
  const name = words.names?.[key] ?? r.part;
  const isPanel = r.part === PANEL_PART;
  // What to order it by: the part number, where it has one.
  const mpn = r.mpn && r.mpn !== "-" && r.mpn !== "generic" ? r.mpn : null;
  const more = words.more[key];
  const touch = usePartTouch(key);
  const head = (
    <>
      <span className={styles.bomQty}>×{dashed(r.qty)}</span>
      <span className={styles.bomPart}>{name}</span>
      {r.ref !== "-" && <span className={styles.bomRef}>{dashed(r.ref.replace(" (sockets)", ""))}</span>}
      <span className={styles.bomTip}>{isPanel ? times(r.spec) : words.tips[key]}</span>
    </>
  );

  if (isPanel) {
    const { listing, other, note } = words.panel;
    return (
      <li className={styles.bomRow} {...touch}>
        <div className={styles.bomHead}>{head}</div>
        <div className={styles.bomPanel}>
          <div className={styles.links}>
            {/* The listing is an affiliate link (BUILD_GUIDE §1 says so, and so does the note under it). */}
            <a href={listing.href} className={`${styles.link} ${styles.linkFirst}`} target="_blank" rel="sponsored noopener noreferrer">
              {listing.label}
              <span aria-hidden="true">↗</span>
            </a>
            <a href={other.href} className={styles.link} target="_blank" rel="noopener noreferrer">
              {other.label}
              <span aria-hidden="true">↗</span>
            </a>
          </div>
          <p className={styles.bomNote}>{note}</p>
        </div>
      </li>
    );
  }

  return (
    <li className={styles.bomRow} {...touch}>
      <details className={styles.bomFold} name={`pf-build-bom-${r.category}`}>
        <summary className={styles.bomHead}>
          {head}
          <span className={styles.bomChev} aria-hidden="true" />
        </summary>
        <div className={styles.bomMore}>
          <dl>
            {name !== r.part && (
              <div>
                <dt>{words.labels.name}</dt>
                <dd>{r.part}</dd>
              </div>
            )}
            <div>
              <dt>{words.labels.spec}</dt>
              <dd>{times(r.spec)}</dd>
            </div>
            {mpn && (
              <div>
                <dt>{words.labels.mpn}</dt>
                <dd>
                  <code>{mpn}</code>
                  {r.manufacturer && r.manufacturer !== "-" && <> · {r.manufacturer}</>}
                </dd>
              </div>
            )}
          </dl>
          {more && <p>{more}</p>}
        </div>
      </details>
    </li>
  );
}

function BomList({ category, lang }: { category: BomRow["category"]; lang: GuideLang }) {
  const words = BUILD_COPY[lang].cards.bom;
  const rows = useBom()?.filter((r) => r.category === category);
  const links = [{ label: words.source, href: BOM_URL }, words.guide];
  useEffect(() => () => touchFromCard(null), [category]);
  if (!rows) {
    return (
      <div className={styles.extra}>
        <p className={styles.caption}>{words.missing}</p>
        <Links links={links} />
      </div>
    );
  }
  return (
    <div className={styles.extra}>
      <ul className={styles.bom} data-category={category}>
        {rows.map((r) => (
          <BomLine key={bomKey(r)} row={r} lang={lang} />
        ))}
      </ul>
      <Links links={links} />
    </div>
  );
}

// ── the bench ───────────────────────────────────────────────────────────────

function Tools({ lang }: { lang: GuideLang }) {
  const words = BUILD_COPY[lang].cards.tools;
  return (
    <div className={styles.extra}>
      <Checklist
        id="tools"
        items={words.items.map((t) => ({
          label: t.label,
          aside: (
            <a className={styles.where} href={t.href} target="_blank" rel="noopener noreferrer">
              {t.where}
            </a>
          ),
        }))}
      />
      <p className={styles.kept}>{words.kept}</p>
    </div>
  );
}

function Figures({ lang }: { lang: GuideLang }) {
  return (
    <dl className={`${styles.extra} ${styles.figures}`}>
      {BUILD_COPY[lang].cards.figures.map((f) => (
        <div key={f.value}>
          <dt>{f.value}</dt>
          <dd>{f.label}</dd>
        </div>
      ))}
    </dl>
  );
}

// ── the case ────────────────────────────────────────────────────────────────

function CaseFiles({ lang }: { lang: GuideLang }) {
  const words = BUILD_COPY[lang].cards.caseFiles;
  return (
    <div className={styles.extra}>
      <ul className={styles.files}>
        {words.rows.map((r) => (
          <li key={r.file}>
            <a className={styles.fileLink} href={r.href} target="_blank" rel="noopener noreferrer">
              <span className={styles.fileBed}>
                {r.bed}
                <span aria-hidden="true">↗</span>
              </span>
              <span className={styles.fileName}>{r.file}</span>
              <span className={styles.fileNote}>{r.note}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className={styles.caption}>{words.settingsLabel}</p>
      <ul className={styles.chips}>
        {words.settings.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <Links links={words.links} />
    </div>
  );
}

// ── soldering ───────────────────────────────────────────────────────────────

function SolderVideo({ lang }: { lang: GuideLang }) {
  const words = BUILD_COPY[lang].cards.order;
  return (
    <div className={styles.extra}>
      <Links links={[words.video]} />
      <p className={styles.kept}>{words.skip}</p>
    </div>
  );
}

// ── the two screw terminals ─────────────────────────────────────────────────

// The board's bottom edge, drawn in KiCad's own millimetres (the v3.9 board's
// F side, hardware/pcb/kicad/patternflow.kicad_pcb): J4 at x 66.63/71.63 —
// GND, then +5 V — and J3, turned half round, at 111.5/116.5 — +5 V, then
// GND. Seen from the printed side with the encoders up, that is the view
// through the open back of the case, and the two are mirror images.
//
// Turned half round, J3 is J4 upside down as well: a terminal's wires go in
// on one side (the footprint's +y), and its "+5v" is printed at that edge.
// So J4's wires leave toward the board's bottom edge with its +5v under it
// (gr_text at y 154.69), and J3's leave up the board, toward the panel's
// cable, with its +5v over it (y 150.37). The stage runs them the same way
// (stage/build/BuildStage.tsx J4_ENTRY, J3_ENTRY); a drawing that sent both
// out of the bottom showed J3's the wrong way beside it. The marks are drawn
// beside their wire, not under it, and larger than the board prints them.
const J4 = { gnd: 66.63, plus: 71.63, y: 150.11, body: [64.13, 146.6, 10, 7.4] as const };
const J3 = { plus: 111.5, gnd: 116.5, y: 153.53, body: [109.0, 149.8, 10, 7.4] as const };
/** Where a wire that leaves up the board fades out, and one that leaves down it ends (past the edge). */
const WIRE_UP = 131.5;
const WIRE_DOWN = 161.8;
const C11 = { x: 69.21, y: 138.68, plusX: 71.71 };
const SOCKETS = [78.75, 104.15];
const BOARD = { x0: 60.5, x1: 122.5, y1: 159.5 };

function Screw({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={1.7} className={styles.screw} />
      <line x1={x - 1.1} y1={y + 0.5} x2={x + 1.1} y2={y - 0.5} className={styles.slot} />
    </g>
  );
}

/** A wire out of a terminal: down past the board's edge (J4's), or up the board, fading out (J3's). */
function Wire({ x, from, up, color }: { x: number; from: number; up?: boolean; color: "red" | "black" }) {
  if (up) {
    // A gradient along the wire (a class's stroke would override it).
    return (
      <g className={styles.wireUp}>
        {color === "black" && <line x1={x} y1={from} x2={x} y2={WIRE_UP} stroke="url(#pf-build-wire-halo)" strokeWidth={1.6} />}
        <line x1={x} y1={from} x2={x} y2={WIRE_UP} stroke={`url(#pf-build-wire-${color})`} strokeWidth={1.1} />
      </g>
    );
  }
  return (
    <g>
      {color === "black" && <line x1={x} y1={from} x2={x} y2={WIRE_DOWN} className={styles.wireHalo} />}
      <line x1={x} y1={from} x2={x} y2={WIRE_DOWN} className={color === "red" ? styles.wireRed : styles.wireBlack} />
    </g>
  );
}

function WireFade({ id, color, opacity = 1 }: { id: string; color: string; opacity?: number }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={WIRE_UP} x2={0} y2={WIRE_UP + 9}>
      <stop offset="0" stopColor={color} stopOpacity="0" />
      <stop offset="1" stopColor={color} stopOpacity={opacity} />
    </linearGradient>
  );
}

function Terminals({ lang, lit }: { lang: GuideLang; lit: "j4" | "j3" }) {
  const words = BUILD_COPY[lang].cards.terminals;
  const j4Bottom = J4.body[1] + J4.body[3];
  const j3Top = J3.body[1];
  const label = `J4: GND, +5V (${words.j4}). J3: +5V, GND (${words.j3}). ${words.seen}`;
  return (
    <figure className={`${styles.extra} ${styles.terminals}`} data-lit={lit}>
      <svg viewBox="57 129 69 41" role="img" aria-label={label}>
        <defs>
          <linearGradient id="pf-build-board-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.28" stopColor="#fff" stopOpacity="1" />
          </linearGradient>
          <mask id="pf-build-board-mask">
            <rect x={BOARD.x0 - 1} y={129} width={BOARD.x1 - BOARD.x0 + 2} height={BOARD.y1 - 129 + 1} fill="url(#pf-build-board-fade)" />
          </mask>
          <clipPath id="pf-build-c11">
            <circle cx={C11.x} cy={C11.y} r={5} />
          </clipPath>
          <WireFade id="pf-build-wire-red" color="#e5483b" />
          <WireFade id="pf-build-wire-black" color="#111111" />
          <WireFade id="pf-build-wire-halo" color="#efe9dd" opacity={0.5} />
        </defs>
        <g mask="url(#pf-build-board-mask)">
          <rect x={BOARD.x0} y={129} width={BOARD.x1 - BOARD.x0} height={BOARD.y1 - 129} rx={1.2} className={styles.board} />
          {SOCKETS.map((x) => (
            <rect key={x} x={x - 1.27} y={129} width={2.54} height={25.2} className={styles.socket} />
          ))}
        </g>
        <text x={91.45} y={157.4} className={styles.silk} textAnchor="middle">
          {words.usb}
        </text>
        {/* C11: + toward the sockets, the stripe (−) toward the edge. */}
        <g className={styles.dim}>
          <circle cx={C11.x} cy={C11.y} r={5} className={styles.cap} />
          <rect x={C11.x - 5} y={C11.y - 5} width={2.1} height={10} clipPath="url(#pf-build-c11)" className={styles.capStripe} />
          <text x={C11.plusX + 4.4} y={C11.y + 0.9} className={styles.silk} textAnchor="middle">
            +
          </text>
          <text x={C11.x} y={C11.y - 6.2} className={styles.silkSmall} textAnchor="middle">
            C11
          </text>
        </g>
        {/* J4: GND, +5 V. Its wires leave toward the bottom edge; its +5v is printed under it, by the + screw. */}
        <g className={styles.term} data-on={lit === "j4" ? "1" : "0"}>
          <rect x={J4.body[0] - 1.2} y={J4.body[1] - 1.2} width={J4.body[2] + 6} height={J4.body[3] + 5.6} rx={1.2} className={styles.ring} />
          <text x={J4.plus + 1.5} y={j4Bottom + 2.6} className={styles.silk} textAnchor="start">
            +5v
          </text>
          <Wire x={J4.gnd} from={j4Bottom} color="black" />
          <Wire x={J4.plus} from={j4Bottom} color="red" />
          <rect x={J4.body[0]} y={J4.body[1]} width={J4.body[2]} height={J4.body[3]} rx={0.6} className={styles.block} />
          <Screw x={J4.gnd} y={J4.y} />
          <Screw x={J4.plus} y={J4.y} />
          <text x={J4.gnd - 0.6} y={164.6} className={styles.pin} textAnchor="middle">
            GND
          </text>
          <text x={J4.plus + 0.6} y={164.6} className={`${styles.pin} ${styles.pinPlus}`} textAnchor="middle">
            +5V
          </text>
          <text x={BOARD.x0} y={168.9} className={styles.role} textAnchor="start">
            J4 · {words.j4}
          </text>
        </g>
        {/* J3, turned half round: +5 V, GND. Its wires leave up the board; its +5v is printed over it, by the + screw. */}
        <g className={styles.term} data-on={lit === "j3" ? "1" : "0"}>
          <rect x={J3.body[0] - 4.8} y={J3.body[1] - 4.4} width={J3.body[2] + 6} height={J3.body[3] + 5.6} rx={1.2} className={styles.ring} />
          <text x={J3.plus - 1.5} y={j3Top - 1.1} className={styles.silk} textAnchor="end">
            +5v
          </text>
          <Wire x={J3.plus} from={j3Top} up color="red" />
          <Wire x={J3.gnd} from={j3Top} up color="black" />
          <rect x={J3.body[0]} y={J3.body[1]} width={J3.body[2]} height={J3.body[3]} rx={0.6} className={styles.block} />
          <Screw x={J3.plus} y={J3.y} />
          <Screw x={J3.gnd} y={J3.y} />
          <text x={J3.plus - 0.6} y={164.6} className={`${styles.pin} ${styles.pinPlus}`} textAnchor="middle">
            +5V
          </text>
          <text x={J3.gnd + 0.6} y={164.6} className={styles.pin} textAnchor="middle">
            GND
          </text>
          <text x={BOARD.x1} y={168.9} className={styles.role} textAnchor="end">
            J3 · {words.j3}
          </text>
        </g>
      </svg>
      <figcaption className={styles.kept}>
        <span className={styles.swatch} data-c="red" aria-hidden="true" />
        {words.red} +5V
        <span className={styles.swatch} data-c="black" aria-hidden="true" />
        {words.black} GND · {words.seen}
      </figcaption>
      {lit === "j3" && <Links links={BUILD_COPY[lang].cards.links.linksWiring} />}
    </figure>
  );
}

// ── firmware, the knobs ─────────────────────────────────────────────────────

// The Play guide in a tab of its own: it has no way back to this page, and
// the build has to be here, at this step, when the flashing is done.
function Handoff({ lang }: { lang: GuideLang }) {
  const words = BUILD_COPY[lang].cards.handoff;
  return (
    <div className={styles.extra}>
      <Link href={words.href} className={`${styles.link} ${styles.linkFirst}`} target="_blank" rel="noopener">
        {words.label}
        <span aria-hidden="true">↗</span>
      </Link>
      <p className={styles.kept}>{words.line}</p>
    </div>
  );
}

// The cluster as the front shows it: K2 K1 over K4 K3.
const KNOB_GRID = [1, 0, 3, 2];

function KnobMap({ lang }: { lang: GuideLang }) {
  const words = BUILD_COPY[lang].cards.knobMap;
  return (
    <div className={styles.extra}>
      <ol className={styles.knobs}>
        {KNOB_GRID.map((k) => (
          <li key={k}>
            <b>K{k + 1}</b>
            {words.screens[k]}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ── the card a step names ───────────────────────────────────────────────────

function isCheck(card: BuildCard): card is CheckCard {
  return (CHECK_CARDS as readonly string[]).includes(card);
}

function isLinks(card: BuildCard): card is LinkCard {
  return (LINK_CARDS as readonly string[]).includes(card);
}

/** The card a Build step names (`extra: "build:<card>"`). `step` is the step's index in its chapter. */
export default function BuildCards({ card, lang, step }: { card: BuildCard; lang: GuideLang; step: number }) {
  if (isCheck(card)) {
    return (
      <div className={styles.extra}>
        <Checklist id={card} items={BUILD_COPY[lang].cards.checks[card].map((label) => ({ label }))} />
      </div>
    );
  }
  if (isLinks(card)) {
    return (
      <div className={styles.extra}>
        <Links links={BUILD_COPY[lang].cards.links[card]} />
      </div>
    );
  }
  switch (card) {
    case "bomBoard":
      return <BomList category="pcb" lang={lang} />;
    case "bomOff":
      return <BomList category="off-board" lang={lang} />;
    case "tools":
      return <Tools lang={lang} />;
    case "figures":
      return <Figures lang={lang} />;
    case "caseFiles":
      return <CaseFiles lang={lang} />;
    case "order":
      return step === 0 ? <SolderVideo lang={lang} /> : null;
    case "j4":
    case "j3":
      return <Terminals lang={lang} lit={card} />;
    case "handoff":
      return <Handoff lang={lang} />;
    case "knobMap":
      return <KnobMap lang={lang} />;
  }
}
