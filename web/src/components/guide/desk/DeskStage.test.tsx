import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGuideStore } from "../store";
import { usePractice } from "./community/state";
import { deskApp, focusDesk, useDeskStore } from "./deskStore";
import type { CommunityHandle } from "./community/handle";
import DeskStage from "./DeskStage";
import { DeskTutorial } from "./runner";

const scrollTo = Element.prototype.scrollTo;

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn();
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  // Keep the tutorial from advancing while we move between windows ourselves.
  vi.spyOn(DeskTutorial.prototype, "start").mockImplementation(() => {});
  useGuideStore.setState({ page: "make", scene: "community", step: 2 });
  useDeskStore.setState({ raised: null });
  usePractice.setState({ ...usePractice.getInitialState(), page: { kind: "pattern", id: "origin" }, deck: ["origin"] });
});

afterEach(() => {
  Element.prototype.scrollTo = scrollTo;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openSend() {
  const opener = screen.getByRole("button", { name: /Send to my Patternflow/ });
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

describe("the practice desk keyboard", () => {
  it("wraps Tab in both directions and returns Escape to the Send button", () => {
    const { container } = render(<DeskStage lang="en" />);
    const opener = openSend();
    const dialog = screen.getByRole("dialog");
    const first = within(dialog).getByRole("button", { name: "Close" });
    const last = within(dialog).getByRole("textbox", { name: "Board address" });
    expect(container.querySelector("[data-pc-scroll]")).toHaveAttribute("inert");
    expect(container.querySelector('[data-pc="dock"]')).toHaveAttribute("inert");
    fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    focusDesk();
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
    expect(container.querySelector('[data-pc="dock"]')).not.toHaveAttribute("inert");
  });

  it("drops a hidden dialog without losing the deck or raising the old window", () => {
    const { container, unmount } = render(<DeskStage lang="ko" />);
    openSend();
    act(() => useGuideStore.setState({ scene: "lab", step: 0 }));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(usePractice.getState()).toMatchObject({ send: null, deck: ["origin"] });
    act(() => useGuideStore.setState({ scene: "community", step: 5 }));
    openSend();
    act(() => useDeskStore.getState().raise("community.5", "lab"));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(useDeskStore.getState().raised?.win).toBe("lab");
    act(() => useDeskStore.getState().raise("community.5", "community"));
    openSend();
    unmount();
    expect(usePractice.getState().send).toBeNull();
  });

  it("only admits focus once the visible Lab has painted, retaining the same iframe offstage", () => {
    useGuideStore.setState({ scene: "lab", step: 0 });
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    const paint = () => act(() => { frames.splice(0).forEach((cb) => cb(0)); });
    const { container } = render(<DeskStage lang="en" />);
    const frame = container.querySelector<HTMLIFrameElement>("[data-guide-lab]")!;
    fireEvent.load(frame);
    paint();
    focusDesk();
    expect(frame).not.toHaveFocus();
    expect(frame).toHaveAttribute("inert");
    expect(frame.tabIndex).toBe(-1);
    paint();
    expect(frame).not.toHaveAttribute("inert");
    focusDesk();
    expect(frame).toHaveFocus();
    act(() => useGuideStore.setState({ scene: "community", step: 0 }));
    expect(frame).not.toHaveFocus();
    expect(frame).toHaveAttribute("inert");
    expect(frame.isConnected).toBe(true);
  });

  it("skips automatic playback with reduced motion, keeping Run available", () => {
    render(<DeskStage lang="ko" />);
    act(() => { deskApp<CommunityHandle>("community")?.demoPlay("pattern-1"); });
    expect(usePractice.getState().demo).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeEnabled();
  });
});
