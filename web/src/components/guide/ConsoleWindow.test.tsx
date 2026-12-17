import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConsoleWindow from "./ConsoleWindow";
import { useGuideStore } from "./store";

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
