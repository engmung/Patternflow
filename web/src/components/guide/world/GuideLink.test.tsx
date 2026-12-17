import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type Link from "next/link";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useGuideStore } from "../store";
import GuideLink, { LEAVE_MS } from "./GuideLink";
import { useGuidePage } from "./usePage";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, onNavigate, children }: ComponentProps<typeof Link>) => (
    <a href={String(href)} onClick={(e) => { e.preventDefault(); onNavigate?.(e); }}>{children}</a>
  ),
}));

afterEach(() => {
  vi.useRealTimers();
  push.mockClear();
  history.replaceState(null, "", "/");
  useGuideStore.setState(useGuideStore.getInitialState());
});

it("puts the current chapter or step in the language link itself, leaving saved links alone", () => {
  const s = useGuideStore.getState();
  s.enterPage("make", "ko");
  render(<>
    <GuideLink to="make" lang="en" keepPlace>English</GuideLink>
    <GuideLink to="build" lang="ko" anchor="#solder-3">Resume</GuideLink>
  </>);
  const language = screen.getByRole("link", { name: "English" });
  expect(language).toHaveAttribute("href", "/guide/make");
  act(() => s.setScroll("lab", 0, 0, false));
  expect(language).toHaveAttribute("href", "/guide/make#lab");
  act(() => s.setScroll("lab", 0.6, 6));
  expect(language).toHaveAttribute("href", "/guide/make#lab-7");
  act(() => s.setScroll("next", 0, 0));
  expect(language).toHaveAttribute("href", "/guide/make#next");
  expect(screen.getByRole("link", { name: "Resume" })).toHaveAttribute("href", "/guide/build/ko#solder-3");
});

it("keeps the route state on native step links without changing the deep link or adding a visit", () => {
  const route = { page: "조립", saved: { id: 12 } };
  history.replaceState(route, "", "/guide/build/ko?gq=2#solder-4");
  renderHook(() => useGuidePage("build", "ko"));
  expect(location.hash).toBe("#solder-4");
  history.pushState(null, "", "#case-1");
  const visits = history.length;
  fireEvent.popState(window);
  expect(history.state).toEqual(route);
  expect(history.length).toBe(visits);
  expect(location.pathname + location.search + location.hash).toBe("/guide/build/ko?gq=2#case-1");

  const newer = { page: "updated" };
  history.replaceState(newer, "", "#case-2");
  fireEvent.popState(window);
  expect(history.state).toEqual(newer);
  history.replaceState(null, "", "#case-3");
  fireEvent(window, new HashChangeEvent("hashchange"));
  expect(history.state).toEqual(newer);
});

it.each(["/guide/play#flash-3", "/guide/play/ko?other=1#flash-3"])("never transfers state to %s", (url) => {
  history.replaceState({ saved: 1 }, "", "/guide/play/ko#flash-2");
  renderHook(() => useGuidePage("play", "ko"));
  history.replaceState(null, "", url);
  fireEvent.popState(window);
  expect(history.state).toBeNull();
});

it("cancels the delayed language switch on Back and still follows the next request", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  renderHook(() => useGuidePage("audio", "en"));
  useGuideStore.getState().setScroll("mic", 0.2, 1);
  render(<GuideLink to="audio" lang="ko" keepPlace>한국어</GuideLink>);
  const link = screen.getByRole("link");
  fireEvent.click(link);
  expect(useGuideStore.getState().leaving).toBe("audio");
  fireEvent.popState(window);
  vi.advanceTimersByTime(LEAVE_MS);
  expect(push).not.toHaveBeenCalled();
  expect(useGuideStore.getState().leaving).toBeNull();
  fireEvent.click(link);
  vi.advanceTimersByTime(LEAVE_MS);
  expect(push).toHaveBeenCalledWith("/guide/audio/ko#mic-2");
});
