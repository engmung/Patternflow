// The strip's headline says "playing live", and its four panels stood still
// until a pointer found one. They play in turns now, one at a time.

import { act, fireEvent, render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Marquee from "./Marquee";
import type { PatternCardItem } from "./PatternCard";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("./PatternCanvas", () => ({
  default: ({ title, playing }: { title: string; playing?: boolean }) => (
    <i data-testid={title || "backdrop"} data-playing={playing} />
  ),
}));

const TITLES = ["Backdrop", "One", "Two", "Three", "Four"];
const ITEMS: PatternCardItem[] = TITLES.map((title, index) => ({
  id: `p${index}`,
  title,
  code: "",
  parentId: null,
  createdAt: "2026-09-01T00:00:00.000Z",
  username: "dora",
  displayUsername: "dora",
  likeCount: 0,
  forkCount: 0,
  hasCpp: false,
  visibility: "public",
  deckCount: 0,
}));

let onScreen: (is: boolean) => void = () => {};
let lessMotion = false;
/** Panels the stylesheet draws: four, or two under 1100px. */
let drawn = 4;

beforeEach(() => {
  lessMotion = false;
  drawn = 4;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        onScreen = (is) => act(() => callback([{ isIntersecting: is }]));
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: lessMotion && query.includes("reduced-motion"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return [...document.querySelectorAll("[data-panel]")].indexOf(this) < drawn ? 285 : 0;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const playing = () =>
  TITLES.slice(1).filter((title) => screen.getByTestId(title).dataset.playing === "true");
const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));
const panel = (title: string) => screen.getByTestId(title).closest("a")!;

describe("the marquee", () => {
  it("plays its panels in turns while it is on the screen", () => {
    render(<Marquee items={ITEMS} />);
    expect(playing()).toEqual([]);
    onScreen(true);
    expect(playing()).toEqual(["One"]);
    wait(8);
    expect(playing()).toEqual(["Two"]);
    wait(24);
    expect(playing()).toEqual(["One"]);
    onScreen(false);
    expect(playing()).toEqual([]);
  });

  it("gives the turn to the panel under the pointer, and goes on from there", () => {
    render(<Marquee items={ITEMS} />);
    onScreen(true);
    fireEvent.mouseEnter(panel("Three"));
    expect(playing()).toEqual(["Three"]);
    wait(30);
    expect(playing()).toEqual(["Three"]);
    fireEvent.mouseLeave(panel("Three"));
    expect(playing()).toEqual(["Three"]);
    wait(8);
    expect(playing()).toEqual(["Four"]);
  });

  it("gives no turn to a panel the window is too narrow to show", () => {
    drawn = 2;
    render(<Marquee items={ITEMS} />);
    onScreen(true);
    wait(16);
    expect(playing()).toEqual(["One"]);
  });

  it("holds still for less motion until a pointer asks", () => {
    lessMotion = true;
    render(<Marquee items={ITEMS} />);
    onScreen(true);
    wait(20);
    expect(playing()).toEqual([]);
    fireEvent.mouseEnter(panel("Two"));
    expect(playing()).toEqual(["Two"]);
    fireEvent.mouseLeave(panel("Two"));
    expect(playing()).toEqual([]);
  });
});
