import type { Point } from "../data/territory";
import { Batch, at, xyz } from "./mesh";
import { clamp, distance, direction, ground, offset } from "./route";
import { road as roadAt } from "./route";
import { PARK_DAYLIGHT } from "../visualTheme";
export type Building = [
  id: number,
  s: number,
  side: number,
  height: number,
  color: string,
  face: number,
  kind: string,
  polygon: Point[],
];
const white = "#e2ddd3",
  charcoal = "#383f44";
const trim: Record<string, string> = {
  junction: "#50454a",
  market: "#176348",
  warehouse: "#284472",
  workshop: "#872b2d",
  terrace: "#654a39",
  corner: "#434959",
};
const sky = ["#456171", "#476877", "#5a7480", "#324d61"];
const [sx, sy, sz] = PARK_DAYLIGHT.sunDirection;
export function shade(p: Point, h: number): Point {
  return [p[0] - (h * sx) / sy, p[1] - (h * sz) / sy];
}

function pumps(batch: Batch, p: Point, yaw: number, h: number, span: number) {
  // The old station footprint records a covered volume, not a solid storefront.
  batch.box(p, yaw, h + 4.94, span, 0.44, 12.8, white);
  batch.box(p, yaw, h + 5.3, span + 0.09, 0.36, 12.9, "#e4b229");
  batch.box(p, yaw, h + 5.28, span + 0.12, 0.082, 12.94, "#be423a");
  for (let k = 0; k < 7; k++) {
    const q = offset(p, yaw, (span * (k - 3)) / 7, 0);
    batch.box(q, yaw, h + 4.89, 0.11, 0.091, 12.8, "#adafa9");
    for (const w of [-3, 3])
      batch.box(offset(q, yaw, 0, w), yaw, h + 4.85, 1.26, 0.074, 0.68, "#fff9cd");
  }
  for (const i of [-1, 1]) {
    const q = offset(p, yaw, i * span * 0.26, 0);
    batch.box(q, yaw, h - 0.52, 2, 0.73, 6.5, "#bab4a6");
    batch.box(q, yaw, h, 0.46, 5, 0.56, "#d6d2cc");
    batch.box(q, yaw, h + 0.22, 1.96, 0.11, 6.5, "#eee2b8");
    batch.box(q, yaw, h + 3.53, 0.62, 0.78, 0.73, "#cc4136");
    batch.box(q, yaw, h + 4.25, 0.64, 0.09, 0.74, "#e4b229");
    for (const side of [-1, 1]) {
      const pump = offset(q, yaw, 0, side * 1.93);
      batch.box(pump, yaw, h + 0.21, 0.72, 1.82, 1.16, white);
      batch.box(pump, yaw, h + 0.21, 0.74, 0.35, 1.19, "#bc3730");
      batch.box(pump, yaw, h + 1.18, 0.76, 0.46, 1.17, charcoal);
      batch.box(pump, yaw, h + 1.94, 0.82, 0.19, 1.25, "#f6c025");
      const hose = offset(pump, yaw, 0, side * 0.67);
      batch.rod(xyz(hose, h + 0.54), xyz(hose, h + 1.77), 0.043, "#34373a");
      for (const k of [-1, 1]) {
        const guard = offset(pump, yaw, k * 0.67, side * 0.92);
        batch.box(guard, yaw, h, 0.118, 1.18, 0.118, "#f6ba24");
        batch.box(guard, yaw, h + 0.94, 0.12, 0.123, 0.12, "#303136");
        batch.box(offset(pump, yaw, k * 0.39, 0), yaw, h + 1.28, 0.04, 0.233, 0.438, "#c4cfbd");
      }
    }
  }
}
function extrude(
  batch: Batch,
  poly: Point[],
  floor: number,
  h: number,
  color: string,
  roof: string,
  pitch: number,
  heading: number,
) {
  const ridge = poly.map((p) => p[0] * Math.cos(heading) + p[1] * Math.sin(heading));
  const min = Math.min(...ridge),
    distance = Math.max(0.2, Math.max(...ridge) - min);
  const peak = (p: Point) =>
    h + (pitch * (p[0] * Math.cos(heading) + p[1] * Math.sin(heading) - min)) / distance;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    batch.quad(xyz(a, floor), xyz(b, floor), xyz(b, peak(b)), xyz(a, peak(a)), color);
    batch.quad(
      xyz(a, peak(a) - 0.17),
      xyz(b, peak(b) - 0.17),
      xyz(b, peak(b) + 0.055),
      xyz(a, peak(a) + 0.055),
      roof,
    );
  }
  batch.face(poly, (p) => peak(p) + 0.055, roof);
}
export function shell(house: Building, batch: Batch, shadow: Batch) {
  const [id, s, d, h, tone, face, kind, p] = house;
  const { yaw, level, top, span, mid } = front(house);
  if (kind === "station") {
    pumps(batch, offset(mid, yaw, 0, -6.2), yaw, level, Math.min(span, 20));
    return;
  }
  const color = kind ? white : newColor(tone, 0.23 + 0.1 * (id % 6));
  const pitch = clamp(span * 0.095, 0.3, 1.25);
  extrude(batch, p, Math.min(...p.map(ground)) - 0.52, top, color, tone, pitch, yaw + Math.PI / 2);
  const tint = trim[kind] ?? newColor(tone, 0.17);
  // Full-height side returns, soffits and a projecting fascia survive detail eviction.
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    const q = shade(a, h || 4),
      r = shade(b, h || 4);
    if (Math.abs(d) < 80)
      shadow.quad(at(a, 0.015), at(b, 0.015), at(r, 0.015), at(q, 0.015), "#352d38");
    if (kind === "warehouse" || (i === face && Math.abs(d) < 55)) {
      batch.box(
        offset(a, direction(a, b), distance(a, b) * 0.5, 0),
        direction(a, b),
        top - 0.84,
        distance(a, b) + 0.06,
        0.91,
        0.38,
        tint,
      );
    }
  }
  if (kind === "market") {
    const { p: origin, yaw: heading } = roadAt(s);
    // Wide canopy and frame over the supermarket forecourt.
    const base = offset(origin, heading, 7, -15.8);
    batch.box(base, heading, level + 4.75, 33, 0.51, 6.4, white);
    batch.box(base, heading, level + 5.26, 33, 1.16, 6.45, tint);
    batch.box(base, heading, level + 6.42, 33.1, 0.165, 6.47, "#ffc95f");
    batch.box(base, heading, level + 6.58, 33.15, 0.23, 6.52, "#19654c");
    for (const i of [-15, -5, 5, 15])
      batch.box(offset(base, heading, i, 2.94), heading, level - 1.45, 0.34, 6.34, 0.34, "#dbd7c9");
  }
}
function newColor(tone: string, t: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(tone.slice(i, i + 2), 16) * (1 - t) + 225 * t)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function front([, s, d, height, , face, kind, poly]: Building) {
  const a = poly[face],
    b = poly[(face + 1) % poly.length];
  const span = distance(a, b);
  let yaw = direction(a, b);
  const mid = offset(a, yaw, span / 2, 0);
  const q = roadAt(Math.min(1225, s)).p;
  if (distance(q, offset(mid, yaw, 0, 1)) > distance(q, mid)) yaw += Math.PI;
  const level = ground(mid);
  const wall = kind === "terrace" ? 4.8 : height || clamp(span * 0.34, 3.25, 6.6);
  return {
    yaw,
    mid,
    level,
    span,
    top: Math.max(...poly.map(ground)) + 0.12 + clamp(wall, 3.2, Math.abs(d) > 65 ? 26 : 18),
  };
}
export function detail(house: Building, frame: Batch, windows: Batch, metal: Batch) {
  const [id, , d, , tone, face, kind, poly] = house;
  if (kind === "station" || Math.abs(d) > 68) return;
  const { yaw, mid, level, span, top } = front(house);
  // Model exposed returns as well: their openings remain visible long before
  // the main shopfront enters a driver's line of sight.
  const long = kind === "warehouse" || kind === "market";
  for (let i = 0; i < poly.length; i++) {
    if (i === face) continue;
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      v = direction(a, b),
      l = distance(a, b);
    if (l < 2.8) continue;
    const center = offset(a, v, l / 2, 0),
      base = ground(center);
    const h = top - base;
    const strip = (
      group: Batch,
      x: number,
      y: number,
      w: number,
      height: number,
      depth: number,
      color: string,
    ) => {
      group.box(offset(center, v, x, 0), v, base + y, w, height, depth, color);
    };
    const tint = trim[kind] ?? newColor(tone, 0.12);
    strip(frame, 0, -0.85, l + 0.06, 1.59, 0.24, tint);
    strip(frame, 0, h - 0.49, l + 0.12, 0.48, 0.35, tint);
    const n = Math.max(1, Math.floor(l / (long ? 6 : 3.6 + (id % 3))));
    if (kind === "market") strip(metal, 0, h - 1.99, l, 0.155, 0.33, "#d8ae49");
    if (!long && l > 6 && id % 3 === 2) {
      // Projecting reveals and concrete brise-soleil on the longer returns.
      for (let dy = 2.67; dy < h - 1; dy += 3.31) strip(frame, 0, dy, l + 0.47, 0.155, 1.18, tint);
      for (let x = -l / 2 + 0.22; x < l / 2; x += l / n)
        strip(metal, x, 0.4, 0.211, h - 0.58, 0.59, tint);
    }
    for (let j = 0; j < n; j++) {
      const x = l * ((j + 0.5) / n - 0.5);
      if (long) {
        strip(frame, x, 0, 0.22, h - 0.18, 0.53, "#b1afa7");
        strip(metal, x, h - 1.67, l / n + 0.1, 1.21, 0.3, tint);
        strip(metal, x, h - 1.73, l / n, 0.092, 0.315, kind === "market" ? "#e6b84b" : "#aeb9c2");
        strip(windows, x, h - 3.1, l / n - 0.82, 0.84, 0.15, "#67828e");
        for (const dx of [-0.24, 0, 0.24])
          strip(metal, x + (dx * l) / n, h - 3.11, 0.067, 0.9, 0.178, white);
      } else {
        const brick = id % 4 === 1 || kind === "junction";
        if (brick && j === 0) strip(frame, x, 0, (l / n) * 0.68, h, 0.21, "#8e553f");
        for (let y = 1.21; y < h - 1.38; y += 3.31) {
          if (brick && !j) continue;
          const w = Math.min((l / n) * (0.42 + (id % 4) * 0.108), 2.68);
          if (id % 5 === 3 && j % 2 === 0) {
            strip(frame, x, y - 0.18, w + 0.42, 1.69, 0.32, tint);
            for (let dy = 0; dy < 1.4; dy += 0.168)
              strip(metal, x, y + dy, w + 0.23, 0.066, 0.39, "#c6c1af");
            continue;
          }
          strip(frame, x, y, w + 0.2, 1.28, 0.18, "#3c4547");
          strip(windows, x, y + 0.07, w, 1.14, 0.202, sky[(j + i) % 4]);
          strip(metal, x, y + 0.09, 0.056, 1.13, 0.25, white);
          strip(frame, x, y - 0.096, w + 0.42, 0.095, 0.59, white);
          if (kind === "junction") strip(frame, x, y + 1.32, l / n + 0.1, 0.19, 1.74, white);
        }
      }
    }
  }
  if (span < 2.5) return;
  const h = top - level,
    levels = long ? 1 : Math.max(1, Math.floor(h / 3.22)),
    step = h / levels;
  const tint =
    trim[kind] ??
    (span > 12
      ? ["#a34a34", "#595654", "#6c5650", "#8d7655", "#394952", "#42665a"][id % 6]
      : newColor(tone, 0.14));
  const industrial = kind === "warehouse" || (span > 24 && !kind) || kind === "workshop";
  const commercial = !!kind || (span >= 9.5 && Math.abs(d) < 36);
  const n = clamp(
      Math.round(span / (industrial ? 6.6 : commercial ? 3.6 + (id % 4) * 0.56 : 3.35)),
      1,
      12,
    ),
    pitch = span / n;
  const local = (x: number, y: number) => offset(mid, yaw, x, y);
  function item(
    b: Batch,
    x: number,
    z: number,
    y: number,
    w: number,
    breadth: number,
    height: number,
    color: string,
  ) {
    b.box(local(x, z), yaw, level + y, w, height, breadth, color);
  }
  item(frame, 0, 0.11, -0.37, span, 0.27, 0.78, tint);
  item(metal, 0, 0.23, h - 0.98, span + 0.23, 0.18, 0.12, "#aaa596");
  if (kind === "market") {
    item(frame, 0, 0.32, 3.5, span + 0.5, 0.74, h - 3.72, "#1d654c");
    item(metal, 0, 0.77, 3.82, span + 0.54, 0.23, 0.145, "#efbd46");
    for (let j = 0; j < Math.floor(span / 0.4); j++) {
      item(metal, -span * 0.5 + 0.28 + j * 0.4, 0.736, 4.32, 0.081, 0.21, h - 4.58, "#347b5f");
    }
    item(frame, -span * 0.27, 0.84, 0.01, span * 0.32, 1.6, 3.4, "#38463e");
    item(metal, -span * 0.27, 1.72, 3.06, span * 0.4, 1.24, 0.21, "#ffbf4a");
    for (const i of [-1, 1])
      item(windows, -span * 0.27 + 1.33 * i, 1.68, 0.02, 2.55, 0.08, 2.92, "#6d8a90");
  } else if (kind === "warehouse") {
    item(frame, 0, 0.28, 4.21, span, 0.52, 2.44, "#ece7db");
    item(metal, 0, 0.55, 4.08, span, 0.55, 0.23, tint);
    for (let j = 0; j < n; j++) {
      const x = (j + 0.5) * pitch - span * 0.5;
      item(windows, x, 0.565, 4.89, pitch - 0.58, 0.14, 1.02, "#6b868d");
      for (let u = -1; u <= 1; u++)
        item(metal, x + (u * pitch) / 4, 0.685, 4.84, 0.092, 0.13, 1.14, "#d1d0c6");
    }
  } else if (kind === "terrace") {
    item(frame, 0, 0.3, 0.22, span, 0.5, 3.61, "#473a33");
    for (let j = 0; j < n; j++) {
      const x = (j + 0.5) * pitch - span * 0.5;
      item(frame, x, 2.25, 0.68, 1.26, 0.82, 0.09, "#b98766");
      item(metal, x, 2.25, 0, 0.15, 0.37, 0.68, charcoal);
    }
    for (let j = 0; j < span; j += 0.36)
      item(metal, j - span / 2, 1.85, 3.86, 0.157, 3.86, 0.2, "#885e43");
  } else if (kind === "corner" || kind === "junction") {
    const edge = span * 0.31;
    item(frame, edge, 0.49, 0, span * 0.21, 0.97, h + 0.39, tint);
    for (let x = -span * 0.09; x < span * 0.09; x += 0.36)
      item(metal, edge + x, 1.02, 0.54, 0.123, 0.28, h - 0.45, "#bd9471");
    for (let y = step; y < h - 0.5; y += step) {
      item(frame, -span * 0.18, 0.58, y - 0.29, span * 0.61, 1.32, 0.31, white);
      item(windows, -span * 0.18, 1.21, y, span * 0.61, 0.08, 0.895, "#7d9ba5");
      item(metal, -span * 0.18, 1.21, y + 0.88, span * 0.61, 0.12, 0.068, charcoal);
    }
  } else if (kind === "workshop") {
    item(metal, 0, 0.48, 3.42, span + 0.29, 0.83, 1.02, "#94272b");
    item(metal, -span * 0.44, 0.4, 0.12, 0.85, 0.81, 4.52, charcoal);
  } else if (!commercial && span > 4.8) {
    item(frame, span * 0.26, 0.23, 0, 1.19, 0.38, 2.52, "#6e503d");
    item(frame, span * 0.26, 0.84, 2.5, 1.95, 1.9, 0.18, tint);
    for (const side of [-1, 1])
      item(metal, span * 0.26 + 0.86 * side, 1.62, -0.58, 0.11, 0.12, 3.15, charcoal);
    item(frame, -span * 0.25, 0.78, 0.02, span * 0.46, 0.52, 0.54, "#8d6451");
    for (let j = 0; j < 7; j++) {
      const p = local(-span * 0.25 + 0.21 * span * Math.sin(j * 4), 0.77);
      frame.rod(
        xyz(p, level + 0.55),
        xyz(offset(p, yaw, 0, 0.13), level + 0.81 + 0.25 * Math.sin(j)),
        0.19,
        "#567137",
        0.105,
      );
    }
  } else if (commercial) {
    const left = (id % 2 ? 1 : -1) * span * 0.35;
    if (id % 3 === 0) {
      item(frame, left, 0.37, 0, span * 0.24, 0.68, h + 0.09, tint);
      for (let y = 1; y < h; y += 0.34)
        item(metal, left, 0.739, y, span * 0.21, 0.13, 0.09, "#cab696");
    } else if (id % 3 === 1) {
      item(frame, 0, 0.38, step - 0.73, span, 0.76, 0.8, tint);
      item(metal, 0, 0.44, step - 0.82, span, 0.98, 0.09, white);
    }
  }
  if (commercial) {
    const depth =
      kind === "terrace"
        ? 3.15
        : kind === "workshop"
          ? 1.76
          : kind === "market"
            ? 2.3
            : 0.58 + 0.25 * (id % 5);
    item(frame, 0, depth / 2, Math.min(3.6, step - 0.44), span + 0.2, depth, 0.24, tint);
    for (let j = 0; j <= n; j++) {
      const x = j * pitch - span / 2;
      item(frame, x, 0.15, 0, 0.2, 0.31, h - 0.59, white);
      if (kind === "terrace" || kind === "workshop")
        item(metal, x, depth - 0.13, -0.39, 0.15, 0.15, Math.min(4.1, step), charcoal);
    }
  }
  for (let k = 0; k < levels; k++) {
    const store = k === 0 && commercial;
    const bottom = k * step + (store ? 0.16 : 1);
    const aperture = store ? Math.min(3.1, step - 1.08) : Math.min(1.65, step - 1.47);
    if (aperture < 0.55) continue;
    for (let j = 0; j < n; j++) {
      const x = pitch * (j + 0.5) - span * 0.5;
      const garage =
        store && ((industrial && j % 4 !== 3) || (!kind && j === 0 && pitch > 3.4 && id % 3 === 2));
      const w = store ? pitch - 0.32 : Math.min(2.1, pitch * 0.61);
      if (w <= 0.45 || (!commercial && k === 0 && j === n - 1)) continue;
      item(frame, x, 0.08, bottom - 0.076, w + 0.18, 0.21, aperture + 0.16, charcoal);
      item(
        windows,
        x,
        0.195,
        bottom,
        w,
        0.034,
        aperture,
        garage ? "#787e7f" : sky[(id + j + k) % 4],
      );
      if (!store && id % 4 === 0 && j === 1) {
        item(frame, x, 0.62, bottom - 0.93, w + 0.65, 1.35, 0.24, white);
        item(metal, x, 1.27, bottom + 0.25, w + 0.65, 0.068, 0.063, charcoal);
        for (let dx = -w * 0.59; dx < w * 0.6; dx += 0.28)
          item(metal, x + dx, 1.27, bottom - 0.82, 0.045, 0.048, 1.08, charcoal);
      }
      if (garage) {
        for (let b = 0.21; b < aperture; b += 0.23)
          item(metal, x, 0.224, bottom + b, w, 0.035, 0.026, "#50565c");
      } else {
        item(metal, x, 0.233, bottom, 0.07, 0.081, aperture, white);
        item(metal, x, 0.242, bottom + aperture * 0.72, w, 0.077, 0.06, white);
        item(metal, x, 0.205, bottom - 0.085, w + 0.27, 0.37, 0.102, "#a7a7a0");
        if (store) item(metal, x + 0.12, 0.268, bottom + 0.66, 0.041, 0.08, 0.44, "#c6c3b9");
      }
    }
  }
  // Articulated entrances and shaded window bays with real projecting sills.
  if (
    commercial &&
    !long &&
    kind !== "junction" &&
    kind !== "terrace" &&
    span > 6 &&
    Math.abs(d) > 13
  ) {
    const x = span * (id % 2 ? 0.33 : -0.33);
    item(metal, x, 0.85, 2.69, 3.48, 1.81, 0.165, tint);
    item(frame, x, 0.91, -0.21, 3.47, 1.88, 0.32, "#a1a193");
    for (const side of [-1, 1]) {
      item(metal, x + 1.47 * side, 1.61, -0.23, 0.096, 0.111, 2.94, charcoal);
      for (let rung = 0; rung < 3; rung++)
        item(metal, x + 1.69 * side, 0.9, 1.66 + rung * 0.15, 0.049, 1.28, 0.052, "#999f9d");
    }
  }
  if (commercial && !long && levels > 1 && id % 3 !== 1) {
    const x = span * 0.25 * (id % 2 ? -1 : 1);
    const width = span * 0.36;
    for (let y = step; y < h - 2; y += step) {
      item(frame, x, 0.73, y - 0.18, width, 1.6, 0.19, "#d9d1bf");
      item(metal, x, 1.48, y + 0.91, width, 0.093, 0.052, charcoal);
      item(frame, x, 1.4, y, width, 0.26, 0.34, tint);
      for (let j = -width / 2; j < width / 2; j += 0.28)
        item(metal, x + j, 1.46, y + 0.26, 0.032, 0.039, 0.655, charcoal);
    }
  }
  // Fine vertical cladding and rainwater pipe.
  if (industrial || kind === "corner") {
    for (let x = -span / 2; x < span / 2; x += 0.38)
      item(metal, x, 0.218, h - 0.84, 0.042, 0.031, 0.82, tint);
  }
  metal.rod(
    at(local(span / 2 - 0.13, 0.28)),
    xyz(local(span / 2 - 0.13, 0.28), top - 0.11),
    0.065,
    "#9b9b93",
  );
}
