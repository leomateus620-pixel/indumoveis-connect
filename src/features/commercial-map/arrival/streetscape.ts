import type { Point } from "../data/territory";
import { URBAN_REFERENCE as city } from "../urbanReference";
import { Batch, at, xyz } from "./mesh";
import { ground, metres, offset, road, roadEnd } from "./route";
import district from "./district.generated.json";

// A few unbranded parked vehicles in existing stalls and set-backs. They are
// transient scale references, never evidence of traffic or available spaces.
function parked(body: Batch, p: Point, yaw: number, tint: string, hatch = false) {
  const g = ground(p) + 0.024;
  const pt = (x: number, z: number) => offset(p, yaw, x, z);
  const glass = "#304149",
    tyre = "#202125";
  const outline = (length: number, w: number, x: number, y: number) =>
    [
      [-length / 2 + 0.21, -w],
      [-length / 2, -w + 0.23],
      [-length / 2, w - 0.23],
      [-length / 2 + 0.21, w],
      [length / 2 - 0.26, w],
      [length / 2, w - 0.23],
      [length / 2, -w + 0.23],
      [length / 2 - 0.26, -w],
    ].map(([a, b]) => xyz(pt(a + x, b), g + y));
  const belt = outline(4.18, 0.887, 0, 0.86),
    floor = outline(4.08, 0.846, 0, 0.274);
  const shoulder = outline(hatch ? 3.06 : 2.81, 0.795, hatch ? -0.394 : -0.296, 0.92);
  const top = outline(hatch ? 2.25 : 1.62, 0.64, -0.4, hatch ? 1.55 : 1.403);
  for (let j = 0; j < 8; j++) {
    const k = (j + 1) % 8;
    body.quad(floor[j], floor[k], belt[k], belt[j], tint);
    body.quad(belt[j], belt[k], shoulder[k], shoulder[j], tint);
    body.quad(shoulder[j], shoulder[k], top[k], top[j], glass);
  }
  body.face(
    top.map(([x, , z]) => [x, z]),
    top[0][1],
    tint,
  );
  body.box(pt(-2.038, 0), yaw, g + 0.335, 0.09, 0.112, 1.32, "#35383c");
  body.box(pt(-2.09, 0), yaw, g + 0.598, 0.048, 0.139, 0.438, "#d1d0c9");
  body.box(pt(2.06, 0), yaw, g + 0.454, 0.102, 0.205, 1.07, tyre);
  for (const side of [-1, 1]) {
    body.box(pt(0.848, side * 0.933), yaw, g + 0.956, 0.194, 0.102, 0.192, tint);
    body.box(pt(-0.119, side * 0.884), yaw, g + 0.711, 0.17, 0.036, 0.028, "#c8c3bc");
    body.rod(
      xyz(pt(hatch ? -1.87 : -1.63, side * 0.762), g + 0.917),
      xyz(pt(hatch ? -1.49 : -1.16, side * 0.64), top[0][1]),
      0.061,
      tint,
    );
    body.rod(
      xyz(pt(hatch ? 1.05 : 1.04, side * 0.762), g + 0.91),
      xyz(pt(hatch ? 0.682 : 0.39, side * 0.63), top[0][1]),
      0.047,
      tint,
    );

    body.rod(
      xyz(pt(-0.31, side * 0.791), g + 0.916),
      xyz(pt(-0.41, side * 0.65), top[0][1]),
      0.048,
      tyre,
    );
    body.box(pt(2.091, side * 0.473), yaw, g + 0.65, 0.055, 0.12, 0.373, "#e6e1d6");
    body.box(pt(-2.088, side * 0.521), yaw, g + 0.62, 0.063, 0.175, 0.319, "#a32224");
    for (const x of [-1.28, 1.28]) {
      const y = ground(pt(x, side * 0.813)) + 0.339;
      const hub = (z: number) => xyz(pt(x, side * z), y);
      body.rod(hub(0.706), hub(0.922), 0.318, tyre, 0.318, 14);
      function rim(z: number, radius: number, color: string) {
        const edge = (i: number) => {
          const t = (i * Math.PI) / 8;
          return xyz(pt(x + radius * Math.cos(t), side * z), y + radius * Math.sin(t));
        };
        for (let j = 0; j < 16; j += 2) body.quad(hub(z), edge(j), edge(j + 1), edge(j + 2), color);
      }
      rim(0.922, 0.318, tyre);
      rim(0.929, 0.198, "#969795");
      rim(0.935, 0.146, "#42474b");
      rim(0.942, 0.072, "#b2b0aa");
      for (let j = 0; j < 5; j++) {
        const a = j * Math.PI * 0.4;
        body.rod(
          hub(0.942),
          xyz(pt(x + 0.175 * Math.cos(a), side * 0.942), y + 0.175 * Math.sin(a)),
          0.019,
          "#c2c0bb",
          0.031,
          4,
        );
      }
      body.rod(hub(0.93), hub(0.937), 0.077, tyre, 0.077, 8);
    }
  }
}
export function streetscape(b: Batch) {
  const section = city.avenueSection;
  const colors = ["#ddd9cd", "#57606a", "#e5e5e1", "#7d2834", "#344250", "#a9a6a1"];
  const south = section.parkingSouth,
    north = section.asphaltNorth + 0.55;
  const park = (bay: number): Point =>
    metres([
      section.parkingStart + 1.25 * (bay + 0.5) + (south - north) * 0.275,
      (north + south) / 2,
    ]);
  for (const i of [5, 9, 10, 18, 30, 33, 39, 54, 56, 61, 63, 74, 88, 92, 100, 104, 110, 117]) {
    parked(b, park(i), Math.atan2(-1, 0.55) + (i % 3 ? 0 : Math.PI), colors[i % 6], i % 2 === 1);
  }
  for (const [s, r, i, dir] of [
    [1, 11.9, 0, 1],
    [8, 11.9, 4, 1],
    [40, 11.9, 2, 1],
    [49, 11.9, 3, 1],
    [192, -18, 1, -1],
    [215, -18, 2, 1],
    [367, -12.3, 1, 1],
    [584, -12.1, 5, 1],
    [723, 12, 2, 1],
    [752, -12.3, 3, 1],
    [770, -12.4, 0, 1],
    [897, -11.86, 4, -1],
    [1001, -11.9, 5, -1],
    [1078, -12, 2, 1],
  ]) {
    const { p, yaw } = road(s);
    parked(
      b,
      offset(p, yaw, 0, r),
      yaw + (s < 60 ? 1.34 : dir === 1 ? 0 : Math.PI),
      colors[i],
      i < 3,
    );
  }
  // Guarding the planted strip at the park and lamp arms over the north walk.
  for (let x = -15; x < 130; x += 16.6) {
    const p = metres([x, section.asphaltNorth - 0.4]),
      head = metres([x, section.asphaltNorth + 0.88]);
    b.rod(at(p, -0.28), at(p, 8.4), 0.14, "#817c72", 0.084);
    b.rod(at(p, 7.3), at(head, 8.21), 0.055, "#727579");
    b.box(head, 0, ground(p) + 8.14, 0.39, 0.137, 0.94, "#424748");
    b.box(head, 0, ground(p) + 8.12, 0.345, 0.027, 0.842, "#fbf5d6");
  }
  for (let x = -13; x < 129; x += 1.25) {
    const p = metres([x, section.asphaltNorth - 1.35]),
      q = metres([x + 1.25, section.asphaltNorth - 1.35]);
    b.rod(at(p, -0.32), at(p, 1.62), 0.064, "#475244");
    for (const h of [0.32, 1.58]) b.rod(at(p, h), at(q, h), 0.034, "#50594a", 0.034, 4);
    for (let n = 1; n < 10; n++) {
      const a = metres([x + n * 0.125, section.asphaltNorth - 1.35]);
      b.rod(at(a, 0.32), at(a, 1.58), 0.018, "#596254", 0.018, 3);
    }
  }
  // Short walls and slatted screens at the ends of deeper setbacks. Step
  // each span with the grade. Never bridge a side road or fill a gap in the data.
  for (const [start, end, side, setback, id] of district.forecourts) {
    if (setback < 12 || end - start < 9 || end > roadEnd || start < 220 || id === 12727) continue;
    const from = start + 0.35,
      until = Math.min(end - 5, start + 6);
    const pt = (s: number) => {
      const a = road(s);
      return offset(a.p, a.yaw, 0, side * 10.18);
    };
    const wall = id % 3 === 0;
    for (let x = from; x < until; x += 2) {
      if (district.crossings.some(([s, d, w]) => side === d && Math.abs(x - s) < w / 2 + 4))
        continue;
      const a = pt(x),
        q = pt(x + 2),
        yaw = road(x).yaw;
      const y = ground(a);
      b.box(
        pt(x + 1),
        yaw,
        y - 0.32,
        2.064,
        wall ? 1.42 : 0.79,
        0.25,
        wall ? "#af8465" : "#c6bfb1",
      );
      for (const p of [a, q]) b.box(p, yaw, y - 0.16, 0.175, 1.84, 0.29, "#9e998f");
      b.rod(at(a, 1.61), at(q, 1.61), 0.037, "#424949");
      for (let j = 1; j < 11; j++) {
        const p = pt(x + (j * 2) / 11);
        b.box(p, yaw, ground(p) + (wall ? 0.85 : 0.19), 0.06, wall ? 0.79 : 1.45, 0.065, "#3e4446");
      }
    }
  }
}
