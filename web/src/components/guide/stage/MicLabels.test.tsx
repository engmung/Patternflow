import { act, render } from "@testing-library/react";
import { createRef } from "react";
import * as THREE from "three";
import { expect, it } from "vitest";
import { MIC_LEADS } from "../AudioShots";
import { AUDIO_SCENES } from "../scenes/audio";
import { useGuideStore } from "../store";
import { MIC_PINS, MicLabels, micFrame, type MicProjection } from "./MicLabels";
import { kitToWorld, VIEWS } from "./views";

const steps = AUDIO_SCENES.find((scene) => scene.id === "mic")!.steps;

it("lands all five leads on the four joints in the photo", () => {
  expect(steps[2]).toMatchObject({ view: "espMic", esp: 1, power: false });
  expect(MIC_PINS.flatMap(({ pad, pin }) => pad.split("+").map((p) => [p, pin]))).toEqual(MIC_LEADS);
  const [power, ground, tx, rx] = MIC_PINS.map(({ at }) => at);
  expect(power.x).toBeLessThan(0);
  expect(power.y).toBe(ground.y);
  for (const pin of [ground, tx, rx]) {
    expect(pin.x).toBe(-power.x);
    expect(pin.z).toBe(power.z);
  }
  expect(ground.y - tx.y).toBeCloseTo(0.00254, 4);
  expect(tx.y - rx.y).toBeCloseTo(0.00254, 4);
});

function translation(group: Element) {
  return group.getAttribute("transform")!.slice(10, -1).split(" ").map(Number);
}

// CameraRig distances at the settled views.
it.each([
  [390, 287, 1.16],
  [320, 193, 0.99],
  [248, 274, 3.17],
  [1440, 900, 0.93],
])("keeps the dots on the header and the names apart at %i by %i", (w, h, distance) => {
  useGuideStore.setState({ page: "audio", scene: "mic", step: 2 });
  const project = createRef<MicProjection>();
  const { container } = render(<MicLabels projectRef={project} />);
  const svg = container.querySelector("svg")!;
  const { target, dir } = VIEWS.espMic;
  const cam = new THREE.PerspectiveCamera(26, w / h, 0.05, 100);
  cam.position.copy(target).addScaledVector(dir, distance);
  cam.lookAt(target);
  const room = w === 1440 ? { l: 24, r: 882, t: 64, b: 868 } : { l: 6, r: w - 6, t: 4, b: h - 6 };
  const free = micFrame(room);
  cam.setViewOffset(w, h, (w - free.l - free.r) / 2, (h - free.t - free.b) / 2, w, h);
  cam.updateMatrixWorld();
  project.current!(cam, w, h, false);
  expect(svg.style.visibility).toBe("hidden");
  project.current!(cam, w, h, true);
  expect(svg.style.visibility).toBe("visible");

  let bottom = 0;
  let lastDot = 0;
  for (const [i, { pin, at }] of MIC_PINS.entries()) {
    const group = svg.querySelector(`[data-pin="${pin}"]`)!;
    const [x, y] = translation(group);
    const p = kitToWorld(at).project(cam);
    expect(x).toBeCloseTo((p.x + 1) * w / 2, 1);
    expect(y).toBeCloseTo((1 - p.y) * h / 2, 1);
    const scale = Number(group.querySelector("circle")!.getAttribute("transform")!.slice(6, -1));
    const radius = 3.75 * scale;
    expect(radius).toBeGreaterThan(0);
    if (i > 1) expect(y - radius).toBeGreaterThan(lastDot);
    lastDot = y + radius;
    const [dx, dy] = translation(group.querySelector("g")!);
    const half = Number(group.querySelector("rect")!.getAttribute("width")) / 2;
    expect(i === 0 ? -dx : dx).toBeGreaterThan(half);
    expect(x + dx - half).toBeGreaterThan(0);
    expect(x + dx + half).toBeLessThanOrEqual(room.r + 2);
    expect(y + dy - 13).toBeGreaterThan(bottom);
    if (i > 0) bottom = y + dy + 13;
  }
  expect(bottom).toBeLessThan(h);
});

it("replaces the wiring with the UART warning, then removes the overlay outside Audio", () => {
  useGuideStore.setState({ page: "audio", scene: "mic", step: 2 });
  const project = createRef<MicProjection>();
  const { container } = render(<MicLabels projectRef={project} />);
  expect(steps[3].espTags).toEqual(["usb"]);
  act(() => useGuideStore.setState({ step: 3, lang: "ko" }));
  expect(container).toHaveTextContent("UART · 비워 두세요");
  expect(container.querySelectorAll("[data-pin]")).toHaveLength(1);
  act(() => useGuideStore.setState({ lang: "en" }));
  expect(container).toHaveTextContent("UART · Leave empty");
  act(() => useGuideStore.setState({ page: "play" }));
  expect(container).toBeEmptyDOMElement();
  expect(project.current).toBeNull();
});
