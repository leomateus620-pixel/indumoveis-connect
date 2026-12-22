import * as T from "three";
import type { Point } from "../data/territory";
import { createLeafAtlas } from "../vegetation";
import data from "./district.generated.json";
import { clamp, distance, ground, offset } from "./route";
import { finish } from "./finishes";
import { Batch, disposeTree, xyz } from "./mesh";
import { detail, shade, shell, type Building } from "./frontage";

type Tree = [number, number, number, number];
type Sector = { center: Point; houses: Building[]; trees: Tree[]; fine?: T.Group };
const size = 105;
const green = ["#527031", "#537647", "#456e3b", "#647b37", "#3c6834", "#67844b"];
function crown([x, z, h, r]: Tree, b: Batch, shadow: Batch) {
  const p: Point = [x, z],
    y = ground(p);
  const radius = Math.min(h * 0.395, r);
  const trunk = clamp(0.023 * h, 0.095, 0.33);
  b.rod(xyz(p, y - 0.44), xyz(p, y + h * 0.71), trunk, "#655140", trunk * 0.55, 5);
  const base = shade(p, h * 0.65);
  shadow.face(
    Array.from({ length: 9 }, (_, i) => offset(base, (i * 2 * Math.PI) / 9, radius * 1.16, 0)),
    (q) => ground(q) + 0.025,
    "#222930",
  );
  for (let j = 0; j < 4; j++) {
    const angle = j * 2.399 + x,
      reach = j === 0 ? 0 : radius * 0.46;
    const q = offset(p, angle, reach, 0);
    const height = y + h * (j === 0 ? 0.827 : 0.65 + 0.048 * Math.sin(z + j));
    const w = radius * (j === 0 ? 0.59 : 0.64);
    const pigment = green[Math.floor(Math.abs(x + z + j)) % green.length];
    const ring = (i: number, upper: boolean) => {
      const a = (i * Math.PI) / 3;
      return xyz(
        offset(q, a, w * (upper ? 0.69 : 0.97), 0),
        height + w * (upper ? 0.48 : -0.42) + Math.cos(2 * a + x) * 0.24,
      );
    };
    for (let i = 0; i < 6; i++) {
      const a = ring(i, false),
        b1 = ring(i + 1, false),
        c = ring(i + 1, true),
        d = ring(i, true);
      b.quad(a, b1, c, d, pigment);
      b.quad(d, c, xyz(q, height + w * 0.92), d, pigment);
      b.quad(a, xyz(q, height - w), b1, a, "#385537");
    }
  }
}
function sprays([x, z, h, r]: Tree, b: Batch, leaves: Batch) {
  const p: Point = [x, z],
    y = ground(p),
    radius = Math.min(h * 0.395, r);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399 + x * 0.173;
    const origin = offset(p, a, radius * 0.72, 0);
    const end = y + h * (0.55 + (0.21 * (i % 3)) / 2);
    b.rod(xyz(p, y + h * 0.36), xyz(origin, end), 0.067, "#634b39", 0.018, 4);
    for (let j = 0; j < 13; j++) {
      const t = j * 2.399 + a,
        q = offset(origin, t, radius * (0.25 + 0.19 * Math.cos(j + x)), 0);
      const l = offset(q, t + 1.31, radius * 0.29, 0),
        rr = offset(q, t + 1.31, -radius * 0.29, 0);
      const height = end + radius * (0.17 + 0.51 * Math.sin(j + z));
      leaves.quad(
        xyz(l, height),
        xyz(rr, height),
        xyz(offset(rr, t, 0.4, 0), height + radius * 0.57),
        xyz(offset(l, t, 0.4, 0), height + radius * 0.57),
        green[(j + i) % green.length],
      );
    }
  }
}
export function createDistrict(street: T.Group) {
  const sectors = new Map<string, Sector>();
  const cell = (x: number, z: number) => {
    const i = Math.floor(x / size),
      j = Math.floor(z / size),
      id = i + ":" + j;
    if (!sectors.has(id))
      sectors.set(id, { center: [(i + 0.5) * size, (j + 0.5) * size], houses: [], trees: [] });
    return sectors.get(id)!;
  };
  const walls = finish("stucco");
  const steel = finish("metal");
  const glass = finish("glazing");
  const foliage = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    map: createLeafAtlas(),
    alphaTest: 0.31,
  });
  const shadows = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (const house of data.roofs as Building[]) cell(...house[7][0]).houses.push(house);
  for (const t of data.trees as Tree[]) cell(t[0], t[1]).trees.push(t);
  for (const { houses, trees } of sectors.values()) {
    const b = new Batch(),
      shade = new Batch();
    for (const house of houses) shell(house, b, shade);
    for (const tree of trees) crown(tree, b, shade);
    b.emit(street, walls, "arrival-silhouette");
    shade.emit(street, shadows, "arrival-shade");
  }
  function mount(s: Sector) {
    const part = (s.fine = new T.Group()),
      frame = new Batch(),
      pane = new Batch(),
      metal = new Batch(),
      spraysBatch = new Batch();
    for (const house of s.houses) detail(house, frame, pane, metal);
    for (const tree of s.trees) sprays(tree, frame, spraysBatch);
    frame.emit(part, walls, "arrival-frontage");
    pane.emit(part, glass, "arrival-windows");
    metal.emit(part, steel, "arrival-flashing");
    spraysBatch.emit(part, foliage, "arrival-foliage");
    street.add(part);
  }
  function update(p: Point, speed: number, height: number) {
    const radius = height > 210 ? 0 : 146 + speed * 2;
    const queue: Sector[] = [];
    for (const s of sectors.values()) {
      const d = distance(s.center, p);
      if (d < radius && !s.fine) queue.push(s);
      if (s.fine && (d > radius + 48 || !radius)) {
        disposeTree(s.fine, false);
        s.fine = undefined;
      }
    }
    queue.sort((a, b) => distance(a.center, p) - distance(b.center, p));
    for (const s of queue) mount(s);
  }
  function clearance(p: Point, q: Point) {
    const len = distance(p, q),
      dx = (q[0] - p[0]) / len,
      dz = (q[1] - p[1]) / len;
    let near = len;
    for (const s of sectors.values()) {
      if (distance(s.center, p) > 135) continue;
      for (const house of s.houses) {
        const ring = house[7];
        for (let j = 0; j < ring.length; j++) {
          const a = ring[j],
            b = ring[(j + 1) % ring.length],
            x = b[0] - a[0],
            z = b[1] - a[1];
          const det = dx * z - dz * x;
          if (Math.abs(det) < 1e-6) continue;
          const along = ((a[0] - p[0]) * z - (a[1] - p[1]) * x) / det;
          const side = ((a[0] - p[0]) * dz - (a[1] - p[1]) * dx) / det;
          if (side >= 0 && side <= 1 && along > 0) near = Math.min(near, along);
        }
      }
      for (const [x, z] of s.trees) {
        const along = (x - p[0]) * dx + (z - p[1]) * dz;
        if (along > 0 && Math.abs((x - p[0]) * dz - (z - p[1]) * dx) < 0.55)
          near = Math.min(near, along);
      }
    }
    return near;
  }
  return {
    clearance,
    update,
    count: () => [...sectors.values()].filter((s) => s.fine).length,
    dispose() {
      for (const s of sectors.values()) if (s.fine) disposeTree(s.fine, false);
      foliage.map?.dispose();
      for (const m of [steel, glass, foliage]) {
        m.map?.dispose();
        m.dispose();
      }
    },
  };
}
