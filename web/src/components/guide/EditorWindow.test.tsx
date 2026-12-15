import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EditorWindow from "./EditorWindow";
import { getSim } from "./store";

const observers = new Set<(entries: { isIntersecting: boolean }[]) => void>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("IntersectionObserver", class {
    constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() {
      observers.add(this.callback);
      this.callback([{ isIntersecting: true }]);
    }
    disconnect() { observers.delete(this.callback); }
  });
  // Finish both layout frames of the lift so its close button receives focus.
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { fn(0); return 1; });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function send(frame: HTMLIFrameElement, data: object, origin = window.location.origin) {
  fireEvent(window, new MessageEvent("message", {
    origin, source: frame.contentWindow, data: { type: "pf-audio", ...data },
  }));
}

const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

function openEditor() {
  const lane = vi.spyOn(getSim(), "setLane").mockImplementation(() => {});
  const { container } = render(<EditorWindow lang="en" step={3} />);
  const mini = container.querySelector("iframe")!;
  const opener = screen.getByRole("button", { name: /Open/ });
  fireEvent.click(opener);
  const dialog = screen.getByRole("dialog");
  const lifted = dialog.querySelector("iframe")!;
  return { lane, mini, opener, dialog, lifted };
}

describe("the mapping editor", () => {
  it("waits for the new frame when the card comes back and ignores a late report from the previous frame", () => {
    const { container } = render(<EditorWindow lang="en" step={3} />);
    const mini = container.querySelector("iframe")!;
    const source = mini.contentWindow;
    send(mini, { outputs: [0.3, null, null, null] });
    expect(screen.getByText("0.30")).toBeInTheDocument();
    for (const isIntersecting of [false, true]) {
      act(() => observers.forEach((callback) => callback([{ isIntersecting }])));
    }
    const next = container.querySelector("iframe")!;
    expect(next).not.toBe(mini);
    fireEvent(window, new MessageEvent("message", {
      origin: window.location.origin, source, data: { type: "pf-audio", outputs: [0.3, null, null, null] },
    }));
    expect(screen.queryByText("0.30")).toBeNull();
    expect(screen.getByText(/Loading/)).toBeInTheDocument();
    send(next, { outputs: [null, null, null, null] });
    expect(screen.getAllByText("Mute")).toHaveLength(4);
    expect(screen.queryByText(/Loading/)).toBeNull();
  });

  it("waits for four valid outputs from this editor and distinguishes mute from zero", () => {
    const lane = vi.spyOn(getSim(), "setLane").mockImplementation(() => {});
    const { container } = render(<EditorWindow lang="ko" step={3} />);
    const mini = container.querySelector("iframe")!;
    const values = { outputs: [null, 0, 0.427, 1] };
    send(mini, values, "https://other.example");
    send(mini, { ...values, type: "other" });
    send(mini, { outputs: [1, 1, 1] });
    for (const invalid of [undefined, NaN, -0.1, 1.1, "0"]) {
      send(mini, { outputs: [0, 0, 0, invalid] });
    }
    fireEvent(window, new MessageEvent("message", {
      origin: window.location.origin, source: window, data: { type: "pf-audio", ...values },
    }));
    expect(lane).not.toHaveBeenCalled();
    expect(screen.getByText(/불러오고/)).toBeInTheDocument();
    send(mini, values);
    expect(screen.queryByText(/불러오고/)).toBeNull();
    expect(mini).toHaveAttribute("aria-busy", "false");
    expect(lane.mock.calls).toEqual([["editor", 1, 0], ["editor", 2, 0.427], ["editor", 3, 1]]);
    const meters = screen.getByLabelText("에디터 출력");
    expect([...meters.children].map((el) => el.textContent)).toEqual(["K1음소거", "K20.00", "K30.43", "K41.00"]);
  });

  it("keeps the miniature driving until the lifted editor is ready and gives it back on Escape", () => {
    const { lane, mini, lifted, dialog, opener } = openEditor();
    const close = within(dialog).getByRole("button", { name: "Close" });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(close).toHaveFocus();
    send(lifted, { outputs: [] });
    send(mini, { outputs: [1, null, null, null] });
    expect(lane).toHaveBeenCalledWith("editor", 0, 1);
    expect(within(dialog).getByRole("status")).toHaveTextContent("Loading");
    send(lifted, { outputs: [null, 0.2, null, null] });
    send(mini, { outputs: [0, 0, 0, 0] });
    expect(lane).toHaveBeenCalledTimes(2);
    expect(lane).toHaveBeenLastCalledWith("editor", 1, 0.2);
    expect(within(dialog).queryByRole("status")).toBeNull();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(lifted).toHaveFocus();
    send(mini, { action: "escape" });
    tick(500);
    expect(dialog).toBeInTheDocument();
    send(lifted, { action: "escape" });
    tick(500);
    expect(dialog).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    send(mini, { outputs: [0.7, null, null, null] });
    expect(lane).toHaveBeenLastCalledWith("editor", 0, 0.7);
  });

  it("slows only the readouts for reduced motion and keeps Escape on the close button", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { lifted, lane, dialog, opener } = openEditor();
    send(lifted, { outputs: [0.3, null, null, null] });
    tick(200);
    send(lifted, { outputs: [0.9, null, null, null] });
    expect(lane).toHaveBeenLastCalledWith("editor", 0, 0.9);
    expect(within(dialog).getByText("0.30")).toBeInTheDocument();
    tick(300);
    send(lifted, { outputs: [0.9, null, null, null] });
    expect(within(dialog).getByText("0.90")).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    tick(200);
    expect(opener).toHaveFocus();
  });

  it.each(["hashchange", "popstate"])("dismisses the portal on %s without focusing the previous step", (event) => {
    const { opener, dialog } = openEditor();
    fireEvent(window, new Event(event));
    expect(dialog).not.toBeInTheDocument();
    expect(opener).not.toHaveFocus();
    expect(opener).toHaveAttribute("aria-expanded", "false");
  });
});
