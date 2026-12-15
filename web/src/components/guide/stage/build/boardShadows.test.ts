import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { boardShadows } from "./boardShadows";

function surface(name: string) {
  const mesh = new THREE.Mesh();
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function draw(mesh: THREE.Mesh) {
  const args: Parameters<THREE.Mesh["onBeforeRender"]> = [
    {} as THREE.WebGLRenderer,
    new THREE.Scene(),
    new THREE.PerspectiveCamera(),
    mesh.geometry,
    new THREE.MeshBasicMaterial(),
    new THREE.Group(),
  ];
  mesh.onBeforeRender(...args);
  expect(mesh.receiveShadow).toBe(true);
  mesh.onAfterRender(...args);
}

describe("the assembled board during wiring", () => {
  it("leaves the same shadow cache inputs after every camera pass, including replays", () => {
    const pcb = new THREE.Group();
    const layers = ["board", "pads", "silkscreen"].map(surface);
    const socket = surface("U1_socket_pins1-22");
    pcb.add(...layers, socket);
    const devkit = surface("board");
    new THREE.Group().add(devkit, pcb);
    const skip = boardShadows(pcb, new THREE.Group());
    // GuideCanvas and three's VSM both include receivers in the shadow pass.
    const inputs = () => [...layers, socket, devkit].filter((m) => m.castShadow || m.receiveShadow);
    for (let replay = 0; replay < 2; replay++) {
      skip(true);
      const before = layers[0].onBeforeRender;
      for (let pass = 0; pass < 2; pass++) {
        skip(true);
        expect(layers[0].onBeforeRender).toBe(before);
        expect(inputs()).toEqual([socket, devkit]);
        layers.forEach(draw);
        expect(inputs()).toEqual([socket, devkit]);
      }
      skip(false);
      expect(inputs()).toEqual([...layers, socket, devkit]);
    }
  });

  it("replaces only the DevKit board's shadow while it is on the mat", () => {
    const layers = ["board_1", "board_2"].map(surface);
    const board = new THREE.Group().add(...layers);
    board.name = "board";
    const port = surface("usb_port");
    const pivot = new THREE.Group().add(new THREE.Group().add(board, port));
    const skip = boardShadows(new THREE.Group(), pivot);
    expect(pivot.children).toHaveLength(1);
    skip(true);
    const proxy = pivot.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const dispose = [vi.spyOn(proxy.geometry, "dispose"), vi.spyOn(proxy.material, "dispose")];
    skip(true);
    expect(pivot.children).toHaveLength(2);
    expect(proxy.geometry.index?.count).toBe(48 * 3);
    expect(proxy.material).toMatchObject({ colorWrite: false, depthWrite: false });
    expect(proxy.castShadow && port.castShadow).toBe(true);
    layers.forEach(draw);
    expect(layers.every((m) => m.visible && !m.castShadow && !m.receiveShadow)).toBe(true);
    skip(false);
    skip(false);
    expect(pivot.children).toHaveLength(1);
    expect(layers.every((m) => m.castShadow && m.receiveShadow)).toBe(true);
    for (const release of dispose) expect(release).toHaveBeenCalledTimes(1);
  });

  it("preserves the mesh callbacks and restores both flags when handing the device back", () => {
    const pads = surface("pads");
    const calls: boolean[] = [];
    pads.onBeforeRender = pads.onAfterRender = function () {
      calls.push(this.receiveShadow);
    };
    const original = pads.onBeforeRender;
    const skip = boardShadows(new THREE.Group().add(pads), new THREE.Group());
    skip(true);
    draw(pads);
    expect(calls).toEqual([true, true]);
    skip(false);
    expect(pads.castShadow).toBe(true);
    expect(pads.receiveShadow).toBe(true);
    expect(pads.onBeforeRender).toBe(original);
    expect(pads.onAfterRender).toBe(original);
  });
});
