import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { needsFlatten } from "@/lib/lab/flatten";
import { LAB_STORAGE } from "@/lib/lab/persist";
import { codeLayerFromSource, initialLabPreset } from "@/lib/lab/store/shared";
import type { Layer } from "@/lib/lab/types";
import { LAB_COPY } from "../copy/lab";
import { resolveTarget } from "../desk/target";
import type { Beat, BeatCtx } from "../desk/types";
import { LAB_TUTORIAL, stackOf } from "./lab";

// Make · 02 Pattern Lab: the words the pointer aims at in the real Lab, and the UI
// words its cards quote, are still the Lab's (and the community's) own. If
// the Lab renames a button, this fails before the pointer silently hides.

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function sources(dir: string): string {
  let out = "";
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out += sources(p);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out += readFileSync(p, "utf8") + "\n";
  }
  return out;
}

const LAB_UI = ["app/pattern-lab", "lib/lab"].map((d) => sources(path.join(SRC, d))).join("\n");
const COMMUNITY_UI = ["components/community", "app/community"].map((d) => sources(path.join(SRC, d))).join("\n");

/** The Lab's words the tutorial finds controls by (tutorials/lab.ts). */
const AIMED_AT = [
  // dock tabs (panels/registry.tsx titles)
  '"Preview"',
  '"Code"',
  '"Knobs"',
  '"Color Ramp"',
  '"Graphic Export"',
  '"Director"',
  '"Layers"',
  // controls
  'aria-label="Pattern name"',
  "Saved locally",
  "+ Add code layer",
  "Copy prompt",
  "Paste",
  "Pasted ✓",
  "Random ramp",
  'aria-label="Ramp gradient preview"',
  'role="spinbutton"',
  "To hardware",
  'aria-label="Hardware"',
  'aria-label="Close"',
  "Copy the conversion prompt",
  'placeholder="Paste the .h',
  "placeholder={`Paste the namespace L",
  '"Hide layer"',
  '"Show layer"',
  "MASK↓",
  '"JS"',
  "Looks like a header ✓",
  "Next →",
  "← Back to the header",
  "↗ Apply to my Patternflow",
  "+ Code",
  "masks layer below",
  'aria-label="Output size preset"',
  "Save PNG",
  '"▶"',
  "Upload to the community",
  "Share",
];

/** UI words the chapter's cards quote, and where they come from. */
const QUOTED: [string, "lab" | "community"][] = [
  ["name this pattern", "lab"],
  ["Saved locally", "lab"],
  ["Copy prompt", "lab"],
  ["Paste", "lab"],
  ["Color Ramp", "lab"],
  ["Random ramp", "lab"],
  ["To hardware", "lab"],
  ["Copy the conversion prompt", "lab"],
  ["Looks like a header ✓", "lab"],
  ["Next →", "lab"],
  ["↗ Apply to my Patternflow", "lab"],
  ["+ Code", "lab"],
  ["+ Pixel", "lab"],
  ["masks layer below", "lab"],
  ["Opacity", "lab"],
  ["Blend", "lab"],
  ["Graphic Export", "lab"],
  ["Save PNG", "lab"],
  ["● Record", "lab"],
  ["MP4", "lab"],
  ["WebM", "lab"],
  [".pfs", "lab"],
  [".mid", "lab"],
  ["Render…", "lab"],
  ["Upload to the community", "lab"],
  ["Share", "lab"],
  ["Send over Wi-Fi", "community"],
  ["Device address", "community"],
  ["NETWORK screen", "community"],
  ["hold K2", "community"],
  ["Port this pattern (.h)", "community"],
];

describe("02 Pattern Lab: the Lab's own words", () => {
  it.each(AIMED_AT)("the Lab still says %s", (w) => {
    expect(LAB_UI.includes(w)).toBe(true);
  });

  it.each(QUOTED)("the cards quote %s as the UI says it", (w, from) => {
    expect((from === "lab" ? LAB_UI : COMMUNITY_UI).includes(w)).toBe(true);
    const inCopy = (["en", "ko"] as const).some((lang) =>
      LAB_COPY[lang].steps.some((s) => [...s.body, s.warn ?? "", s.fix ?? ""].some((t) => t.includes(w))),
    );
    expect(inCopy, `copy/lab.ts no longer quotes "${w}": drop it from this list`).toBe(true);
  });

  it("tells a layer stack from one pattern as To hardware does (flatten.ts needsFlatten)", () => {
    const one = codeLayerFromSource(initialLabPreset.code, "Code 1").layer;
    const two = codeLayerFromSource(initialLabPreset.code, "Code 2").layer;
    const px = { ...one, type: "pixel" } as unknown as Layer;
    const cases: Layer[][] = [
      [one],
      [two, one],
      [{ ...two, visible: false }, one],
      [{ ...two, role: "mask" }, one],
      [{ ...two, opacity: 0 }, one],
      [{ ...one, opacity: 0.5 }],
      [{ ...one, blend: "multiply" }],
      [{ ...one, blend: "screen" }],
      [{ ...two, opacity: 0 }, { ...one, opacity: 0.5 }],
      [px, one],
      [{ ...px, visible: false }, one],
      [{ ...one, role: "mask" }],
      [{ ...one, visible: false }],
      [],
    ];
    for (const layers of cases) {
      // As the Lab saves them: plain JSON (serialize.ts).
      const saved = JSON.parse(JSON.stringify(layers.map((l) => ({ type: l.type, visible: l.visible, role: l.role, opacity: l.opacity, blend: l.blend }))));
      expect(stackOf(saved)).toBe(needsFlatten(layers));
    }
  });

  it("has a tutorial entry for every step, the pointer never pressing what leaves the browser", () => {
    expect(LAB_TUTORIAL.length).toBe(LAB_COPY.en.steps.length);
    const leaves = /^(Share|↗ Apply to my Patternflow|Upload to the community|Send over Wi-Fi)$/;
    for (const beats of LAB_TUTORIAL) {
      for (const b of beats ?? []) {
        if (b.win === "lab") {
          expect(b.run).toBeUndefined();
          if (typeof b.until === "number") expect(b.do ?? "point").toBe("point");
        }
        const words = typeof b.target === "object" && b.target && "text" in b.target ? b.target.text : null;
        if (typeof words === "string" && leaves.test(words)) {
          expect(b.do ?? "point").toBe("point");
          expect(typeof b.until).toBe("number");
        }
      }
    }
  });
});

describe("the Lab pointer follows the reader's own edits", () => {
  beforeEach(() => {
    // jsdom gives controls a zero-sized box, which the pointer treats as hidden.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 120, 30));
  });

  function context(root: Element, beat: Beat): BeatCtx {
    return {
      lang: "en", el: resolveTarget(root, beat.target), doc: () => document, root: () => root,
      app: () => null, since: 0, memo: new Map(),
    };
  }

  it("points to + Add code layer on a parked canvas, then waits through a cancelled Paste", () => {
    const root = document.createElement("div");
    root.innerHTML = "<button>+ Add code layer</button>";
    const beats = LAB_TUTORIAL[2]!;
    const add = beats.find((b) => resolveTarget(root, b.target))!;
    expect(add.skipIf?.(context(root, add))).toBe(false);
    root.innerHTML = "<button>Copy prompt</button><button>Paste</button>";
    expect(add.skipIf?.(context(root, add))).toBe(true);
    const paste = beats.at(-1)!;
    expect(paste.on).toEqual([]);
    const ctx = context(root, paste);
    expect(ctx.el?.textContent).toBe("Paste");
    expect(paste.skipIf?.(ctx)).toBe(false);
    ctx.el!.textContent = "Pasted ✓";
    expect(paste.skipIf?.(ctx)).toBe(true);
  });

  it("counts a saved answer only on the active code layer", () => {
    const paste = LAB_TUTORIAL[2]!.at(-1)!;
    const ctx = context(document.createElement("div"), paste);
    ctx.app = <T>() => ({ carriesAnswer: (code: string) => code === "answer" }) as T;
    const layers = [{ id: "first", type: "code", code: "answer" }, { id: "second", type: "code", code: "" }];
    const get = vi.spyOn(Storage.prototype, "getItem");
    for (const activeLayerId of ["second", "first"]) {
      get.mockReturnValue(JSON.stringify({ activeLayerId, layers }));
      expect(paste.skipIf?.(ctx)).toBe(activeLayerId === "first");
      expect(get).toHaveBeenCalledWith(LAB_STORAGE.project);
    }
  });

  it("finds a code layer before suggesting which eye to press, even on a direct visit to To hardware", () => {
    const root = document.body;
    root.innerHTML = `<button role="tab" aria-selected="true" aria-controls="layers">Layers</button>
      <div id="layers"><button>+ Code</button><ol></ol></div>`;
    const prepare = LAB_TUTORIAL[5]![0];
    const ctx = context(root, prepare);
    expect(prepare.skipIf?.(ctx)).toBe(false);
    expect(ctx.el?.textContent).toBe("+ Code");
    const layers = root.querySelector("ol")!;
    layers.innerHTML = `<li><button aria-label="Hide layer"></button><span>PX</span></li>
      <li><button aria-label="Hide layer"></button><span>JS</span></li>`;
    const eye = layers.querySelector("button")!;
    expect(resolveTarget(root, prepare.target)).toBe(eye);
    eye.setAttribute("aria-label", "Show layer");
    expect(prepare.skipIf?.(ctx)).toBe(true);
    root.replaceChildren();
  });

  it("waits for Hardware to accept the paste and recognises the longer confirmation for a whole AI reply", () => {
    const root = document.createElement("div");
    root.innerHTML = `<button>Next →</button><div role="dialog" aria-label="Hardware">
      <textarea placeholder="Paste the .h here"></textarea><p></p><button disabled>Next →</button></div>`;
    const beats = LAB_TUTORIAL[6]!;
    const paste = beats.find((b) => b.do === "paste")!;
    const ctx = context(root, paste);
    expect(paste.on).toEqual([]);
    expect(paste.skipIf?.(ctx)).toBe(false);
    const field = root.querySelector("textarea")!;
    field.value = "JavaScript";
    expect(paste.skipIf?.(ctx)).toBe(false);
    expect(typeof paste.say === "function" && paste.say(ctx).ko).toContain("#pragma once");
    field.value = "Here it is\n```cpp\n#pragma once\n```";
    root.querySelector("button[disabled]")!.removeAttribute("disabled");
    const message = root.querySelector("p")!;
    message.textContent = "Looks like a header ✓ The words around it stay out of the .h.";
    expect(paste.skipIf?.(ctx)).toBe(true);
    expect(typeof paste.say === "function" && paste.say(ctx).ko).not.toContain("다시");
    expect(resolveTarget(root, beats[beats.indexOf(paste) + 1].target)).toBe(message);
    expect(resolveTarget(root, beats[beats.indexOf(paste) + 2].target)).toBe(root.querySelector('[role="dialog"] button'));
    field.placeholder = "Paste the namespace L0 { … } block here";
    expect(paste.skipIf?.(ctx)).toBe(false);
    root.querySelector('[role="dialog"]')!.innerHTML = "<button>← Back to the header</button>";
    expect(paste.skipIf?.(ctx)).toBe(true);
  });
});
