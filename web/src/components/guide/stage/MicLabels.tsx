import { useLayoutEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { micPortStep, micWireStep } from "../scenes/audio";
import { useGuideStore } from "../store";
import type { Free } from "../world/framing";
import { KIT } from "./parts";
import { kitToWorld } from "./views";

// The tips in devkit.glb, in metres. With the antenna up these are U1 pads
// 1, 23, 24 and 25. The two ground leads share the same joint in the photo.
export const MIC_PINS = [
  { pad: "3V", pin: "3V3", at: new THREE.Vector3(-0.01268, 0.026627, 0.002994) },
  { pad: "GND+SEL", pin: "GND", at: new THREE.Vector3(0.01268, 0.026627, 0.002994) },
  { pad: "CLK", pin: "TX", at: new THREE.Vector3(0.01268, 0.024089, 0.002994) },
  { pad: "DAT", pin: "RX", at: new THREE.Vector3(0.01268, 0.021555, 0.002994) },
];

/** Leave more room on the right for GND and SEL. */
export function micFrame(free: Free): Free {
  const width = free.r - free.l;
  const space = Math.max(0, Math.min(width - 54, width < 350 ? 179 : 214));
  return { ...free, l: free.l + space * 0.42, r: free.r - space * 0.58 };
}

export type MicProjection = (camera: THREE.Camera, w: number, h: number, presented: boolean) => void;
const ink = "#fff5e9";
const copper = "#ff9461";
const clamp = THREE.MathUtils.clamp;

// CameraRig calls this after setting the view offset. The board must be in
// the reader's hands before the labels can point to its presented pose.
function projection(svg: SVGSVGElement, pins: boolean): MicProjection {
  const labels = Array.from(svg.children, (group, i) => ({
    group,
    line: group.querySelector("path")!,
    dot: group.querySelector("circle")!,
    tag: group.querySelector("g")!,
    half: Number(group.querySelector("rect")!.getAttribute("width")) / 2,
    point: kitToWorld(pins ? MIC_PINS[i].at : KIT.uart),
    screen: new THREE.Vector3(),
  }));
  return (camera, w, h, presented) => {
    if (!presented) {
      svg.style.visibility = "hidden";
      return;
    }
    let moved = svg.style.visibility !== "visible";
    for (const { screen, point } of labels) {
      const { x, y } = screen;
      screen.copy(point).project(camera);
      screen.x = Math.round((screen.x + 1) * w * 5) / 10;
      screen.y = Math.round((1 - screen.y) * h * 5) / 10;
      moved ||= screen.x !== x || screen.y !== y;
      if (Math.abs(screen.z) > 1 || screen.x < 0 || screen.x > w || screen.y < 0 || screen.y > h) {
        svg.style.visibility = "hidden";
        return;
      }
    }
    if (!moved) return;
    svg.style.visibility = "visible";
    // Spread the three right-hand names around TX, keeping the dots on
    // their pins even when the pin pitch is only six pixels on screen.
    const spacing = pins ? Math.min(labels[2].screen.y - labels[1].screen.y, labels[3].screen.y - labels[2].screen.y) : 0;
    const pitch = Math.min((h - 4) / 3, Math.max(32, spacing));
    // In landscape the stage can be only 244 px across. Scale the outline
    // with the dot so the three header tips still read as separate joints.
    const dotScale = clamp(spacing / 8, 0.4, 1);
    const middle = pins ? clamp(labels[2].screen.y, pitch + 14, h - pitch - 14) : 0;
    labels.forEach(({ group, line, dot, tag, half, screen: { x, y } }, i) => {
      const side = i === 0 ? -1 : 1;
      const cx = clamp(pins ? x + side * (half + 24) : x, half + 4, w - half - 4);
      const cy = pins ? (i === 0 ? clamp(y, 14, h - 14) : middle + (i - 2) * pitch) : Math.min(y + 37, h - 17);
      const dx = cx - x;
      const dy = cy - y;
      group.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      if (pins) dot.setAttribute("transform", `scale(${dotScale})`);
      tag.setAttribute("transform", `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
      line.setAttribute("d", pins ? `M0 0L${(dx - side * half).toFixed(1)} ${dy.toFixed(1)}` : `M0 0V${dy - 14}`);
    });
  };
}

export function MicLabels({ projectRef }: { projectRef: RefObject<MicProjection | null> }) {
  const mode = useGuideStore(({ page, scene, step, lang }) =>
    micWireStep(page, scene, step) ? "pins" : micPortStep(page, scene, step) ? lang : null,
  );
  const svg = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    if (!svg.current) return;
    projectRef.current = projection(svg.current, mode === "pins");
    return () => { projectRef.current = null; };
  }, [mode, projectRef]);
  if (!mode) return null;

  return (
    <svg ref={svg} aria-hidden="true" data-mic-labels={mode} width="100%" height="100%" visibility="hidden"
      style={{ position: "absolute", inset: 0, pointerEvents: "none", fontFamily: "var(--pf-mono)" }}
      fill={ink} fontSize="12" fontWeight="600" textAnchor="middle">
      {mode === "pins" ? MIC_PINS.map(({ pin, pad }) => {
        const width = pin === "GND" ? 102 : 68;
        return (
          <g key={pin} data-pin={pin}>
            <path stroke={copper} strokeWidth="1.5" />
            <circle r="3" fill={copper} stroke="#1e1714" strokeWidth="1.5" />
            <g>
              <rect x={-width / 2} y="-13" width={width} height="26" rx="7" fill="#1e1917" stroke="#71503c" />
              <text y="4">{pad}<tspan dx="4" fill={copper}>→</tspan><tspan dx="4" fill={copper}>{pin}</tspan></text>
            </g>
          </g>
        );
      }) : (
        <g data-pin="UART">
          <path stroke={copper} strokeWidth="1.5" />
          <circle r="9" fill="#2f1b13" stroke={copper} />
          <path d="M-3 -3L3 3M-3 3L3 -3" stroke={copper} strokeWidth="2" strokeLinecap="round" />
          <g>
            <rect x="-82" y="-14" width="164" height="28" rx="8" fill="#2f1b13" stroke="#c87349" />
            <text y="4" fontSize="13" style={{ fontFamily: "var(--pf-sans)" }}>
              <tspan fill={copper}>UART</tspan>{mode === "ko" ? " · 비워 두세요" : " · Leave empty"}
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}
