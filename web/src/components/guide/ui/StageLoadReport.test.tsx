import { act, render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BUILD_MODELS, DEVICE_MODELS, DRACO_FILES } from "../stage/files";
import { useGuideStore } from "../store";
import Preloader from "./Preloader";
import StageLoadReport, { stageFileFailed } from "./StageLoadReport";
import { stageLoad } from "./stageLoad";

const progress = vi.hoisted(() => ({
  getState: () => ({ loaded: 0, total: 0, errors: [] }),
  subscribe: vi.fn(() => () => {}),
}));
vi.mock("@react-three/drei", () => ({ useProgress: progress }));

beforeEach(() => {
  stageLoad.set({ ready: false, benchReady: false, failed: false });
});

it("recognises a missing model or decoder even when three reports an absolute URL", () => {
  for (const url of [...BUILD_MODELS, ...DEVICE_MODELS, ...DRACO_FILES]) {
    expect(stageFileFailed([url])).toBe(true);
    expect(stageFileFailed([location.origin + url])).toBe(true);
  }
  expect(stageFileFailed(["/cases/official/model.glb", "/poster.webp"])).toBe(false);
});

it("waits without polling through a slow download and reveals the device when it finally mounts", async () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  const view = render(<div data-guide-world=""><StageLoadReport /></div>);
  try {
    const world = view.container.firstElementChild!;
    const start = performance.now();
    expect(world).toHaveAttribute("data-stage", "loading");
    expect(frames).toHaveLength(0);
    await act(async () => {
      const tag = document.createElement("span");
      tag.className = "guide-knob-tag";
      world.append(tag);
    });
    const frame = (ms: number) => act(() => frames.shift()!(ms));
    frame(start + 13000);
    expect(stageLoad.get().ready).toBe(false);
    expect(world).toHaveAttribute("data-stage", "loading");
    frame(start + 14900);
    expect(stageLoad.get().ready).toBe(true);
    expect(world).not.toHaveAttribute("data-stage");
    expect(frames).toHaveLength(0);
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("replaces a long-running counter with a static message and keeps it on a return until ready or failed", () => {
  const saved = useGuideStore.getState();
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => frames.pop());
  useGuideStore.setState({ lang: "ko" });
  const view = render(<div data-guide-world=""><Preloader /></div>);
  try {
    const world = view.container.firstElementChild!;
    expect(world).toHaveAttribute("data-cover");
    act(() => frames.shift()!(performance.now() + 21000));
    expect(world).not.toHaveAttribute("data-cover");
    expect(view.getByRole("status")).toHaveTextContent("3D를 불러오는 중");
    expect(stageLoad.get().ready).toBe(false);
    expect(frames).toHaveLength(0);
    act(() => useGuideStore.setState({ lang: "en" }));
    view.rerender(<div data-guide-world=""><Preloader key="return" /></div>);
    expect(view.getByRole("status")).toHaveTextContent("Loading 3D");
    expect(frames).toHaveLength(0);
    act(() => stageLoad.set({ ready: true }));
    expect(view.queryByRole("status")).toBeNull();
    act(() => stageLoad.set({ ready: false, failed: true }));
    expect(view.queryByRole("status")).toBeNull();
  } finally {
    view.unmount();
    useGuideStore.setState(saved);
    vi.unstubAllGlobals();
  }
});

it("reveals a mounted phone bench after a complete frame on a slow renderer", () => {
  const saved = useGuideStore.getState();
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  useGuideStore.setState({ page: "build", narrow: true });
  const view = render(<div data-guide-world=""><StageLoadReport /><span className="guide-knob-tag" /></div>);
  try {
    const frame = (ms: number) => act(() => frames.shift()!(ms));
    const start = performance.now();
    frame(start + 150);
    expect(stageLoad.get().ready).toBe(false);
    stageLoad.set({ benchReady: true });
    frame(start + 300);
    expect(stageLoad.get().ready).toBe(false);
    frame(start + 450);
    expect(stageLoad.get().ready).toBe(true);
  } finally {
    view.unmount();
    useGuideStore.setState(saved);
    vi.unstubAllGlobals();
  }
});
