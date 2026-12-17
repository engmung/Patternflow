import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Path, Tube } from "./cable";

function lead(bend = 1) {
  const path = new Path(3);
  path.points[1].set(1, bend, 0);
  path.points[2].set(2, 0, 0);
  path.touch();
  return path;
}

const wire = (radius = 0.07) => new Tube(12, 8, radius, new THREE.MeshBasicMaterial());

describe("power leads", () => {
  it("can hide and reveal a wire without resampling its curve or uploading its buffers", () => {
    const path = lead();
    const tube = wire();
    tube.update(path);
    const lengths = path.curve.getLengths();
    const { position, normal } = tube.geometry.attributes;
    path.touch();
    tube.update(path, 0);
    expect(tube.mesh.visible).toBe(false);
    tube.update(path, 0.75, 0.25);
    expect(tube.mesh.visible).toBe(true);
    expect(tube.geometry.drawRange).toEqual({ start: 3 * 8 * 6, count: 6 * 8 * 6 });
    expect(path.curve.getLengths()).toBe(lengths);
    expect(position).toMatchObject({ version: 1 });
    expect(normal).toMatchObject({ version: 1 });
  });

  it("follows the bend on a replay even with both ends fixed", () => {
    const path = lead();
    const tube = wire();
    tube.update(path);
    for (const bend of [2, 1]) {
      path.points[1].y = bend;
      path.touch();
      tube.update(path);
      const fresh = wire();
      fresh.update(lead(bend));
      for (const attr of ["position", "normal"]) {
        expect(tube.geometry.attributes[attr].array).toEqual(fresh.geometry.attributes[attr].array);
      }
    }
  });

  it("rebuilds for a different path at the same version and for a change of radius", () => {
    const tube = wire();
    tube.update(lead());
    const path = lead(-1);
    tube.update(path);
    expect(tube.geometry.attributes.position).toMatchObject({ version: 2 });
    tube.setRadius(0.18);
    tube.update(path);
    const fresh = wire(0.18);
    fresh.update(path);
    expect(tube.geometry.attributes.position.array).toEqual(fresh.geometry.attributes.position.array);
  });
});
