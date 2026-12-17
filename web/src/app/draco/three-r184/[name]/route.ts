import { readFileSync } from "node:fs";
import path from "node:path";

// Google Draco's glTF decoder, unchanged from three@0.184.0. Next writes
// the two scripts at build time. The WASM from the same directory goes in
// public/draco/three-r184 because OpenNext caches application/wasm route
// bodies as UTF-8. LICENSE beside it comes from
// https://github.com/google/draco/blob/gltf_2.0_draco_extension/LICENSE
export const dynamic = "force-static";
export const dynamicParams = false;

const scripts = ["draco_wasm_wrapper.js", "draco_decoder.js"];

export function generateStaticParams() {
  return scripts.map((name) => ({ name }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!scripts.includes(name)) return new Response(null, { status: 404 });

  const file = path.join(process.cwd(), "node_modules/three/examples/jsm/libs/draco/gltf", name);
  return new Response(readFileSync(file, "utf8"), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
