// The wall's search box. What matters is what a person typing into it sees:
// the URL moves once per pause (replaced, never pushed), the box keeps focus
// and every character when the server's answer remounts the list under it,
// and a search the box did not start — the nav's Patterns tab — clears it.

import { act, fireEvent, render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOBILE_FEED_VIEW, SLOT_DEFAULT } from "@/lib/community/feedView";
import CommunityFeedClient from "./CommunityFeedClient";
import type { PatternCardItem } from "./PatternCard";

const replace = vi.fn();
const push = vi.fn();
let search = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push, refresh: vi.fn() }),
  usePathname: () => "/community/patterns",
  useSearchParams: () => search,
}));

// An anchor that calls onNavigate on a click, as Link does before it goes.
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    onNavigate,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    scroll?: boolean;
    onNavigate?: (event: { preventDefault: () => void }) => void;
    children: ReactNode;
  }) => {
    // `scroll` is Link's own prop, not an attribute an anchor takes.
    delete (rest as { scroll?: boolean }).scroll;
    return (
      <a
        href={href}
        {...rest}
        onClick={(event) => {
          event.preventDefault();
          onNavigate?.(event);
        }}
      >
        {children}
      </a>
    );
  },
}));

// The card runs pattern code in sandboxes; these tests read a title, and press
// the link with the heart inside it.
vi.mock("./PatternCard", () => ({
  default: ({ item }: { item: PatternCardItem }) => (
    <a data-testid="card" href={`/community/p/${item.id}`}>
      {item.title}
      <button type="button" aria-label="Like" />
    </a>
  ),
}));

const card = (id: string, title: string): PatternCardItem => ({
  id,
  title,
  code: "",
  parentId: null,
  createdAt: "2026-09-01T00:00:00.000Z",
  username: "someone",
  displayUsername: "someone",
  likeCount: 0,
  forkCount: 0,
  hasCpp: false,
  visibility: "public",
  deckCount: 0,
});

beforeEach(() => {
  // Only the debounce's clock: test/setup.ts pins requestAnimationFrame as a
  // read-only no-op, which a full fake-timer install tries to overwrite.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  search = new URLSearchParams("sort=top&page=3");
  replace.mockReset();
  push.mockReset();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  // A full first batch (total = items) never asks for more, so any fetch is a bug.
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("the wall should not fetch here"))),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const box = () => screen.getByRole("searchbox");

describe("wall search", () => {
  it("replaces the URL once per pause, keeping the sort and dropping old pager params", () => {
    render(<CommunityFeedClient items={[card("a", "Aurora")]} total={1} sort="top" />);
    fireEvent.change(box(), { target: { value: "w" } });
    fireEvent.change(box(), { target: { value: "wa" } });
    fireEvent.change(box(), { target: { value: "wave " } });
    act(() => vi.advanceTimersByTime(299));
    expect(replace).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/community/patterns?sort=top&q=wave", { scroll: false });
    expect(push).not.toHaveBeenCalled();
  });

  it("runs at once on Enter, and not again when the pause runs out", () => {
    render(<CommunityFeedClient items={[card("a", "Aurora")]} total={1} sort="top" />);
    fireEvent.change(box(), { target: { value: "@dora" } });
    fireEvent.submit(box().closest("form")!);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace.mock.calls[0][0]).toBe("/community/patterns?sort=top&q=%40dora");
    act(() => vi.advanceTimersByTime(1000));
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("keeps focus and later typing when the answer remounts the list", () => {
    const { rerender } = render(
      <CommunityFeedClient items={[card("a", "Aurora"), card("b", "Wave")]} total={2} sort="top" />,
    );
    const input = box();
    input.focus();
    fireEvent.change(input, { target: { value: "wave" } });
    act(() => vi.advanceTimersByTime(300));
    // Typed on while the server was answering "wave".
    fireEvent.change(input, { target: { value: "waves" } });

    rerender(<CommunityFeedClient items={[card("b", "Wave")]} total={1} sort="top" q="wave" />);
    expect(box()).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input).toHaveValue("waves");
    expect(screen.getAllByTestId("card").map((node) => node.textContent)).toEqual(["Wave"]);
    expect(screen.getByText("1 match for “wave”")).toBeInTheDocument();
  });

  it("follows a search it did not start", () => {
    const { rerender } = render(
      <CommunityFeedClient items={[card("b", "Wave")]} total={1} sort="top" q="wave" />,
    );
    expect(box()).toHaveValue("wave");
    // The nav's Patterns tab: same wall, no ?q=.
    rerender(<CommunityFeedClient items={[card("a", "Aurora")]} total={1} sort="top" />);
    expect(box()).toHaveValue("");
    expect(screen.getByText("1 pattern")).toBeInTheDocument();
  });

  it("still runs a search on Enter after its address was discarded", () => {
    const props = { items: [card("a", "Aurora")], total: 1, sort: "top" };
    const { rerender } = render(<CommunityFeedClient {...props} />);
    fireEvent.change(box(), { target: { value: "a" } });
    act(() => vi.advanceTimersByTime(300));
    expect(replace).toHaveBeenCalledTimes(1);
    // The nav's Patterns tab was clicked before the server answered: the
    // replace is thrown away and the page renders again with no ?q=.
    rerender(<CommunityFeedClient {...props} />);
    expect(box()).toHaveValue("a");
    fireEvent.submit(box().closest("form")!);
    expect(replace).toHaveBeenCalledTimes(2);
    expect(replace.mock.calls[1][0]).toBe("/community/patterns?sort=top&q=a");
  });

  it("drops a keystroke still waiting when the address moves elsewhere", () => {
    search = new URLSearchParams("sort=top&q=x");
    const { rerender } = render(
      <CommunityFeedClient items={[card("b", "Xylo")]} total={1} sort="top" q="x" />,
    );
    fireEvent.change(box(), { target: { value: "xb" } });
    act(() => vi.advanceTimersByTime(100));
    // The Patterns tab, mid-pause.
    search = new URLSearchParams("sort=top");
    rerender(<CommunityFeedClient items={[card("a", "Aurora")]} total={1} sort="top" />);
    expect(box()).toHaveValue("");
    act(() => vi.advanceTimersByTime(1000));
    expect(replace).not.toHaveBeenCalled();
  });

  it("says when nothing matches, and clears from there", () => {
    search = new URLSearchParams("q=zzz&hw=1");
    render(<CommunityFeedClient items={[]} total={0} hardwareOnly q="zzz" />);
    expect(screen.getByText("Nothing matches “zzz”.")).toBeInTheDocument();
    expect(screen.getByText(/Only flashable patterns were searched/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(box()).toHaveValue("");
    expect(replace).toHaveBeenCalledWith("/community/patterns?hw=1", { scroll: false });
  });

  it("offers Oldest, and every tab keeps the search", () => {
    search = new URLSearchParams("q=wave");
    render(<CommunityFeedClient items={[card("b", "Wave")]} total={1} q="wave" />);
    expect(screen.getByRole("link", { name: "Oldest" })).toHaveAttribute(
      "href",
      "/community/patterns?q=wave&sort=old",
    );
    expect(screen.getByRole("link", { name: "Newest" })).toHaveAttribute(
      "href",
      "/community/patterns?q=wave",
    );
  });
});

// The server cannot know the screen, so whatever it renders is what a phone
// paints until the page has run. When that markup carried a column count, a
// phone drew six 46px columns and then three 114px ones.
describe("the Random tab", () => {
  const random = () => screen.getByRole("link", { name: "Random" });

  it("deals a new seed on every press, and keeps the search and the filter", () => {
    search = new URLSearchParams("sort=random&seed=5&hw=1&q=wave");
    render(
      <CommunityFeedClient items={[card("a", "Wave")]} total={1} sort="random" seed={5} hardwareOnly q="wave" />,
    );
    const roll = vi.spyOn(Math, "random");
    roll.mockReturnValueOnce(0.25);
    fireEvent.click(random());
    expect(push).toHaveBeenLastCalledWith(
      "/community/patterns?sort=random&seed=250000&hw=1&q=wave",
      { scroll: false },
    );
    roll.mockReturnValueOnce(0.5);
    fireEvent.click(random());
    expect(push.mock.lastCall?.[0]).toBe("/community/patterns?sort=random&seed=500000&hw=1&q=wave");
    roll.mockRestore();
    expect(replace).not.toHaveBeenCalled();
  });

  it("leaves the seed behind when another order is picked", () => {
    search = new URLSearchParams("sort=random&seed=5");
    render(<CommunityFeedClient items={[card("a", "Aurora")]} total={1} sort="random" seed={5} />);
    expect(random()).toHaveAttribute("aria-current", "true");
    // The address a new tab opens has no seed; the server deals that one.
    expect(random()).toHaveAttribute("href", "/community/patterns?sort=random");
    fireEvent.click(screen.getByRole("link", { name: "Most liked" }));
    expect(push).toHaveBeenCalledWith("/community/patterns?sort=top", { scroll: false });
    fireEvent.click(screen.getByRole("link", { name: "Newest" }));
    expect(push.mock.lastCall?.[0]).toBe("/community/patterns");
  });

  it("asks for the next batch with the seed the wall was dealt with", async () => {
    vi.useRealTimers();
    const fetched = vi.fn<(url: string) => Promise<Response>>(() =>
      Promise.resolve(Response.json({ items: [card("b", "Wave")], total: 2 })),
    );
    vi.stubGlobal("fetch", fetched);
    search = new URLSearchParams("sort=random&seed=42");
    render(<CommunityFeedClient items={[card("a", "Aurora")]} total={2} sort="random" seed={42} />);
    expect(await screen.findByText("Wave")).toBeInTheDocument();
    const asked = new URL(fetched.mock.calls[0][0], "http://wall").searchParams;
    expect(asked.get("sort")).toBe("random");
    expect(asked.get("seed")).toBe("42");
    expect(asked.get("offset")).toBe("1");
  });
});

describe("the place a pattern is opened from", () => {
  const kept = () => Object.keys(sessionStorage).filter((key) => key.startsWith("pf-feed-place"));

  it("is noted when a pattern opens here, and not for the heart or a new tab", () => {
    sessionStorage.clear();
    vi.stubGlobal("scrollY", 3200);
    render(<CommunityFeedClient items={[card("a", "Tide")]} sort="new" hardwareOnly={false} total={1} seed={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    expect(kept()).toEqual([]);
    fireEvent.click(screen.getByTestId("card"), { ctrlKey: true });
    fireEvent.click(screen.getByTestId("card"), { shiftKey: true });
    expect(kept()).toEqual([]);
    fireEvent.click(screen.getByTestId("card"));
    expect(kept()).toHaveLength(1);
    expect(JSON.parse(sessionStorage.getItem(kept()[0])!)).toEqual({ count: 1, y: 3200 });
    sessionStorage.clear();
  });
});

describe("the wall's first paint", () => {
  const grid = (root: ParentNode) => root.querySelector<HTMLElement>(".feedGrid")!;

  it("leaves the column count to the stylesheet in the server's markup", () => {
    const html = renderToString(
      <CommunityFeedClient items={[card("a", "Aurora"), card("b", "Wave")]} total={2} />,
    );
    const host = document.createElement("div");
    host.innerHTML = html;
    expect(grid(host).className).toBe("feedGrid feedWall");
    expect(grid(host).style.gridTemplateColumns).toBe("");
    expect(grid(host).style.getPropertyValue("--feed-slot")).toBe(`${SLOT_DEFAULT}px`);
  });

  it("still leaves it there once a phone has said it is one", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: true,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    const { container } = render(
      <CommunityFeedClient items={[card("a", "Aurora"), card("b", "Wave")]} total={2} />,
    );
    expect(grid(container)).toHaveAttribute("data-view", "small");
    expect(grid(container).style.gridTemplateColumns).toBe("");
    expect(grid(container).style.getPropertyValue("--feed-slot")).toBe(`${MOBILE_FEED_VIEW.slot}px`);
  });
});

// "Liked" is the viewer's own list. Empty, it used to borrow the wall's panel
// and say nobody had hung anything, over a wall that had thirty patterns.
describe("an empty Liked tab", () => {
  it("says nothing is liked yet and links back to the wall", () => {
    search = new URLSearchParams("sort=liked");
    render(<CommunityFeedClient items={[]} total={0} sort="liked" signedIn />);
    expect(screen.getByText("You haven't liked a pattern yet.")).toBeInTheDocument();
    expect(screen.getByText(/Press the heart on a pattern and it is kept here/)).toBeInTheDocument();
    expect(screen.queryByText("Nobody has hung anything here yet.")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Pattern Lab/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse the wall →" })).toHaveAttribute(
      "href",
      "/community/patterns",
    );
  });

  it("drops only the filter when none of the likes is flashable", () => {
    search = new URLSearchParams("sort=liked&hw=1");
    render(<CommunityFeedClient items={[]} total={0} sort="liked" hardwareOnly signedIn />);
    expect(screen.getByText("None of the patterns you liked is flashable yet.")).toBeInTheDocument();
    expect(screen.queryByText("Nothing flashable yet.")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Every pattern you liked →" })).toHaveAttribute(
      "href",
      "/community/patterns?sort=liked",
    );
  });

  it("asks a signed-out visitor to sign in, and keeps the filter on the way back", () => {
    search = new URLSearchParams("sort=liked&hw=1&page=2");
    render(<CommunityFeedClient items={[]} total={0} sort="liked" hardwareOnly />);
    expect(screen.getByText("Sign in to see the patterns you liked.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse the wall →" })).toHaveAttribute(
      "href",
      "/community/patterns?hw=1",
    );
  });

  it("says a search ran over the likes only", () => {
    search = new URLSearchParams("sort=liked&q=zzz");
    render(<CommunityFeedClient items={[]} total={0} sort="liked" signedIn q="zzz" />);
    expect(screen.getByText("Nothing matches “zzz”.")).toBeInTheDocument();
    expect(screen.getByText(/Only the patterns you liked were searched/)).toBeInTheDocument();
  });

  it("leaves the empty wall's own panel alone", () => {
    search = new URLSearchParams();
    render(<CommunityFeedClient items={[]} total={0} signedIn />);
    expect(screen.getByText("Nobody has hung anything here yet.")).toBeInTheDocument();
    expect(screen.queryByText(/Only the patterns you liked/)).not.toBeInTheDocument();
  });
});
