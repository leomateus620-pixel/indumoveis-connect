import * as THREE from "three";
import { MAIN_GATE_PORTAL } from "./permanentParkLayout";
import type { ParkArchitectureKit, ParkVertex } from "./parkHallArchitecture";
import type { SurfaceFamily } from "./surfaceMaterials";
import banner2027 from "./assets/portao-03-2027.webp?url";

const {
  x: [front, back],
  booths,
  canopy,
} = MAIN_GATE_PORTAL;
const { left, right, soffit, lip, crest, rake, hipFraction } = canopy;
const hip = (right - left) * hipFraction;
const charcoal = "#39373a";
const brick = "#c6c0b9";
const steel = "#383637";
const concrete = "#aaa398";

// Sections are ordered from the left return to the right return, as seen from the avenue.
const frontLip: ParkVertex = [canopy.front, lip, left];
const farLip: ParkVertex = [canopy.front, lip, right];
const frontCrest: ParkVertex = [canopy.front + rake, crest, left + hip];
const farCrest: ParkVertex = [canopy.front + rake, crest, right - hip];

export function buildMainGate({ box, quad }: ParkArchitectureKit) {
  // A closed concrete slab with a folded fascia. The printed panel closes
  // the one omitted face, so there is no coplanar wall behind the print.
  const section: [number, number, number][] = [
    [canopy.front, soffit, 0],
    [canopy.front, lip, 0],
    [canopy.front + rake, crest, hip],
    [canopy.back - 0.32, crest - 0.1, hip],
    [canopy.back, lip + 0.1, 0],
    [canopy.back, soffit, 0],
  ];
  const point = (i: number, end: boolean): ParkVertex => {
    const [x, y, inset] = section[i];
    return [x, y, end ? right - inset : left + inset];
  };
  for (const i of [0, 2, 3, 4, 5]) {
    const j = (i + 1) % section.length;
    quad(
      i === 2 ? "paintedSheet" : "concrete",
      point(i, false),
      point(i, true),
      point(j, true),
      point(j, false),
      i === 2 ? "#8e8982" : concrete,
    );
  }
  for (const end of [false, true]) {
    const cap = (a: number, b: number, c: number, d: number) => {
      const vertices = (end ? [d, c, b, a] : [a, b, c, d]).map((i) => point(i, end));
      quad("concrete", vertices[0], vertices[1], vertices[2], vertices[3], concrete);
    };
    cap(0, 1, 4, 5);
    cap(1, 2, 3, 4);
  }

  // Each wall is authored in its own horizontal/vertical frame. The panels
  // end at actual reveal edges; the glass, sash and sill sit inside the cut.
  type Position = (along: number, height: number, recess: number) => ParkVertex;
  function windowWall(width: number, at: Position, dark = false) {
    const wall: SurfaceFamily = dark ? "paintedWall" : "paintedMasonry";
    const finish = dark ? charcoal : brick;
    const l = width * (dark ? 0.11 : 0.1),
      r = width * (dark ? 0.94 : 0.9);
    const sill = dark ? 0.94 : 0.57,
      head = dark ? 1.57 : 1.8;
    const panel = (
      family: SurfaceFamily,
      a: number,
      b: number,
      low: number,
      high: number,
      depth: number,
      color: string,
    ) =>
      quad(
        family,
        at(a, low, depth),
        at(b, low, depth),
        at(b, high, depth),
        at(a, high, depth),
        color,
      );
    const jamb = (a: number, b: number, low: number, high: number) =>
      quad(wall, at(a, low, 0), at(b, high, 0), at(b, high, 0.075), at(a, low, 0.075), finish);
    panel(wall, 0, l, 0.11, soffit, 0, finish);
    panel(wall, r, width, 0.11, soffit, 0, finish);
    panel(wall, l, r, 0.11, sill, 0, finish);
    panel(wall, l, r, head, soffit, 0, finish);
    jamb(l, r, sill, sill);
    jamb(r, l, head, head);
    jamb(l, l, head, sill);
    jamb(r, r, sill, head);
    const frame = dark ? "#aea79f" : "#e8e4db";
    const rail = dark ? 0.018 : 0.032;
    const cols = dark ? 2 : 4,
      rows = dark ? 1 : 2;
    const dx = (r - l - rail) / cols,
      dy = (head - sill - rail) / rows;
    // Individual rails and deep glazing pockets keep the glass free from
    // overlapping faces. The slight reveal stays visible at an oblique angle.
    for (let col = 0; col <= cols; col++) {
      const u = l + col * dx;
      panel("exposedMetal", u, u + rail, sill, head, 0.038, frame);
    }
    for (let col = 0; col < cols; col++) {
      const u = l + col * dx + rail,
        v = l + (col + 1) * dx;
      for (let row = 0; row <= rows; row++) {
        const y = sill + row * dy;
        panel("exposedMetal", u, v, y, y + rail, 0.038, frame);
        if (row === rows) continue;
        const bottom = y + rail,
          top = y + dy;
        const color = dark
          ? "#1c1d1f"
          : row === 0 && col < 2
            ? "#9f9d96"
            : ["#555650", "#4a4946", "#615e56", "#494a48"][col];
        panel("glass", u, v, bottom, top, 0.062, color);
        const edges = [
          [u, bottom, v, bottom],
          [v, bottom, v, top],
          [v, top, u, top],
          [u, top, u, bottom],
        ];
        for (const [x0, y0, x1, y1] of edges)
          quad(
            "exposedMetal",
            at(x0, y0, 0.038),
            at(x1, y1, 0.038),
            at(x1, y1, 0.062),
            at(x0, y0, 0.062),
            frame,
          );
      }
    }
    quad(
      "exposedMetal",
      at(l - 0.025, sill, -0.022),
      at(r + 0.025, sill, -0.022),
      at(r + 0.025, sill, 0.039),
      at(l - 0.025, sill, 0.039),
      frame,
    );
    panel("exposedMetal", l - 0.025, r + 0.025, sill - 0.027, sill, -0.022, frame);
  }

  booths.forEach(({ left: a, right: b, front: base, back: rear }, index) => {
    const width = b - a;
    box("paintedWall", base, -0.12, a, rear, 0.11, b, charcoal);
    const facade: Position = (s, y, d) => [base + d, y, a + s];
    if (index === 0) {
      const split = width * 0.65;
      windowWall(split, facade, true);
      windowWall(width - split, (s, y, d) => facade(split + s, y, d));
    } else windowWall(width, facade);
    // Windows on the inner side walls give depth beside the open leaves.
    windowWall(rear - base, (s, y, d) => [base + s, y, b - d]);
    windowWall(rear - base, (s, y, d) => [rear - s, y, a + d], index === 0);
    quad(
      "paintedWall",
      [rear, 0.11, b],
      [rear, 0.11, a],
      [rear, soffit, a],
      [rear, soffit, b],
      index === 0 ? charcoal : brick,
    );
    for (const z of [a - 0.011, b - 0.057])
      box("exposedMetal", base - 0.024, 0.11, z, base + 0.09, soffit, z + 0.068, charcoal);
  });
  // Gates remain folded back in depth. The third, narrower passage is a
  // visual return beside the right-hand booth; no route or signage is inferred.
  function grille(start: number, end: number, z: number, height: number) {
    for (const y of [0.08, height - 0.045])
      box("exposedMetal", start, y, z, end, y + 0.045, z + 0.031, steel);
    const bays = Math.ceil((end - start) / 0.17);
    for (let i = 0; i <= bays; i++) {
      const x = start + ((end - start - 0.027) * i) / bays;
      box("exposedMetal", x, 0.125, z, x + 0.027, height - 0.045, z + 0.031, steel);
    }
  }
  grille(front + 0.24, booths[0].back, booths[0].right + 0.034, 1.32);
  grille(front + 0.14, booths[2].back, booths[2].left - 0.065, 1.38);
  const post = right - 0.14;
  box(
    "concrete",
    front + 0.04,
    -0.08,
    booths[2].right,
    booths[2].back,
    0.016,
    post + 0.07,
    "#a79e91",
  );
  box("exposedMetal", front + 0.09, -0.04, post, front + 0.16, 1.47, post + 0.063, steel);
  grille(front + 0.16, back - 0.28, post + 0.016, 1.42);
}

/** The print is the outward-facing surface of the mitred front edge. */
export function createGateFascia(onTextureChange: (bytes: number) => void) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([...frontLip, ...farLip, ...farCrest, ...frontCrest], 3),
  );
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1 - hipFraction, 1, hipFraction, 1], 2),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ color: concrete });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "portao-03-front-fascia";
  mesh.receiveShadow = true;
  mesh.userData.commercialPickable = false;
  mesh.raycast = () => {};
  let texture: THREE.Texture | undefined;
  let active = false,
    bytes = 0;
  const clear = () => {
    texture?.dispose();
    texture = undefined;
    material.map = null;
    material.color.set(concrete);
    material.needsUpdate = true;
    if (bytes) onTextureChange(-bytes);
    bytes = 0;
  };
  return {
    mesh,
    get textureBytes() {
      return bytes;
    },
    setEdition(year?: number) {
      if (active === (year === 2027)) return;
      active = year === 2027;
      clear();
      if (!active) return;
      texture = new THREE.TextureLoader().load(banner2027, (loaded) => {
        if (texture !== loaded) return;
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 4;
        loaded.minFilter = THREE.LinearMipmapLinearFilter;
        material.map = loaded;
        material.color.set(0xffffff);
        material.needsUpdate = true;
        bytes = Math.ceil((loaded.image.width * loaded.image.height * 4 * 4) / 3);
        onTextureChange(bytes);
      });
    },
    dispose() {
      clear();
      geometry.dispose();
      material.dispose();
    },
  };
}
