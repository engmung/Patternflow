import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBench } from "../stage/loadBench";
import { useGuideStore } from "../store";
import HubAnswers from "./HubAnswers";

vi.mock("../stage/loadBench", () => ({ loadBench: vi.fn(async () => ({})) }));

describe("Build standby on the hub", () => {
  let motion: EventTarget & { matches: boolean };
  const guide = useGuideStore.getState();
  const wait = (ms: number) => act(() => {
    vi.advanceTimersByTime(ms);
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.mocked(loadBench).mockClear();
    motion = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", () => motion);
    useGuideStore.setState(useGuideStore.getInitialState());
    guide.enterPage("hub");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps a phone tap's exploded preview without importing or mounting the bench", () => {
    guide.setNarrow(true);
    render(<HubAnswers />);
    act(() => guide.leaveFor("build"));
    wait(1000);
    expect(loadBench).not.toHaveBeenCalled();
    expect(useGuideStore.getState()).toMatchObject({ preview: "build", leaving: "build", buildLive: false });
  });

  it("cancels pending desktop standby when the window narrows", () => {
    render(<HubAnswers />);
    act(() => guide.setPreview("build"));
    expect(loadBench).toHaveBeenCalledOnce();
    act(() => guide.setNarrow(true));
    wait(1000);
    expect(useGuideStore.getState().buildLive).toBe(false);
  });

  it("follows reduced motion changes while Build is still pointed at", () => {
    const reduce = (matches: boolean) => act(() => {
      motion.matches = matches;
      motion.dispatchEvent(new Event("change"));
    });
    render(<HubAnswers />);
    act(() => guide.setPreview("build"));
    reduce(true);
    wait(1000);
    expect(useGuideStore.getState().buildLive).toBe(false);
    reduce(false);
    wait(700);
    expect(useGuideStore.getState().buildLive).toBe(true);
  });
});
