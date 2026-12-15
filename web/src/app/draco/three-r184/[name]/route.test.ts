import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DRACO_DECODER } from "@/components/3d/caseModels";
import { DRACO_FILES, DRACO_URL } from "@/components/guide/stage/files";
import { generateStaticParams, GET } from "./route";

// The URLs are immutable. If the decoder changes, give all its files a
// new directory so an old wrapper never gets a different WASM module.
const root = "/draco/three-r184/";
const scripts = {
  "draco_wasm_wrapper.js": "8bb2952d2ba7d67e1414f8df819410cb0434a666be53f671fff75f68843d76f6",
  "draco_decoder.js": "8625489da79a805f4f2a7d511c3e52d8b4085608a9d2a4d5f4f9de5db0aea04f",
};

function get(name: string) {
  return GET(new Request(`https://patternflow.work${root}${name}`), { params: Promise.resolve({ name }) });
}

describe("Draco glTF decoder", () => {
  it("serves the guide and the preview from the same local path", () => {
    expect(DRACO_DECODER).toBe(root);
    expect(DRACO_URL).toBe(root);
    expect(DRACO_FILES).toEqual([root + "draco_wasm_wrapper.js", root + "draco_decoder.wasm"]);
  });

  it("preloads only the JavaScript decoder without WebAssembly", async () => {
    vi.resetModules();
    vi.stubGlobal("WebAssembly", undefined);
    try {
      const files = await import("@/components/guide/stage/files");
      expect(files.DRACO_FILES).toEqual([root + "draco_decoder.js"]);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it("prerenders just the two unmodified scripts", async () => {
    expect(generateStaticParams()).toEqual(Object.keys(scripts).map((name) => ({ name })));
    for (const [name, digest] of Object.entries(scripts)) {
      const res = await get(name);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/^text\/javascript/);
      expect(res.headers.get("cache-control")).toContain("immutable");
      expect(createHash("sha256").update(new Uint8Array(await res.arrayBuffer())).digest("hex")).toBe(digest);
    }
  });

  it("ships the matching WASM and license in public", () => {
    const dir = path.join(process.cwd(), "public", root);
    const wasm = readFileSync(path.join(dir, "draco_decoder.wasm"));
    const source = readFileSync("node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm");
    expect(wasm.equals(source)).toBe(true);
    expect(WebAssembly.validate(wasm)).toBe(true);
    expect(readFileSync(path.join(dir, "LICENSE"), "utf8")).toContain("Apache License");
  });

  it.each(["draco_encoder.js", "../draco_decoder.js", "constructor"])("rejects %s", async (name) => {
    expect((await get(name)).status).toBe(404);
  });
});
