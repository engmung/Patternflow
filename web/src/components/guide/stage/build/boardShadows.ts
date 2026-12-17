import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// On the mat the DevKit casts a small, soft shadow. Its two board meshes
// alone cost 121k triangles. For the map use the board, antenna overhang
// and pin housings measured in devkit.glb (mm → metres). The camera still
// sees the original meshes. Ports, buttons and module keep their own shadows.
function devkitShadow() {
  const geometry = mergeGeometries([
    new THREE.BoxGeometry(27.9, 57, 1),
    new THREE.BoxGeometry(18, 6.3, 0.8).translate(0, 31.65, 0.91),
    ...[-12.68, 12.68].map((x) => new THREE.BoxGeometry(2.53, 55.8, 3).translate(x, 0, -2.98)),
  ]).scale(0.001, 0.001, 0.001);
  const proxy = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  proxy.castShadow = true;
  return proxy;
}

// During wiring the case front and the four seated encoders cover the bare
// board completely from the key light. Keep its 76k triangles out of the map
// while the wires move. VSM includes receivers too, so restore receiving
// for each camera draw, then leave both flags off for the next shadow pass
// and for GuideCanvas's check of what has moved.
export function boardShadows(pcb: THREE.Object3D, kitPivot: THREE.Object3D) {
  const layers = ["board", "pads", "silkscreen"].map((name) => pcb.getObjectByName(name));
  const board = kitPivot.getObjectByName("board")?.children ?? [];
  const replace = board.length === 2 && board.every((o) => (o as THREE.Mesh).isMesh);
  if (replace) layers.push(...board);
  const surfaces = layers.flatMap((o) => {
    const mesh = o as THREE.Mesh | undefined;
    if (!mesh?.isMesh) return [];
    const { castShadow, receiveShadow, onBeforeRender, onAfterRender } = mesh;
    const original = { castShadow, receiveShadow, onBeforeRender, onAfterRender };
    const covered: typeof original = {
      castShadow: false,
      receiveShadow: false,
      onBeforeRender(...args) {
        mesh.receiveShadow = receiveShadow;
        onBeforeRender.apply(mesh, args);
      },
      onAfterRender(...args) {
        onAfterRender.apply(mesh, args);
        mesh.receiveShadow = false;
      },
    };
    return [{ mesh, original, covered }];
  });
  let skipped = false;
  let proxy: ReturnType<typeof devkitShadow> | undefined;
  return (skip: boolean) => {
    if (skip === skipped) return;
    skipped = skip;
    for (const { mesh, original, covered } of surfaces) Object.assign(mesh, skip ? covered : original);
    if (skip && replace) {
      proxy = devkitShadow();
      kitPivot.add(proxy);
    } else if (proxy) {
      proxy.removeFromParent();
      proxy.geometry.dispose();
      proxy.material.dispose();
      proxy = undefined;
    }
  };
}
