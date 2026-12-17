import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { COPY } from "../copy";
import { BUILD_GUIDE_MD } from "../copy/build";
import { useGuideStore } from "../store";
import { stageLoad } from "../ui/stageLoad";
import BuildGuide from "./BuildGuide";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));

beforeEach(() => {
  window.history.replaceState(null, "", "/guide/build#solder-3");
  stageLoad.set({ ready: true, benchReady: true });
});

afterEach(() => {
  stageLoad.set({ ready: false, benchReady: false, failed: false });
  window.history.replaceState(null, "", "/");
  useGuideStore.setState(useGuideStore.getInitialState());
});

it("opens a bookmarked step with its warning, its neighbours and the matching 3D scene", () => {
  render(<BuildGuide lang="en" />);
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByRole("complementary")).toHaveTextContent("long lead");
  expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "#solder-2");
  expect(screen.getByRole("link", { name: /Next/ })).toHaveAttribute("href", "#solder-4");
  expect(useGuideStore.getState()).toMatchObject({ page: "build", scene: "solder", step: 2, cardIn: true });
});

it("opens the instructions when leaving an enlarged step, including on browser Back", () => {
  render(<BuildGuide lang="ko" />);
  fireEvent.click(screen.getByRole("button", { name: "3D 크게 보기" }));
  expect(screen.getByRole("main")).toHaveAttribute("data-expanded", "true");
  for (const hash of ["#wire-2", "#solder-3"]) {
    history.replaceState(null, "", hash);
    fireEvent.popState(window);
    expect(screen.getByRole("main")).toHaveAttribute("data-expanded", "false");
    expect(screen.getByRole("article")).toHaveAttribute("data-build-step", hash.slice(1));
  }
  expect(within(screen.getByRole("article")).getByRole("link", { name: "C11" })).toHaveAttribute("aria-current", "step");
});

it("keeps the directions available while waiting for the bench and if 3D fails", () => {
  stageLoad.set({ benchReady: false });
  render(<BuildGuide lang="en" />);
  const replay = { name: COPY.en.ui.replay };
  expect(screen.queryByRole("button", replay)).toBeNull();
  expect(screen.getByRole("complementary")).toBeVisible();
  act(() => stageLoad.set({ benchReady: true }));
  expect(screen.getByRole("button", replay)).toBeVisible();
  act(() => stageLoad.set({ failed: true }));
  expect(screen.queryByRole("button", replay)).toBeNull();
  expect(screen.getByRole("link", { name: /Written build guide/ })).toHaveAttribute("href", BUILD_GUIDE_MD);
  expect(screen.getByRole("link", { name: /Next/ })).toHaveAttribute("href", "#solder-4");
});

it("holds the other face until the reader replays or moves to a different step", () => {
  render(<BuildGuide lang="en" />);
  const state = useGuideStore.getState;
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  press("Holes");
  expect(state().buildDetail).toBe(true);
  press("C11");
  expect(state().buildDetail).toBe(false);
  press(COPY.en.ui.replay);
  expect(state().buildDetail).toBeNull();

  press("Holes");
  history.replaceState(null, "", "#solder-4");
  fireEvent.popState(window);
  expect(state().buildDetail).toBeNull();
  press("Pins");
  expect(screen.getByRole("button", { name: "Bodies" })).toBeVisible();
});

it.each(["ko", "en"] as const)("announces the %s warning with the new step", (lang) => {
  render(<BuildGuide lang={lang} />);
  const warning = screen.getByRole("complementary").textContent!;
  const status = screen.getByRole("status");
  expect(status).toHaveAttribute("aria-atomic", "true");
  expect(status).toHaveTextContent(lang === "ko" ? "주의." : "Warning.");
  expect(status).toHaveTextContent(warning);
});

it.each(["en", "ko"] as const)("takes an assembled board straight to the knobs in %s", (lang) => {
  history.replaceState(null, "", "#next");
  const path = lang === "en" ? "/guide/play" : "/guide/play/ko";
  render(<BuildGuide lang={lang} />);
  const links = within(screen.getByRole("article")).getAllByRole("link");
  expect(links.slice(0, 4).map((link) => link.getAttribute("href")))
    .toEqual(["", "#knobs", "#patterns", "#console"].map((hash) => path + hash));
  const controls = screen.getByRole("navigation", { name: lang === "ko" ? "가이드 · 조립" : "The guide · Build" });
  const play = within(controls).getByRole("link", { name: lang === "ko" ? /02 노브/ : /02 Knobs/ });
  expect(play).toHaveAttribute("href", path + "#knobs");
});
