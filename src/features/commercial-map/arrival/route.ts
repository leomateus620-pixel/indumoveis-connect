import type { Point } from "../data/territory";
import { MAIN_GATE_PORTAL as gate } from "../permanentParkLayout";
import { parkSnapshot } from "../parkSnapshot";
import { polygonBounds, pointInPolygon } from "../geometry";
import { PAVEMENT } from "../pavement";
import {
  REFERENCE_UNITS_PER_METRE as K,
  REFERENCE_WAYS,
  projectReferenceCoordinate,
  projectReferenceNode,
  URBAN_REFERENCE as city,
} from "../urbanReference";
import survey from "./axis.json";

// Metres, with the drawing's XZ orientation. +X is forward at heading 0, +Z is right.
export { K };
export const CAR = {
  length: 4.36,
  width: 1.84,
  mirrors: 2.09,
  height: 1.61,
  track: 1.57,
  axle: 2.64,
  tyre: 0.342,
  eyes: 1.21,
};
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const angle = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const direction = (a: Point, b: Point) => Math.atan2(b[1] - a[1], b[0] - a[0]);
export function offset(p: Point, yaw: number, forward: number, right: number): Point {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [p[0] + c * forward - s * right, p[1] + s * forward + c * right];
}
export const metres = ([x, z]: Point): Point => [x / K, z / K];
const regional = metres([95, 28]);
const { u, v } = city.axis;
export function fromEN(e: number, n: number): Point {
  return [regional[0] + u[0] * e + u[1] * n, regional[1] + v[0] * e + v[1] * n];
}
export function ground([x, z]: Point) {
  const n = (x - regional[0]) * u[1] + (z - regional[1]) * v[1];
  const e = (x - regional[0]) * u[0] + (z - regional[1]) * v[0];
  const i = clamp((n - survey.north) / survey.step, 0, survey.relative.length - 1.001);
  const j = Math.floor(i);
  const cross = e - mix(survey.east[j], survey.east[j + 1], i - j);
  const side = cross < 0 ? 0 : 1;
  const lateral =
    clamp((Math.abs(cross) - 18) / 102, 0, 1) *
    mix(survey.cross[j][side], survey.cross[j + 1][side], i - j);
  // Hermite profile through the 10 m stations, with zero tangents at
  // extrema so that the visual pitch eases into the valley and the flat deck.
  const profile = survey.relative,
    a = profile[j],
    b = profile[j + 1];
  const slope = (l: number, r: number) => (l * r > 0 ? (2 * l * r) / (l + r) : 0);
  const inSlope = slope(a - (profile[j - 1] ?? a), b - a),
    outSlope = slope(b - a, (profile[j + 2] ?? b) - b);
  const t = i - j;
  return (
    lateral +
    PAVEMENT.asphaltElevation / K +
    mix(a, b, t * t * (3 - 2 * t)) +
    t * (1 - t) * ((1 - t) * inSlope - t * outSlope)
  );
}
const approach = survey.approach.map((ll) => metres(projectReferenceCoordinate(ll)));
function segment(id: string, from: string, to: string) {
  const { nodes, tags } = REFERENCE_WAYS[id];
  const a = nodes.indexOf(from),
    b = nodes.indexOf(to);
  if (a < 0 || b <= a || tags.oneway === "-1") throw Error("Via incompatível " + id);
  return nodes.slice(a + 1, b + 1).map((n) => metres(projectReferenceNode(n)));
}
const entry = segment("891242797", "7776485886", "7776485906");
const island = [
  ...segment("833033189", "7776485906", "7776485916"),
  ...segment("949273418", "7776485916", "7776485898"),
];
const exit = segment("1553497179", "7776485898", "8787950866");
const avenue = segment("953262435", "8787950866", "2470629442");
const spine = approach.concat(entry, island, exit, avenue);
const lengths = [0];
for (let i = 1; i < spine.length; i++)
  lengths.push(lengths[i - 1] + distance(spine[i - 1], spine[i]));
const start = lengths[6] - 14;
const fork = lengths[approach.length - 1];
const ringIn = lengths[approach.length];
const ringOut = lengths[approach.length + island.length];
const avenueStart = lengths[approach.length + island.length + exit.length];
const bridge = [lengths[11] - start, lengths[12] - start];
const end = lengths.at(-1)!;
const opening = (gate.booths[1].right + gate.booths[2].left) / (2 * K);
const stopX = gate.canopy.front / K - CAR.length / 2 - 1.55;
export const STOP: Point = [stopX, opening];
const stop = end - (spine.at(-1)![0] - stopX);
const ease = (t: number) => {
  const f = clamp(t, 0, 1);
  return f * f * (3 - 2 * f);
};
function linear(d: number): Point {
  let i = 1;
  while (i < lengths.length - 1 && lengths[i] < d) i++;
  const a = spine[i - 1],
    b = spine[i],
    t = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
  return [mix(a[0], b[0], t), mix(a[1], b[1], t)];
}
// A symmetric compact kernel rounds only mapped corners. It cannot select a different arm.
function smooth(sample: (d: number) => Point, d: number, r: number): Point {
  let x = 0,
    z = 0,
    w = 0;
  for (let j = -4; j <= 4; j++) {
    const weight = 5 - Math.abs(j),
      p = sample(d + (j * r) / 4);
    x += p[0] * weight;
    z += p[1] * weight;
    w += weight;
  }
  return [x / w, z / w];
}
export const roadEnd = lengths[approach.length - 6] - start;
export const roadBridge = bridge;
export function road(s: number) {
  const d = s + start,
    r = 9 * (1 - ease((s - roadEnd + 16) / 14));
  const p = smooth(linear, d, r),
    yaw = direction(smooth(linear, d - 0.2, r), smooth(linear, d + 0.2, r));
  return { p, yaw, half: mix(6.65, 3.2 / K, ease((s - roadEnd + 45) / 45)) };
}
// Cross sections are shared by the asphalt builder and its mesh audit.
// Wide, single quads cut through the slope where Tuparendi changes direction.
export function roadDeck(s: number): [Point, Point, Point, Point][] {
  const a = road(s),
    b = road(Math.min(s + 1, roadEnd));
  const left = (i: number) => offset(a.p, a.yaw, 0, a.half * (i / 5 - 1));
  const right = (i: number) => offset(b.p, b.yaw, 0, b.half * (i / 5 - 1));
  return Array.from({ length: 10 }, (_, i) => [left(i), left(i + 1), right(i + 1), right(i)]);
}
function lane(d: number): Point {
  if (d < fork) {
    const { p, yaw } = road(d - start);
    return offset(p, yaw, 0, 1.95 * (1 - ease((d - fork + 27) / 40)));
  }
  const p = linear(d);
  if (d < ringIn)
    return offset(
      p,
      direction(spine[approach.length - 1], entry[0]),
      0,
      1.95 * (1 - ease((d - fork + 27) / 40)),
    );
  if (d < ringOut) {
    const center = metres(city.roundabout.center);
    return offset(center, direction(center, p), city.roundabout.centerlineRadius / K, 0);
  }
  // Follow the registered carriageway and its painted centre, not the parking bays.
  const target = (city.avenueSection.centerLine + 0.93) / K;
  const z = mix(p[1], target, ease((d - avenueStart + 1) / 15));
  return [p[0], mix(z, opening, ease((d - stop + 42) / 36))];
}
export type Section = {
  p: Point;
  yaw: number;
  s: number;
  curvature: number;
  left: number;
  right: number;
  height: number;
};
const sections: Section[] = [];
function build() {
  let prev: Point | undefined,
    s = 0;
  const stations = [fork, ringIn, ringOut, avenueStart].map(() => 0);
  for (let d = start; ; d = Math.min(d + 0.5, stop)) {
    const p = d === stop ? STOP : smooth(lane, d, d < fork - 40 ? 2 : d > ringOut + 18 ? 8 : 6);
    if (prev) s += distance(p, prev);
    prev = p;
    [fork, ringIn, ringOut, avenueStart].forEach((a, j) => {
      if (d <= a) stations[j] = s;
    });
    const divided = d > fork - 5 && d < avenueStart + 20;
    sections.push({
      p,
      s,
      yaw: 0,
      curvature: 0,
      height: ground(p),
      left: divided ? 2.64 : 2.05,
      right: divided ? 2.65 : d < fork ? 4.49 : 3.86,
    });
    if (d === stop) break;
  }
  const at = (i: number) => sections[clamp(i, 0, sections.length - 1)];
  sections.forEach((a, i) => (a.yaw = direction(at(i - 2).p, at(i + 2).p)));
  sections.forEach(
    (a, i) => (a.curvature = angle(at(i + 3).yaw - at(i - 3).yaw) / (at(i + 3).s - at(i - 3).s)),
  );
  return {
    fork: stations[0],
    enter: stations[1],
    leave: stations[2],
    avenue: stations[3],
    length: s,
  };
}
export const ROUTE = build();
function indexAt(s: number) {
  let i = 0,
    j = sections.length - 1;
  while (j > i + 1) {
    const m = (i + j) >> 1;
    if (sections[m].s <= s) i = m;
    else j = m;
  }
  return i;
}
export function sample(s: number): Section {
  const i = indexAt(s),
    a = sections[i],
    b = sections[i + 1],
    t = (s - a.s) / (b.s - a.s);
  return {
    s,
    p: [mix(a.p[0], b.p[0], t), mix(a.p[1], b.p[1], t)],
    yaw: a.yaw + t * angle(b.yaw - a.yaw),
    height: mix(a.height, b.height, t),
    curvature: mix(a.curvature, b.curvature, t),
    left: mix(a.left, b.left, t),
    right: mix(a.right, b.right, t),
  };
}
// Continuation projection, limited to the travelled neighbourhood even on the ring.
export function locate(p: Point, hint: number) {
  const i = indexAt(hint);
  let best = Infinity,
    s = hint,
    side = 0;
  for (let j = Math.max(0, i - 9); j <= Math.min(i + 9, sections.length - 2); j++) {
    const a = sections[j],
      b = sections[j + 1],
      dx = b.p[0] - a.p[0],
      dz = b.p[1] - a.p[1];
    const x = p[0] - a.p[0],
      z = p[1] - a.p[1],
      ds = b.s - a.s;
    const t = clamp((x * dx + z * dz) / ds, j === 0 ? -4 : 0, j === sections.length - 2 ? 5 : ds);
    const err = (x - (dx * t) / ds) ** 2 + (z - (dz * t) / ds) ** 2;
    if (err < best) {
      best = err;
      s = a.s + t;
      side = (z * dx - x * dz) / ds;
    }
  }
  return { s, side, error: Math.sqrt(best) };
}
// Use the actual triangles for the junction and the approach to A3 as a
// second limit. A fixed-width offset can miss the narrow merge by the splitter.
const pavement = new Map<number, Point[][]>();
const cell = (x: number, z: number) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
if (parkSnapshot)
  for (const shape of [...parkSnapshot.urban.asphalt, ...parkSnapshot.base.asphaltCells]) {
    const bounds = polygonBounds(shape);
    if (bounds.maxY < 48 || bounds.minY > 121 || bounds.minX > 150 || bounds.maxX < -123) continue;
    for (let x = Math.floor(bounds.minX / 8); x <= Math.floor(bounds.maxX / 8); x++)
      for (let z = Math.floor(bounds.minY / 8); z <= Math.floor(bounds.maxY / 8); z++) {
        const id = cell(x * 8, z * 8);
        if (!pavement.has(id)) pavement.set(id, []);
        pavement.get(id)!.push(shape);
      }
  }
export function onPavement(q: Point) {
  const p: Point = [q[0] * K, q[1] * K];
  return pavement.get(cell(...p))?.some((poly) => pointInPolygon(p, poly)) ?? false;
}
export function clearBody(p: Point, yaw: number, hint: number) {
  for (const f of [-CAR.length / 2, 0, CAR.length / 2]) {
    for (const r of [-CAR.mirrors / 2, CAR.mirrors / 2]) {
      const q = offset(p, yaw, f, r);
      const { s, side, error } = locate(q, hint + f),
        a = sample(s);
      if (s > roadEnd + 1 && parkSnapshot && !onPavement(q)) return false;
      if (error > 5 || side < -a.left || side > a.right || q[0] > gate.canopy.front / K - 0.65)
        return false;
    }
  }
  return true;
}
