import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConsoleWindow from "./ConsoleWindow";
import { getSim, useGuideStore } from "./store";

const initial = useGuideStore.getState();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { fn(0); return 1; });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { this.callback([{ isIntersecting: true }]); }
    disconnect() {}
  });
  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(390);
  vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(844);
  useGuideStore.setState({ narrow: true });
});

afterEach(() => {
  useGuideStore.setState(initial);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function showConsole() {
  const { container } = render(<main data-guide-step="console-2"><ConsoleWindow variant="phone" lang="ko" /></main>);
  const opener = screen.getByRole("button", { name: /기기 콘솔/ });
  opener.scrollIntoView = vi.fn();
  expect(opener).toBeDisabled();
  fireEvent.load(container.querySelector("iframe")!);
  expect(opener).toBeEnabled();
  fireEvent.click(opener);
  const dialog = screen.getByRole("dialog");
  const close = within(dialog).getByRole("button", { name: "닫기" });
  expect(close).toHaveFocus();
  return { dialog, close, opener };
}

describe("Play console", () => {
  it.each(["hashchange", "popstate"])("dismisses the portal on %s without returning to a hidden card", (event) => {
    const { dialog, opener } = showConsole();
    fireEvent(window, new Event(event));
    expect(dialog).not.toBeInTheDocument();
    expect(opener).not.toHaveFocus();
    expect(opener.scrollIntoView).not.toHaveBeenCalled();
  });

  it("mounts the board as any of its windows says, while the reader is in the scene", () => {
    const scene = useGuideStore.getState().scene;
    const elsewhere = `${scene}-elsewhere` as typeof scene;
    const { container } = render(
      <main data-scene={scene}>
        <ConsoleWindow variant="desktop" lang="ko" />
        <ConsoleWindow variant="phone" lang="ko" />
      </main>,
    );
    const [first, second] = Array.from(container.querySelectorAll("iframe"));
    const say = (frame: HTMLIFrameElement, data: object) => {
      fireEvent(window, new MessageEvent("message", {
        data: { type: "pf-console", ...data },
        origin: window.location.origin,
        source: frame.contentWindow,
      }));
    };
    const mounted = () => getSim().consoleState().orientation;
    // The second argument is "quiet": no name on the panel.
    const told = vi.spyOn(getSim(), "setOrientation");
    const ready = { action: "ready", page: "index.html", modules: [], inv: [false, false, false, false], sub: [4, 4, 4, 4] };
    for (const orientation of ["landscape", "portrait"]) {
      for (const frame of [first, second]) say(frame, { ...ready, orientation });
      expect(mounted()).toBe(orientation);
    }
    say(first, { action: "orientation", orientation: "landscape" });
    expect(mounted()).toBe("landscape");
    expect(told).toHaveBeenLastCalledWith("landscape");
    // The other chapters keep the board they describe, and coming back the
    // second window does not put back what it was told at its start.
    act(() => useGuideStore.setState({ scene: elsewhere }));
    expect(mounted()).toBe("portrait");
    expect(told).toHaveBeenLastCalledWith("portrait", true);
    act(() => useGuideStore.setState({ scene }));
    expect(mounted()).toBe("landscape");
    expect(told).toHaveBeenLastCalledWith("landscape", true);
    // What a window says from another chapter waits for the way back.
    act(() => useGuideStore.setState({ scene: elsewhere }));
    say(second, { ...ready, orientation: "landscape" });
    expect(mounted()).toBe("portrait");
  });

  it("waits for the console before tabbing in and centres the opener on return", () => {
    const { opener, dialog, close } = showConsole();
    const frame = dialog.querySelector("iframe")!;
    expect(within(dialog).getByRole("status")).toHaveTextContent(/불러오고/);
    fireEvent.keyDown(close, { key: "Tab" });
    expect(close).toHaveFocus();
    fireEvent.load(frame);
    expect(within(dialog).queryByRole("status")).toBeNull();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(frame).toHaveFocus();
    fireEvent(window, new Event("resize"));
    fireEvent.keyDown(frame, { key: "Escape" });
    act(() => vi.advanceTimersByTime(200));
    expect(dialog).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(opener.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "center", behavior: "instant" }));
  });
});
