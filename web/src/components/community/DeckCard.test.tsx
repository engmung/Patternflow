// The heart on a deck's card. The card is one link, so a press on the heart
// has to stay a press on the heart: it must not open the deck, and signed out
// it asks for a sign-in over the page instead of inside the link.

import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeckCardItem } from "@/lib/community/cardTypes";
import DeckCard from "./DeckCard";

const auth = vi.hoisted(() => ({ session: null as unknown }));
vi.mock("@/lib/community/auth-client", () => ({
  authClient: { useSession: () => ({ data: auth.session, isPending: false }) },
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("./PatternCanvas", () => ({ default: () => null }));
vi.mock("./AuthModal", () => ({ default: () => <div role="dialog">Sign in</div> }));

const DECK: DeckCardItem = {
  id: "d1",
  title: "Night set",
  description: null,
  visibility: "public",
  createdAt: "2026-10-01T00:00:00.000Z",
  username: "dora",
  displayUsername: "Dora",
  patternCount: 7,
  likeCount: 3,
  viewerLiked: false,
  preview: [],
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  auth.session = { user: { id: "u1", username: "ada" } };
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const heart = (name = "Like this deck") => screen.getByRole("button", { name });

/** Presses the heart. True when the link got the press as well. */
function press(): boolean {
  const button = heart();
  const event = createEvent.click(button);
  fireEvent(button, event);
  return !event.defaultPrevented;
}

describe("a deck's card", () => {
  it("likes the deck without opening it", async () => {
    fetchMock.mockResolvedValue(Response.json({ liked: true, count: 4 }));
    render(<DeckCard deck={DECK} />);
    expect(screen.getByTitle("3 likes").textContent).toBe("LIK 03");

    expect(press()).toBe(false);
    expect((await screen.findByTitle("4 likes")).textContent).toBe("LIK 04");
    expect(heart("Unlike this deck").getAttribute("aria-pressed")).toBe("true");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/community/decks/d1/like");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST" });
  });

  it("opens with the heart lit when the viewer liked it before", () => {
    render(<DeckCard deck={{ ...DECK, viewerLiked: true }} />);
    expect(heart("Unlike this deck").getAttribute("aria-pressed")).toBe("true");
  });

  it("asks for a sign-in over the page, not inside the link", () => {
    auth.session = null;
    render(<DeckCard deck={DECK} />);
    expect(press()).toBe(false);
    expect(screen.getByRole("dialog").closest("a")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTitle("3 likes")).toBeInTheDocument();
  });

  it("rolls back and shows the server's words on a 429", async () => {
    const words = "Too many likes — slow down a moment.";
    fetchMock.mockResolvedValue(Response.json({ error: words }, { status: 429 }));
    render(<DeckCard deck={DECK} />);
    press();
    expect((await screen.findByRole("alert")).textContent).toBe(words);
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByTitle("3 likes")).toBeInTheDocument();
  });

  it("counts nothing until somebody likes it", () => {
    render(<DeckCard deck={{ ...DECK, likeCount: 0 }} />);
    expect(screen.queryByText(/^LIK/)).toBeNull();
  });

  it("names the author with an @, and Basics' publisher without one", () => {
    const { rerender } = render(<DeckCard deck={DECK} />);
    expect(screen.getByText("@Dora")).toBeInTheDocument();
    rerender(<DeckCard deck={{ ...DECK, username: null, displayUsername: null, publisher: "Patternflow" }} />);
    expect(screen.getByText("Patternflow")).toBeInTheDocument();
  });
});
