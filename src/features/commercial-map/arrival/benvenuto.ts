import type { Point } from "../data/territory";
import { polygonBounds } from "../geometry";
import { deriveUrbanHouses, deriveUrbanRoads } from "../urbanLayout";
import { URBAN_REFERENCE as city } from "../urbanReference";
import { Batch, at, xyz } from "./mesh";
import { K, ground, metres, offset, onPavement } from "./route";

// Keep the existing houses, their driveways, the side streets and the north
// parking stalls. Only add small street-level geometry to the registered edges.
export function benvenuto(masonry: Batch, paving: Batch, garden: Batch) {
  const section = city.avenueSection;
  const z = section.asphaltSouth;
  const walk = section.southWalkWidth;
  const point = (x: number, d = 0) => metres([x, z + d]);
  const mouths = deriveUrbanRoads().filter((r) =>
    ["campeira", "musicanto", "10-de-agosto", "fenasoja"].includes(r.id),
  );
  const junction = (x: number) =>
    mouths.some((r) => Math.abs(r.path[0][0] - x) < r.width / 2 + 0.62);
  const apron: [number, number][] = [];
  for (const h of deriveUrbanHouses()) {
    const { minX, maxX, minY } = polygonBounds(h.parcel);
    if (minY > z + 2 || minX < 0 || maxX > city.mainGate.x) continue;
    const y = ground(metres(h.center));
    const entry = h.heading === 0 && h.roadAccess;
    const car = h.center[0] + 0.27 * h.width,
      foot = h.center[0] - 0.2 * h.width;
    if (entry) apron.push([car - 0.92, car + 0.92]);
    const street = (x: number) => metres([x, minY + 0.09]);
    const openings = entry
      ? [
          [minX + 0.09, foot - 0.38],
          [foot + 0.38, car - 0.93],
          [car + 0.93, maxX - 0.08],
        ]
      : [[minX + 0.07, maxX - 0.07]];
    for (const [left, right] of openings) {
      const length = (right - left) / K;
      if (length < 0.8) continue;
      const mid = street((left + right) * 0.5);
      const wallTop = entry ? 0.45 : 0.91;
      masonry.box(mid, 0, y - 0.42, length, wallTop + 0.42, 0.25, h.wallColor ?? "#bab29d");
      masonry.box(mid, 0, y + wallTop, length, 0.067, 0.32, "#e1d8bd");
      const bays = Math.ceil(length / 2.55);
      for (let j = 0; j <= bays; j++) {
        const p = street(left + ((right - left) * j) / bays);
        masonry.box(p, 0, y - 0.31, 0.24, 1.94, 0.285, "#aba491");
        masonry.box(p, 0, y + 1.63, 0.31, 0.073, 0.33, "#e5d9bc");
      }
      if (h.form === "villa" || !entry) {
        // Variegated hedge behind the cap, entirely within this parcel.
        for (let i = 0.32; i < length - 0.23; i += 0.49) {
          const p = offset(street(left), 0, i, 0.47);
          const height = 1.18 + 0.17 * Math.cos(i * 3 + left);
          const color = Math.sin(i + left) > 0.25 ? "#527439" : "#638238";
          masonry.rod(xyz(p, y + 0.1), xyz(p, y + height), 0.29, color, 0.375, 7);
          masonry.rod(xyz(p, y + height), xyz(p, y + height + 0.24), 0.375, color, 0.094, 7);
        }
      } else {
        masonry.box(mid, 0, y + 1.5, length, 0.058, 0.06, "#3d4642");
        for (let i = 0.12; i < length; i += 0.167)
          masonry.box(
            offset(mid, 0, i - length / 2, 0),
            0,
            y + wallTop,
            0.036,
            1.55 - wallTop,
            0.044,
            "#485352",
          );
      }
    }
    if (entry) {
      // Maintain both openings and mark the pedestrian jamb with a letter box.
      masonry.box(street(foot - 0.49), 0, y + 0.87, 0.36, 0.29, 0.43, "#45494a");
      masonry.box(
        offset(street(foot - 0.49), 0, 0, -0.23),
        0,
        y + 1.05,
        0.31,
        0.044,
        0.028,
        "#bfb9ab",
      );
    }
  }
  const floor = (
    batch: Batch,
    a: number,
    b: number,
    d0: number,
    d1: number,
    height: number,
    color: string,
  ) => {
    batch.quad(
      at(point(a, d0), height),
      at(point(b, d0), height),
      at(point(b, d1), height),
      at(point(a, d1), height),
      color,
      true,
    );
  };
  let last: Point | undefined;
  for (let x = 3; x < 141; x += 0.5) {
    if (junction(x + 0.25) || onPavement(point(x + 0.25, 0.24))) continue;
    const drive = apron.some(([l, r]) => x + 0.25 >= l && x + 0.25 <= r);
    const high = drive ? 0.036 : 0.129;
    const a = point(x, 0.04),
      b = point(x + 0.5, 0.04);
    masonry.box(
      offset(a, 0, 0.25 / K, 0),
      0,
      ground(a) - 0.175,
      0.5 / K,
      0.175 + high,
      0.195,
      "#b4ae98",
    );
    floor(paving, x, x + 0.5, 0.078, walk, high - 0.008, drive ? "#aaa692" : "#c1bbaa");
    floor(paving, x, x + 0.5, 0.45, 0.59, high - 0.003, "#aa9268");
    floor(
      drive ? paving : garden,
      x,
      x + 0.5,
      walk,
      walk + 0.32,
      0.008,
      drive ? "#aba691" : "#7c8d4b",
    );
    for (const p of [a, b])
      masonry.box(
        offset(p, 0, 0, 1.2),
        Math.PI / 2,
        ground(p) - 0.19,
        2.24,
        0.18 + high,
        0.02,
        "#a79e87",
      );
    if (drive || x < 6 || (last && a[0] - last[0] < 34)) continue;
    const p = point(x + 0.25, 0.195);
    masonry.rod(at(p, -0.34), at(p, 9.18), 0.132, "#928a79", 0.09, 8);
    masonry.box(p, 0, ground(p) + 8.59, 0.136, 0.148, 1.86, "#635c51");
    for (const d of [-0.7, 0.7]) {
      masonry.box(offset(p, 0, 0, d), 0, ground(p) + 8.72, 0.09, 0.18, 0.091, "#46413b");
      if (last) {
        const wire = (t: number) =>
          at([last![0] + (p[0] - last![0]) * t, p[1] + d], 8.91 - 2.3 * t * (1 - t));
        for (let j = 0; j < 8; j++)
          masonry.rod(wire(j / 8), wire((j + 1) / 8), 0.018, "#363731", 0.018, 4);
      }
    }
    last = p;
  }
}
