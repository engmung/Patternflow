// A wall card keeps the wheel for its knobs. On the screen it turns the knob
// under the pointer, on the title it turns nothing, and the page stays where it
// is on both. The page scrolls from the 14px gaps between the cards.

import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { STILL_MARGIN } from "@/lib/community/feedView";
import { knobSetupFromCode } from "@/lib/community/knobs";
import PatternCard, { type PatternCardItem } from "./PatternCard";

vi.mock("@/lib/community/auth-client", () => ({
  authClient: { useSession: () => ({ data: null, isPending: false }) },
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean; children: ReactNode }) => {
    delete (rest as { prefetch?: boolean }).prefetch;
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
}));
const drawn = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => Promise<{ ok: boolean; dataUrl: string }>>(() =>
    Promise.resolve({ ok: true, dataUrl: "data:," }),
  ),
);
vi.mock("@/lib/community/thumbs", () => ({ renderPatternThumb: drawn }));
vi.mock("./SandboxPreview", () => ({ default: () => null }));
// Near enough for a still, not for a sandbox. scrolledTo() moves the card.
const observers = new Set<{ margin: string; tell: (near: boolean) => void }>();
vi.stubGlobal(
  "IntersectionObserver",
  class {
    private readonly entry: { margin: string; tell: (near: boolean) => void };
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void, init: { rootMargin: string }) {
      this.entry = { margin: init.rootMargin, tell: (near) => callback([{ isIntersecting: near }]) };
    }
    observe() {
      observers.add(this.entry);
      if (this.entry.margin === STILL_MARGIN) this.entry.tell(true);
    }
    disconnect() {
      observers.delete(this.entry);
    }
  },
);
function scrolledTo(near: boolean) {
  act(() => {
    for (const { margin, tell } of [...observers]) if (margin === STILL_MARGIN) tell(near);
  });
}

const ITEM: PatternCardItem = {
  id: "p1",
  title: "Tide",
  code: "// @knobs Hue=0..1, Speed=0..10, Mode=0..4, Brightness=0..100\nfunction draw(display) {}",
  parentId: null,
  createdAt: "2026-09-01T00:00:00.000Z",
  username: "dora",
  displayUsername: "dora",
  likeCount: 0,
  forkCount: 0,
  hasCpp: false,
  visibility: "public",
  deckCount: 0,
  viewerLiked: false,
};
const START = knobSetupFromCode(ITEM.code).values;

function show(item: PatternCardItem = ITEM) {
  const { container } = render(<PatternCard item={item} />);
  const card = screen.getByRole("link");
  const pane = container.querySelector<HTMLElement>(".cardThumb")!;
  const overlay = container.querySelector<HTMLElement>(".knobOverlay")!;
  // 200 x 400, so K1 to K4 take 50px each.
  pane.getBoundingClientRect = () => new DOMRect(0, 0, 200, 400);
  /** Puts the pointer over a knob, `down` of the way down the screen. */
  const point = (knob: number, down = 0.8) => {
    fireEvent.mouseEnter(pane);
    fireEvent.mouseMove(pane, { clientX: 50 * knob + 25, clientY: 400 * down });
  };
  /** True when the page got the wheel. */
  const wheel = (target: Element, init: WheelEventInit) => {
    const event = createEvent.wheel(target, init);
    fireEvent(target, event);
    return !event.defaultPrevented;
  };
  return { card, pane, overlay, point, wheel };
}

describe("the wheel on a wall card", () => {
  it("turns the knob under the pointer, anywhere on the screen, and the page stays", () => {
    const { card, pane, overlay, point, wheel } = show();
    point(3, 0.1);
    expect(overlay).toHaveTextContent("K4 Brightness");
    expect(wheel(pane, { deltaY: -100 })).toBe(false);
    point(3, 0.9);
    expect(wheel(pane, { deltaY: -100 })).toBe(false);
    const turned = [...START];
    turned[3] += 8;
    expect(card).toHaveAttribute("href", `/community/p/p1?k=${turned.join(",")}`);
    // Back where it was, the address needs no knobs.
    wheel(pane, { deltaY: 100 });
    wheel(pane, { deltaY: 100 });
    expect(card).toHaveAttribute("href", "/community/p/p1");
  });

  it("turns the knob under a still pointer when the page scrolls a card to it", () => {
    const { card, pane, overlay, wheel } = show();
    // Chrome sends no move then, only the enter.
    fireEvent.mouseEnter(pane, { clientX: 175, clientY: 320 });
    expect(overlay).toHaveTextContent("K4 Brightness");
    expect(overlay).toHaveClass("overlayTop");
    wheel(pane, { deltaY: -100 });
    expect(card.getAttribute("href")).toContain(`,${START[3] + 4}`);
  });

  it("turns nothing on the title, and the page stays there too", () => {
    const { card, wheel } = show();
    expect(wheel(screen.getByText("Tide"), { deltaY: 100 })).toBe(false);
    expect(card).toHaveAttribute("href", "/community/p/p1");
  });

  it("answers a touchpad's swipe at once, then turns a notch for every 40px", () => {
    const { card, pane, point, wheel } = show();
    point(3);
    wheel(pane, { deltaY: -4 });
    expect(card.getAttribute("href")).toContain(`,${START[3] + 4}`);
    for (let step = 0; step < 9; step++) expect(wheel(pane, { deltaY: -4 })).toBe(false);
    expect(card.getAttribute("href")).toContain(`,${START[3] + 4}`);
    wheel(pane, { deltaY: -4 });
    expect(card.getAttribute("href")).toContain(`,${START[3] + 8}`);
  });

  it("leaves Ctrl + wheel to the wall's zoom, and a scroll already under way to the page", () => {
    const { pane, overlay, point, wheel } = show();
    point(1);
    expect(wheel(pane, { deltaY: 100, ctrlKey: true })).toBe(true);
    expect(wheel(pane, { deltaY: 100, cancelable: false })).toBe(true);
    expect(overlay).toHaveTextContent(`K2 Speed${START[1]}`);
  });

  it("is the page's on a phone's card, which has no knobs", () => {
    const { container } = render(<PatternCard item={ITEM} interactive={false} />);
    const pane = container.querySelector<HTMLElement>(".cardThumb")!;
    const event = createEvent.wheel(pane, { deltaY: 100 });
    fireEvent(pane, event);
    expect(event.defaultPrevented).toBe(false);
    expect(container.querySelector(".knobOverlay")).toBeNull();
  });
});

describe("the knobs over a card", () => {
  it("show on the screen and not on the title", () => {
    const { card, pane, overlay, point } = show();
    expect(overlay).toHaveStyle({ opacity: 0 });
    point(0);
    expect(overlay).toHaveStyle({ opacity: 1 });
    fireEvent.mouseLeave(pane, { relatedTarget: screen.getByText("Tide") });
    expect(overlay).toHaveStyle({ opacity: 0 });
    fireEvent.mouseLeave(card);
    expect(overlay).toHaveStyle({ opacity: 0 });
  });

  it("keep to the half the pointer is not in, and the buttons to the half it is", () => {
    const { overlay, point } = show();
    const heart = screen.getByRole("button", { name: "Like this pattern" });
    point(0, 0.2);
    expect(overlay).toHaveClass("overlayBottom");
    expect(heart).toHaveClass("deckTop");
    point(0, 0.8);
    expect(overlay).toHaveClass("overlayTop");
    expect(heart).toHaveClass("deckBottom");
  });
});

describe("a card's still", () => {
  it("is asked for near the screen, and withdrawn when the card scrolls away first", async () => {
    drawn.mockClear();
    drawn.mockImplementationOnce(() => new Promise(() => {}));
    show();
    const waiting = drawn.mock.lastCall?.[2] as AbortSignal;
    expect(waiting.aborted).toBe(false);
    scrolledTo(false);
    expect(waiting.aborted).toBe(true);
    expect(drawn).toHaveBeenCalledTimes(1);
    scrolledTo(true);
    await screen.findByAltText("Tide preview");
    expect(drawn).toHaveBeenCalledTimes(2);
    // Drawn, it keeps its still however far it goes.
    scrolledTo(false);
    scrolledTo(true);
    expect(drawn).toHaveBeenCalledTimes(2);
  });

  it("is drawn again after a knob turned, and not after a pointer that only crossed", async () => {
    drawn.mockClear();
    const { card, pane, point, wheel } = show();
    await screen.findByAltText("Tide preview");
    expect(drawn).toHaveBeenCalledTimes(1);
    fireEvent.mouseEnter(card);
    fireEvent.mouseLeave(card);
    expect(drawn).toHaveBeenCalledTimes(1);
    point(0);
    wheel(pane, { deltaY: -100 });
    expect(drawn).toHaveBeenCalledTimes(1);
    fireEvent.mouseLeave(card);
    expect(drawn).toHaveBeenCalledTimes(2);
    expect((drawn.mock.lastCall?.[1] as number[])[0]).toBeCloseTo(START[0] + 0.04);
  });
});
