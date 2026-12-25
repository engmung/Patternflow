// Basics' page is laid out as any deck's, and everything on it works with no
// account and no database row behind it.
//
// It draws all 33 patterns and must not bring the preset list to the browser
// to do it. The card this page replaced did: the source of all 48 presets
// (174,954 bytes, 38,385 gzip) was in the decks page's first load on
// 26 October. The page looks its patterns up on the server and passes them in.
// The walk below follows a component's imports the way the bundler does, so a
// helper that starts importing the presets fails here too.

import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASICS_PACK, packPreviews } from "@/lib/pattern/packs";
import { livePresets } from "@/lib/presets";
import ShippedDeckClient from "./ShippedDeckClient";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/community/auth-client", () => ({
  authClient: { useSession: () => ({ data: null, isPending: false }) },
}));
// The stills and the live previews run pattern code in an iframe.
vi.mock("@/lib/community/thumbs", () => ({ renderPatternThumb: () => new Promise(() => {}) }));
vi.mock("@/components/community/SandboxPreview", () => ({ default: () => null }));
// jsdom has none. No card is ever near the screen here.
vi.stubGlobal(
  "IntersectionObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

const SRC = path.resolve(__dirname, "../../../..");

/** The file an import names, or null for a package, a stylesheet or JSON. */
function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx", ""]) {
    const file = base + ext;
    if (/\.tsx?$/.test(file) && fs.existsSync(file)) return file;
  }
  return null;
}

/** Every source file the browser gets with `entry`, as paths under src/. Type-only imports are erased, so they are skipped. */
function clientGraph(entry: string): string[] {
  const seen = new Set<string>();
  const queue = [path.join(SRC, entry)];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const source = fs.readFileSync(file, "utf8");
    const statements = source.matchAll(
      /(?:^|\n)\s*(?:import|export)\s+(type\s+)?(?:[^;'"]*?\sfrom\s*)?["']([^"']+)["']/g,
    );
    for (const [, typeOnly, spec] of statements) {
      if (typeOnly) continue;
      const next = resolveImport(file, spec);
      if (next) queue.push(next);
    }
    for (const [, spec] of source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
      const next = resolveImport(file, spec);
      if (next) queue.push(next);
    }
  }
  return [...seen].map((file) => path.relative(SRC, file).split(path.sep).join("/"));
}

const PATTERNS = packPreviews(BASICS_PACK, livePresets, BASICS_PACK.order.length);
const show = () =>
  render(<ShippedDeckClient pack={BASICS_PACK} patterns={PATTERNS} likeCount={3} liked={false} />);

afterEach(() => {
  window.localStorage.clear();
});

describe("Basics' page", () => {
  it.each([
    ["app/community/d/[id]/ShippedDeckClient.tsx", "components/community/PatternCard.tsx"],
    ["components/community/DeckCard.tsx", "components/community/PatternCanvas.tsx"],
  ])("does not bring the preset list to the browser with %s", (entry, draws) => {
    const graph = clientGraph(entry);
    // The walk has to reach what it really draws with, or it proves nothing.
    expect(graph).toContain(draws);
    expect(graph.filter((file) => file.startsWith("lib/presets/"))).toEqual([]);
  });

  it("numbers its patterns in the pack's order, each under its author's name", () => {
    show();
    const slots = screen.getAllByRole("listitem").filter((li) => within(li).queryByText("Seunghun LEE"));
    expect(slots).toHaveLength(33);
    expect(slots[0].textContent).toMatch(/^1\D.*Wave Saw/);
    expect(slots[32].textContent).toMatch(/^33\D/);
  });

  // They have no page here, no header to collect and no row to like.
  it("offers no link, + or heart on a pattern, and a like on the deck", () => {
    show();
    expect(document.querySelectorAll('a[href^="/community/p/"]')).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Like this pattern" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add to your deck" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Copy into my deck/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Like this deck" }).textContent).toBe("LIK03");
  });

  it("downloads the pack as it is", () => {
    show();
    const zip = screen.getByRole("link", { name: "Download .zip" });
    expect(zip.getAttribute("href")).toBe("/packs/basics.zip");
    expect(zip).toHaveAttribute("download");
  });

  // Android does not resolve patternflow.local, so the field for the board's
  // address is on the page from the start and Install follows it.
  it("installs to the address typed into the field under it", () => {
    show();
    const install = () => screen.getByRole("link", { name: "Install to my board" }).getAttribute("href")!;
    expect(new URL(install()).host).toBe("patternflow.local");
    expect(new URL(install()).searchParams.get("src")).toBe(`${window.location.origin}/packs/basics.zip`);

    const field = screen.getByRole("textbox", { name: "Board address" });
    expect(field.closest("details")!.open).toBe(true);
    fireEvent.change(field, { target: { value: "192.168.0.20" } });
    expect(new URL(install()).host).toBe("192.168.0.20");
  });
});
