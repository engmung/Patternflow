// A deck's page opens on its patterns. The steps for installing from a file
// stood 324px tall on a phone between the buttons and the first of them, and
// ahead of what the author had written.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PatternCardItem } from "@/components/community/PatternCard";
import DeckDetailClient, { type DeckView } from "./DeckDetailClient";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/posthogEvents", () => ({ captureEvent: vi.fn() }));
vi.mock("@/components/community/PatternCard", () => ({
  default: ({ item }: { item: PatternCardItem }) => <div>{item.title}</div>,
}));

const DECK: DeckView = {
  id: "d1",
  title: "Night set",
  description: "Slow ones for after dinner.",
  visibility: "public",
  hiddenAt: null,
  performanceJson: null,
  createdAt: "2026-10-01T00:00:00.000Z",
  username: "dora",
  displayUsername: "dora",
  likeCount: 0,
  viewerLiked: false,
};
const PATTERN: PatternCardItem = {
  id: "p1",
  title: "Tide",
  code: "",
  parentId: null,
  createdAt: "2026-09-01T00:00:00.000Z",
  username: "dora",
  displayUsername: "dora",
  likeCount: 0,
  forkCount: 0,
  hasCpp: false,
  visibility: "public",
  deckCount: 1,
};

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const show = () =>
  render(
    <DeckDetailClient
      deck={DECK}
      items={[{ position: 0, patternId: "p1", titleSnapshot: "Tide", gap: null, pattern: PATTERN }]}
    />,
  );
const steps = () => screen.getByText("Install from a file").closest("details")!;
/** Whether `a` comes before `b` on the page. */
const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("a deck's page", () => {
  it("says what the deck is before how to install it from a file", () => {
    show();
    const words = screen.getByText("Slow ones for after dinner.");
    expect(before(screen.getByRole("heading", { name: "Night set" }), words)).toBe(true);
    expect(before(words, steps())).toBe(true);
    expect(before(steps(), screen.getByText("Tide"))).toBe(true);
  });

  it("keeps the file's steps shut until they are asked for, or the .zip is", () => {
    show();
    expect(steps().open).toBe(false);
    expect(screen.getByText("Show the steps")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download .zip" }));
    expect(steps().open).toBe(true);
    expect(screen.getByText("Hide the steps")).toBeInTheDocument();
  });

  it("answers a button beside the buttons", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Not found." }, { status: 404 })));
    show();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy into my deck" }));
    });
    const answer = screen.getByText(/^Nothing to copy/);
    expect(before(answer, screen.getByText("Slow ones for after dinner."))).toBe(true);
  });
});
