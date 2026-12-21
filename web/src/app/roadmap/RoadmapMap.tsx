'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import styles from './Roadmap.module.css';
import {
  EDGES,
  LANES,
  NODES,
  NOW,
  todaySeoul,
  type LaneId,
  type RoadmapNode,
} from './roadmap-data';

type LiveIssue = {
  number: number;
  title: string;
  url: string;
  subIssues: { total: number; completed: number; percent: number } | null;
};

type RoadmapApiData = { issues: LiveIssue[]; error?: string };

// Density-calibrated time scale: the empty early months (Jan–Mar) stay compact
// and July to November get the room their nodes need. December sets the pace
// for every month after it, so the axis carries on into the next year.
const ANCHORS: [number, number][] = [
  [Date.UTC(2026, 0, 1), 0.020],
  [Date.UTC(2026, 1, 1), 0.045],
  [Date.UTC(2026, 2, 1), 0.070],
  [Date.UTC(2026, 3, 1), 0.095],
  [Date.UTC(2026, 4, 1), 0.145],
  [Date.UTC(2026, 5, 1), 0.250],
  [Date.UTC(2026, 6, 1), 0.335],
  [Date.UTC(2026, 7, 1), 0.460],
  [Date.UTC(2026, 8, 1), 0.625],
  [Date.UTC(2026, 9, 1), 0.735],
  [Date.UTC(2026, 10, 1), 0.810],
  [Date.UTC(2026, 11, 1), 0.930],
  [Date.UTC(2027, 0, 1), 1.000],
];

const MONTHS: [string, string][] = [
  ['Jan', '1월'],
  ['Feb', '2월'],
  ['Mar', '3월'],
  ['Apr', '4월'],
  ['May', '5월'],
  ['Jun', '6월'],
  ['Jul', '7월'],
  ['Aug', '8월'],
  ['Sep', '9월'],
  ['Oct', '10월'],
  ['Nov', '11월'],
  ['Dec', '12월'],
];

const isoDay = (utc: number) => new Date(utc).toISOString().slice(0, 10);

// A month gets a tick once the today line has moved far enough past it that the
// label and the line don't sit on top of each other — so the current month
// still gets labelled late in the month, but not on the 2nd.
const TICK_CLEARANCE = 0.04;

type Tick = { label: string; labelKo: string; utc: number };

function ticksFor(today: string): Tick[] {
  const nowT = dateToT(today);
  const ticks: Tick[] = [];
  for (let i = 0; ; i += 1) {
    const utc = Date.UTC(2026, i, 1);
    if (nowT - dateToT(isoDay(utc)) < TICK_CLEARANCE) return ticks;
    const [label, labelKo] = MONTHS[i % 12];
    // Every January after the first names its year.
    const year = 2026 + i / 12;
    ticks.push(
      i > 0 && i % 12 === 0
        ? { label: `${label} ${year}`, labelKo: `${year}년 ${labelKo}`, utc }
        : { label, labelKo, utc },
    );
  }
}

// The today line reads the real Seoul date on the client and the NOW fallback
// on the server, so it tracks the calendar without a hydration mismatch. The
// date only has to be read once per mount, hence the no-op subscribe; both
// snapshots return plain strings, so Object.is keeps the value stable.
const noopSubscribe = () => () => {};
const serverToday = () => NOW;

function dateToT(date: string): number {
  const ms = new Date(`${date}T00:00:00Z`).getTime();
  if (ms <= ANCHORS[0][0]) return ANCHORS[0][1];
  // A date past the last anchor stays on the last stretch, and so on its pace.
  let i = 1;
  while (i < ANCHORS.length - 1 && ms > ANCHORS[i][0]) i += 1;
  const [aMs, aT] = ANCHORS[i - 1];
  const [bMs, bT] = ANCHORS[i];
  return aT + ((ms - aMs) / (bMs - aMs)) * (bT - aT);
}

const GUTTER = 170;
const RIGHT_PAD = 60;
const TOP = 84;
const LANE_H = 112;
const NODE_H = 44;
const NODE_GAP = 18;
const NOW_CLEARANCE = 24;
const HEIGHT = TOP + LANES.length * LANE_H + 120;
const POPUP_W = 360;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 1.8;

const laneY = (lane: LaneId) =>
  TOP + LANES.findIndex((l) => l.id === lane) * LANE_H + LANE_H / 2;

const nodeTitle = (n: RoadmapNode, lang: 'ko' | 'en') =>
  lang === 'ko' && n.titleKo ? n.titleKo : n.title;

const nodeDetail = (n: RoadmapNode, lang: 'ko' | 'en') =>
  lang === 'ko' && n.detailKo ? n.detailKo : n.detail;

const nodeWidth = (title: string) => {
  let charLen = 0;
  for (let i = 0; i < title.length; i += 1) {
    const code = title.charCodeAt(i);
    if (
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0x1100 && code <= 0x11ff) ||
      (code >= 0x3130 && code <= 0x318f)
    ) {
      charLen += 14.5;
    } else {
      charLen += 8.2;
    }
  }
  return Math.round(charLen) + 38;
};

type PlacedNode = RoadmapNode & { x: number; y: number; w: number };

// Puts a lane's boxes, already in date order, as near their dates as the order
// and the gap between them allow. Boxes that would touch settle together as one
// block around their dates, so a crowded week spreads both ways and does not
// push everything after it to the right. The last box ends by `max`; the first
// starts at `min` or later as long as the lane has room for that.
function settle(row: PlacedNode[], dateX: number[], min: number, max: number) {
  if (row.length === 0) return;
  // Each center's distance from the first one, with the boxes packed.
  const packed = [0];
  for (let i = 1; i < row.length; i += 1) {
    packed.push(packed[i - 1] + (row[i - 1].w + row[i].w) / 2 + NODE_GAP);
  }
  const blocks: { sum: number; count: number }[] = [];
  for (let i = 0; i < row.length; i += 1) {
    let block = { sum: dateX[i] - packed[i], count: 1 };
    for (;;) {
      const prev = blocks.at(-1);
      if (!prev || prev.sum / prev.count <= block.sum / block.count) break;
      blocks.pop();
      block = { sum: prev.sum + block.sum, count: prev.count + block.count };
    }
    blocks.push(block);
  }
  const starts = blocks.flatMap(({ sum, count }) => new Array<number>(count).fill(sum / count));
  const last = row.length - 1;
  const lowest = min + row[0].w / 2;
  const highest = max - row[last].w / 2 - packed[last];
  row.forEach((n, i) => {
    n.x = Math.min(highest, Math.max(lowest, starts[i])) + packed[i] - n.w / 2;
  });
}

// The width the dates run over, which grows with the viewport.
const innerWidth = (detailed: boolean, containerW: number) =>
  Math.max(containerW * 1.35, detailed ? 6200 : 3400) - GUTTER - RIGHT_PAD;

// Responsive layout scaling width smoothly to viewport size while preventing
// overlap. The today line splits every lane: what is done ends left of it, and
// what is planned starts right of it, whatever date orders the plans.
function layoutNodes(detailed: boolean, lang: 'ko' | 'en', containerW: number, today: string): {
  nodes: PlacedNode[];
  width: number;
  innerW: number;
  nowX: number;
} {
  const innerW = innerWidth(detailed, containerW);
  const nowX = GUTTER + dateToT(today) * innerW;
  const visible = NODES.filter((n) => detailed || n.level === 1);
  const placed: PlacedNode[] = visible.map((n) => ({
    ...n,
    w: nodeWidth(nodeTitle(n, lang)),
    x: 0,
    y: laneY(n.lane),
  }));
  for (const lane of LANES) {
    // Order by date, not by left edge: nodes are centered on their date, so a
    // wide box a couple of days later can start further left than a narrow one
    // and get resolved into the wrong order — on a timeline that reads as the
    // events having happened in the wrong sequence.
    const row = placed
      .filter((n) => n.lane === lane.id)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const done = row.filter((n) => n.status === 'done');
    settle(done, done.map((n) => GUTTER + dateToT(n.date) * innerW), GUTTER, nowX - NOW_CLEARANCE);
    let x = nowX + NOW_CLEARANCE;
    for (const n of row.filter((p) => p.status === 'planned')) {
      n.x = x;
      x += n.w + NODE_GAP;
    }
  }
  const width = Math.max(GUTTER + innerW, ...placed.map((n) => n.x + n.w)) + RIGHT_PAD;
  return { nodes: placed, width, innerW, nowX };
}

export default function RoadmapMap() {
  const [lang, setLang] = useState<'ko' | 'en'>('ko');
  const [detailed, setDetailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [live, setLive] = useState<RoadmapApiData | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [canvasSize, setCanvasSize] = useState({ w: 1200, h: 700 });
  const today = useSyncExternalStore(noopSubscribe, todaySeoul, serverToday);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    captured: false,
    pointerId: 0,
    startX: 0,
    startY: 0,
    panX: 0,
    panY: 0,
  });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const update = () => setCanvasSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/roadmap')
      .then((res) => res.json())
      .then((payload: RoadmapApiData) => {
        if (active) setLive(payload);
      })
      .catch(() => {
        if (active) setLive({ issues: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const { nodes, width, innerW, nowX } = useMemo(
    () => layoutNodes(detailed, lang, canvasSize.w, today),
    [detailed, lang, canvasSize.w, today],
  );
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selected = selectedId ? byId.get(selectedId) ?? null : null;

  const ticks = useMemo(() => ticksFor(today), [today]);

  // Start with "today" around the right third of the viewport so both the
  // recent past and the future zone are visible on load; center vertically.
  // Re-runs once when the real date replaces the SSR fallback.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    setPan({
      x: Math.min(0, Math.round(cw * 0.62 - nowX)),
      y: Math.round((ch - HEIGHT) / 2),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- not on nowX: it moves with the canvas width, and a resize would undo the reader's own pan
  }, [today]);

  const gate = useMemo(() => {
    const gateNodes = nodes.filter((n) => n.gate);
    if (gateNodes.length === 0) return null;
    const left = Math.min(...gateNodes.map((n) => n.x)) - 20;
    const right = Math.max(...gateNodes.map((n) => n.x + n.w)) + 20;
    const laneIdx = gateNodes.map((n) => LANES.findIndex((l) => l.id === n.lane));
    const topLane = Math.min(...laneIdx);
    const bottomLane = Math.max(...laneIdx);
    const y = TOP + topLane * LANE_H + LANE_H / 2 - NODE_H / 2 - 18;
    const h = (bottomLane - topLane) * LANE_H + NODE_H + 36;
    return { x: left, y, w: right - left, h };
  }, [nodes]);

  const clampPan = useCallback((x: number, y: number, z = zoom) => {
    const el = canvasRef.current;
    const cw = el ? el.clientWidth : width;
    const ch = el ? el.clientHeight : HEIGHT;
    const drawW = width * z;
    const drawH = HEIGHT * z;
    // Spacious, free-panning bounds allowing users to move the map
    // up/down/left/right freely without feeling clamped or trapped at borders.
    const slackX = Math.max(800, cw * 0.75);
    const slackY = Math.max(600, ch * 0.75);
    const minX = Math.min(0, cw - drawW) - slackX;
    const maxX = Math.max(0, cw - drawW) + slackX;
    const minY = Math.min(0, ch - drawH) - slackY;
    const maxY = Math.max(0, ch - drawH) + slackY;
    return {
      x: Math.min(maxX, Math.max(minX, x)),
      y: Math.min(maxY, Math.max(minY, y)),
    };
  }, [width, zoom]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = event.clientX - rect.left;
      const cursorY = event.clientY - rect.top;

      const zoomFactor = event.deltaY < 0 ? 1.15 : 0.87;

      setZoom((currentZoom) => {
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(currentZoom * zoomFactor * 100) / 100));
        if (nextZoom === currentZoom) return currentZoom;

        setPan((currentPan) => {
          const newX = cursorX - ((cursorX - currentPan.x) / currentZoom) * nextZoom;
          const newY = cursorY - ((cursorY - currentPan.y) / currentZoom) * nextZoom;
          return clampPan(newX, newY, nextZoom);
        });

        return nextZoom;
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [width, zoom, clampPan]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      captured: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      drag.moved = true;
      // Capture only once an actual drag starts, so plain clicks still reach
      // the nodes underneath.
      if (!drag.captured) {
        try {
          event.currentTarget.setPointerCapture(drag.pointerId);
          drag.captured = true;
        } catch {
          // pointer may already be gone — panning still works without capture
        }
      }
    }
    if (drag.moved) setPan(clampPan(drag.panX + dx, drag.panY + dy));
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  // The two levels run the same dates over different widths, so the date in the
  // middle of the view is kept there.
  const showDetailed = (next: boolean) => {
    if (next === detailed) return;
    const middle = canvasSize.w / 2;
    const t = ((middle - pan.x) / zoom - GUTTER) / innerW;
    setDetailed(next);
    setPan({ x: middle - (GUTTER + t * innerWidth(next, canvasSize.w)) * zoom, y: pan.y });
  };

  const handleNodeClick = (id: string) => {
    if (dragRef.current.moved) return;
    setSelectedId((current) => (current === id ? null : id));
  };

  const onCanvasClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current.moved) return;
    const target = event.target as HTMLElement | SVGElement;
    if (!target.closest(`.${styles.nodeGroup}`) && !target.closest(`.${styles.popup}`)) {
      setSelectedId(null);
    }
  };

  const selectedIssues =
    selected?.issues && live
      ? live.issues.filter((issue) => selected.issues?.includes(issue.number))
      : [];

  // Popup lives outside the zoomed layer (so its text never scales) and is
  // positioned in screen space next to the node. maxHeight is computed in
  // real pixels from the actual viewport size — a percentage-based CSS
  // max-height doesn't reliably resolve inside this flex layout, and the
  // popup would silently get clipped by an ancestor's overflow:hidden
  // instead of scrolling.
  let popupPos: { left: number; top: number; maxHeight: number } | null = null;
  if (selected) {
    const cw = canvasSize.w;
    const ch = canvasSize.h;
    const margin = 14;
    const rightEdge = (selected.x + selected.w) * zoom + pan.x;
    const leftEdge = selected.x * zoom + pan.x;
    const left =
      rightEdge + 18 + POPUP_W > cw ? leftEdge - POPUP_W - 18 : rightEdge + 18;
    const top = Math.min(Math.max(selected.y * zoom + pan.y - 90, margin), ch - 160 - margin);
    const maxHeight = Math.max(160, ch - top - margin);
    popupPos = { left, top, maxHeight };
  }

  // Sticky elements positioning:
  // Lane labels stay pinned to the left edge of the viewport when panning horizontally
  const stickyLaneX = Math.max(16, (16 - pan.x) / zoom);
  // Timeline ticks and Today/Future labels stay pinned to the top edge of the canvas when panning vertically
  const stickyHeaderY = Math.max(TOP - 32, (18 - pan.y) / zoom);

  // The page opens in Korean under <html lang="en">, so the map says which
  // language it is in; a screen reader otherwise reads the Korean in an
  // English voice. The back link and the title stay English in both.
  return (
    <div className={styles.map} lang={lang}>
      <header className={styles.topBar}>
        <Link className={styles.back} href="/" prefetch={false} lang="en">
          ← Patternflow
        </Link>
        <h1 className={styles.mapTitle} lang="en">Project map</h1>
        <div className={styles.headerRight}>
          <div
            className={styles.toggleGroup}
            role="group"
            aria-label={lang === 'ko' ? '언어' : 'Language'}
          >
            <button
              type="button"
              className={`${styles.toggleBtn} ${lang === 'ko' ? styles.toggleOn : ''}`}
              aria-pressed={lang === 'ko'}
              lang="ko"
              onClick={() => setLang('ko')}
            >
              한글
            </button>
            <button
              type="button"
              className={`${styles.toggleBtn} ${lang === 'en' ? styles.toggleOn : ''}`}
              aria-pressed={lang === 'en'}
              lang="en"
              onClick={() => setLang('en')}
            >
              ENG
            </button>
          </div>
          <div
            className={styles.toggleGroup}
            role="group"
            aria-label={lang === 'ko' ? '지도 보기' : 'Map detail level'}
          >
            <button
              type="button"
              className={`${styles.toggleBtn} ${!detailed ? styles.toggleOn : ''}`}
              aria-pressed={!detailed}
              onClick={() => showDetailed(false)}
            >
              {lang === 'ko' ? '개요' : 'Overview'}
            </button>
            <button
              type="button"
              className={`${styles.toggleBtn} ${detailed ? styles.toggleOn : ''}`}
              aria-pressed={detailed}
              onClick={() => showDetailed(true)}
            >
              {lang === 'ko' ? '상세보기' : 'Detailed'}
            </button>
          </div>
        </div>
      </header>

      <div className={styles.viewport}>
        <div
          ref={canvasRef}
          className={styles.canvas}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={onCanvasClick}
        >
          <div
            className={styles.layer}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          >
            <svg
            className={styles.mapSvg}
            viewBox={`0 0 ${width} ${HEIGHT}`}
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={
              lang === 'ko'
                ? 'Patternflow 프로젝트 지도: 분야별로 시간 순에 놓은 지난 릴리스와 계획한 일'
                : 'Patternflow project map: past releases and planned work by area over time'
            }
          >
            <defs>
              <marker
                id="dep-arrow"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="8"
                markerHeight="8"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L8,4 L0,8 z" className={styles.depArrow} />
              </marker>
            </defs>

            {/* Infinite Seamless Horizontal Lane Dividers */}
            {Array.from({ length: 24 }, (_, i) => i - 6).map((idx) => {
              const y = TOP + idx * LANE_H;
              return (
                <line
                  key={`lane-divider-${idx}`}
                  className={styles.gridLineHorizontal}
                  x1={-5000}
                  y1={y}
                  x2={20000}
                  y2={y}
                />
              );
            })}

            <rect
              className={styles.futureZone}
              x={nowX}
              y={-2000}
              width={12000}
              height={7000}
            />

            {/* Infinite Seamless Vertical Month Ticks */}
            {ticks.map((tick) => {
              const x =
                GUTTER + dateToT(isoDay(tick.utc)) * innerW;
              return (
                <line
                  key={`grid-line-${tick.utc}`}
                  className={styles.gridLineVertical}
                  x1={x}
                  y1={-2000}
                  x2={x}
                  y2={5000}
                />
              );
            })}

            <line
              className={styles.nowLine}
              x1={nowX}
              y1={-2000}
              x2={nowX}
              y2={5000}
            />

            {/* 2. Threads & dependency edges BEHIND nodes */}
            {LANES.map((lane) => {
              const row = nodes
                .filter((n) => n.lane === lane.id)
                .sort((a, b) => a.x - b.x);
              return row.slice(1).map((n, i) => {
                const prev = row[i];
                const dashed = prev.status === 'planned' || n.status === 'planned';
                return (
                  <line
                    key={`${prev.id}-${n.id}`}
                    className={dashed ? styles.threadPlanned : styles.thread}
                    x1={prev.x + prev.w}
                    y1={prev.y}
                    x2={n.x}
                    y2={n.y}
                  />
                );
              });
            })}

            {gate && (
              <g>
                <rect
                  className={styles.gateRect}
                  x={gate.x}
                  y={gate.y}
                  width={gate.w}
                  height={gate.h}
                  rx={16}
                />
                <text className={styles.gateLabel} x={gate.x + 6} y={gate.y - 14}>
                  {lang === 'ko' ? 'v3.0.0 — 빌드 릴리스' : 'v3.0.0 — build release'}
                </text>
              </g>
            )}

            {EDGES.map((edge) => {
              const from = byId.get(edge.from);
              const to = byId.get(edge.to);
              if (!from || !to) return null;
              const sx = from.x + from.w;
              const sy = from.y;
              const tx = to.x;
              const ty = to.y;
              const bend = Math.min(90, Math.abs(tx - sx) / 2 + 28);
              return (
                <path
                  key={`${edge.from}-${edge.to}`}
                  className={styles.depEdge}
                  d={`M ${sx} ${sy} C ${sx + bend} ${sy}, ${tx - bend} ${ty}, ${tx - 4} ${ty}`}
                  markerEnd="url(#dep-arrow)"
                />
              );
            })}

            {/* 3. Render Nodes */}
            {nodes.map((n) => {
              const isSelected = n.id === selectedId;
              const titleText = nodeTitle(n, lang);
              const secondary = n.level === 2 && !isSelected;
              const boxClass = isSelected
                ? styles.nodeSelected
                : n.status === 'planned'
                  ? secondary
                    ? styles.nodePlannedSecondary
                    : styles.nodePlanned
                  : secondary
                    ? styles.nodeDoneSecondary
                    : styles.nodeDone;
              const textClass = isSelected
                ? styles.nodeTextSelected
                : n.status === 'planned'
                  ? secondary
                    ? styles.nodeTextPlannedSecondary
                    : styles.nodeTextPlanned
                  : secondary
                    ? styles.nodeTextSecondary
                    : styles.nodeText;
              return (
                <g
                  key={n.id}
                  className={styles.nodeGroup}
                  role="button"
                  tabIndex={0}
                  aria-label={`${titleText}, ${lang === 'ko' ? (n.status === 'planned' ? '계획' : '완료') : n.status}`}
                  onClick={() => handleNodeClick(n.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleNodeClick(n.id);
                    }
                  }}
                >
                  <rect
                    className={boxClass}
                    x={n.x}
                    y={n.y - NODE_H / 2}
                    width={n.w}
                    height={NODE_H}
                    rx={10}
                  />
                  <text
                    className={textClass}
                    x={n.x + n.w / 2}
                    y={n.y + 5}
                    textAnchor="middle"
                  >
                    {titleText}
                  </text>
                </g>
              );
            })}

            {/* 4. Sticky Timeline Header Text ON TOP of nodes */}
            <text
              className={styles.futureLabel}
              x={nowX + (width - nowX) / 2}
              y={stickyHeaderY}
              textAnchor="middle"
            >
              {lang === 'ko' ? '계획' : 'future'}
            </text>

            {ticks.map((tick) => {
              const x =
                GUTTER + dateToT(isoDay(tick.utc)) * innerW;
              return (
                <text key={`tick-text-${tick.utc}`} className={styles.tickText} x={x} y={stickyHeaderY} textAnchor="middle">
                  {lang === 'ko' ? tick.labelKo : tick.label}
                </text>
              );
            })}

            <text className={styles.nowLabel} x={nowX - 10} y={stickyHeaderY} textAnchor="end">
              {lang === 'ko' ? '현재' : 'today'}
            </text>

            {/* 5. Sticky Lane Labels ON TOP of nodes with frosted backdrop */}
            {LANES.map((lane) => {
              const laneName = lang === 'ko' ? lane.labelKo : lane.label;
              const labelW = Math.round(laneName.length * (lang === 'ko' ? 14.5 : 11)) + 20;
              return (
                <g key={`sticky-lane-${lane.id}`}>
                  <rect
                    x={stickyLaneX - 8}
                    y={laneY(lane.id) - 15}
                    width={labelW}
                    height={28}
                    rx={6}
                    fill="#fbf8f2"
                    fillOpacity={0.94}
                    stroke="var(--pf-rule)"
                    strokeWidth={0.8}
                  />
                  <text className={styles.laneLabel} x={stickyLaneX} y={laneY(lane.id) + 5}>
                    {laneName}
                  </text>
                </g>
              );
            })}
          </svg>
          </div>
        </div>

        {selected && popupPos && (
          <div
            className={styles.popup}
            style={{
              left: popupPos.left,
              top: popupPos.top,
              width: POPUP_W,
              maxHeight: popupPos.maxHeight,
            }}
            onPointerDown={(event) => event.stopPropagation()}
          >
              <div className={styles.popupHead}>
                <span className={styles.popupDate}>
                  {selected.status === 'planned' ? (lang === 'ko' ? '계획' : 'future') : selected.date}
                </span>
                {selected.gate && <span className={styles.tagGate}>v3.0.0</span>}
                <button
                  type="button"
                  className={styles.popupClose}
                  onClick={() => setSelectedId(null)}
                >
                  {lang === 'ko' ? '닫기' : 'Close'}
                </button>
              </div>
              <h2 className={styles.popupTitle}>{nodeTitle(selected, lang)}</h2>
              <p className={styles.popupBody}>{nodeDetail(selected, lang)}</p>
              {(selected.links?.length || selectedIssues.length > 0) && (
                <div className={styles.popupLinks}>
                  {selected.links?.map((link) => (
                    <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                      {link.label} ↗
                    </a>
                  ))}
                  {selectedIssues.map((issue) => (
                    <a key={issue.number} href={issue.url} target="_blank" rel="noreferrer">
                      #{issue.number} {issue.title}
                      {issue.subIssues
                        ? ` — ${issue.subIssues.completed}/${issue.subIssues.total}`
                        : ''}{' '}
                      ↗
                    </a>
                  ))}
                </div>
              )}
          </div>
        )}

      </div>
    </div>
  );
}
