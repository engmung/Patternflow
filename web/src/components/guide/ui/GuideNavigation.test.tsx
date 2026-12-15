import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { pagePath, PAGES } from "../pages";
import { GuideControls } from "./GuideNavigation";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

it.each(["ko", "en"] as const)("follows the guide in the last card in %s", (lang) => {
  for (const [page, to] of [["play", "make"], ["make", "audio"], ["audio", "hub"]] as const) {
    const view = render(<GuideControls page={page} lang={lang} prev="prev" open={vi.fn()} />);
    const name = to === "hub" ? PAGES[page].text(lang).opening.back!.label : PAGES[to].text(lang).name;
    expect(screen.getByRole("link", { name })).toHaveAttribute("href", pagePath(to, lang));
    view.unmount();
  }
});
