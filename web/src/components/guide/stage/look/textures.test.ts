import { expect, it } from "vitest";
import { ledPanelTexture } from "./ledPanel";
import { grainTexture, layerTexture, setStageFiltering, turnedTexture } from "./textures";

function context(renderer?: string) {
  return {
    getExtension: () => renderer ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null,
    getParameter: () => renderer,
  } as unknown as WebGL2RenderingContext;
}

it("limits the panel and one-row textures only on llvmpipe, even across canvas remounts", () => {
  const textures = [ledPanelTexture(), layerTexture(), turnedTexture()];
  const software = context("ANGLE (Mesa, llvmpipe (LLVM 19.1.7 256 bits), OpenGL ES 3.2)");
  setStageFiltering(software);
  expect(textures.every((t) => t.anisotropy === 1 && t.generateMipmaps)).toBe(true);
  expect(grainTexture().anisotropy).toBe(8);

  const versions = textures.map((t) => t.version);
  setStageFiltering(software);
  expect(textures.map((t) => t.version)).toEqual(versions);

  setStageFiltering(context("Mesa Intel(R) Graphics"));
  expect(textures.every((t) => t.anisotropy === 8)).toBe(true);
  setStageFiltering(software);
  setStageFiltering(context());
  expect(textures.every((t) => t.anisotropy === 8)).toBe(true);
});
