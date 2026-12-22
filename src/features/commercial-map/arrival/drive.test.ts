import { PAVEMENT } from "../pavement";
import { it, expect } from "vitest";
import {
  ROUTE,
  sample,
  clearBody,
  STOP,
  ground,
  roadEnd,
  roadDeck,
  road,
  offset,
  direction,
  distance,
  locate,
  angle,
  CAR,
  K,
  metres,
} from "./route";
import { Drive, neutral, canFinish, parked } from "./drive";
import { axleContact } from "./vehicle";
import { parkSnapshot } from "../parkSnapshot";
import { pointInPolygon, polygonBounds } from "../geometry";
import { URBAN_REFERENCE as city } from "../urbanReference";
import { MAIN_GATE_PORTAL } from "../permanentParkLayout";
import type { Point } from "../data/territory";
import district from "./district.generated.json";
import { writeFileSync } from "node:fs";

// Evaluate the two triangles emitted by the road strip, independently of the
// continuous height function used by the suspension. This catches grade breaks
// inside a strip, missing triangles and mismatches at the flat park deck.
function tessellatedSurface() {
  const patches = new Map<number, [Point, Point, Point][]>();
  for (let i = -12; i < roadEnd; i++) {
    const triangles: [Point, Point, Point][] = [];
    for (const [a, b, c, d] of roadDeck(i)) triangles.push([a, b, c], [a, c, d]);
    patches.set(i, triangles);
  }
  return (p: Point, s: number) => {
    for (let i = Math.floor(s) - 8; i <= s + 8; i++) {
      for (const [a, b, c] of patches.get(i) ?? []) {
        const u = b[0] - a[0],
          v = b[1] - a[1],
          x = c[0] - a[0],
          z = c[1] - a[1];
        const det = u * z - v * x;
        if (Math.abs(det) < 1e-10) continue;
        const t = ((p[0] - a[0]) * z - (p[1] - a[1]) * x) / det;
        const r = (u * (p[1] - a[1]) - v * (p[0] - a[0])) / det;
        if (t >= -1e-6 && r >= -1e-6 && t + r <= 1 + 1e-6)
          return ground(a) * (1 - t - r) + ground(b) * t + ground(c) * r;
      }
    }
    if (s < roadEnd - 4) throw Error("lacuna no pavimento " + s);
    return PAVEMENT.asphaltElevation / K;
  };
}

const gas = { ...neutral(), gas: true };
const hold = (d: Drive, n: number, input = gas) => {
  for (let i = 0; i < n; i++) d.advance(1 / 60, input);
};
it("conserva as distâncias, a cota dos pneus e o pavimento de toda a carroceria", () => {
  const asphalt = [...parkSnapshot!.urban.asphalt, ...parkSnapshot!.base.asphaltCells].map((r) => ({
    r,
    ...polygonBounds(r),
  }));
  const ring = metres(city.roundabout.center);
  const surface = tessellatedSurface();
  const badRoad: number[] = [];
  const rows = [];
  let contact = 0,
    maxSlope = 0,
    clearance = Infinity,
    projection = 0,
    heading = 0,
    low = 0;
  for (let s = 0; s < ROUTE.length; s += 0.25) {
    const a = sample(s),
      b = sample(s + 0.25);
    const error = locate(a.p, s);
    projection = Math.max(projection, Math.abs(error.s - s), error.error);
    const slope = (b.height - a.height) * 4;
    maxSlope = Math.max(Math.abs(slope), maxSlope);
    low = Math.min(low, a.height);
    const wheel = axleContact(a);
    const delta = angle(b.yaw - a.yaw);
    heading = Math.max(heading, Math.abs(delta));
    if (!clearBody(a.p, a.yaw, s) || distance(a.p, b.p) < 0.246) throw Error("projeção " + s);
    if (
      s >= ROUTE.enter &&
      s < ROUTE.leave &&
      angle(direction(ring, b.p) - direction(ring, a.p)) >= 0
    )
      throw Error("sentido " + s);
    let j = 0;
    for (const f of [-1, 1])
      for (const r of [-1, 1]) {
        const tyre = offset(a.p, a.yaw, (f * CAR.axle) / 2, (r * CAR.track) / 2);
        const height = wheel.levels[j++];
        contact = Math.max(contact, Math.abs(surface(tyre, s) - height));
        const p = offset(a.p, a.yaw, (f * CAR.length) / 2, (r * CAR.mirrors) / 2);
        const lane = locate(p, s + (f * CAR.length) / 2);
        const lim = sample(lane.s);
        clearance = Math.min(clearance, lane.side + lim.left, lim.right - lane.side);
        if (s < roadEnd + 5) continue;
        const x = p[0] * K,
          z = p[1] * K;
        if (
          !asphalt.some(
            (b) =>
              x >= b.minX &&
              x <= b.maxX &&
              z >= b.minY &&
              z <= b.maxY &&
              pointInPolygon([x, z], b.r),
          )
        )
          badRoad.push(s);
        if (
          distance(p, ring) <
            (city.roundabout.centerlineRadius - city.roundabout.roadWidth / 2) / K ||
          district.islands.some((poly) => pointInPolygon(p, poly as Point[]))
        )
          throw Error("ilha " + s);
      }
    if (Number.isInteger(s))
      rows.push(
        [s, ...a.p, a.yaw, a.curvature, a.height, slope, a.left, a.right].map((x) =>
          Number(x.toFixed(5)),
        ),
      );
  }
  const end = sample(ROUTE.length);
  expect(end.p).toEqual(STOP);
  expect(MAIN_GATE_PORTAL.canopy.front / K - end.p[0] - CAR.length / 2).toBeCloseTo(1.55);
  expect(ground(road(roadEnd).p)).toBeCloseTo(end.height);
  expect(heading).toBeLessThan(0.1);
  expect(projection).toBeLessThan(0.001);
  expect(clearance).toBeGreaterThan(0.5);
  expect(contact).toBeLessThan(0.001);
  expect(maxSlope).toBeLessThan(0.125);
  if (process.env.ARRIVAL_AUDIT) {
    writeFileSync(
      process.env.ARRIVAL_AUDIT + "/perfil.csv",
      "s,x,z,azimuteXZ_rad,curvatura_m-1,cota_m,rampa,esquerda_m,direita_m\n" +
        rows.map((r) => r.join(",")).join("\n") +
        "\n",
    );
    writeFileSync(
      process.env.ARRIVAL_AUDIT + "/geometria.json",
      JSON.stringify(
        {
          K,
          ROUTE,
          roadEnd,
          STOP,
          poseA: sample(0),
          clearance,
          contact,
          maxSlope,
          low,
          projection,
          heading,
          offPavement: badRoad.length,
        },
        null,
        2,
      ) + "\n",
    );
  }
  expect(badRoad.slice(0, 10)).toEqual([]);
});
it("completa uma vez a sequência com o mesmo acelerador a 30, 60 e 120 Hz", () => {
  const traces: number[][] = [];
  for (const hz of [30, 60, 120]) {
    const d = new Drive(),
      trace = [];
    for (let i = 0; i < hz * 160; i++) {
      const prev = d.car.s;
      d.advance(1 / hz, gas);
      if (d.blocked || d.car.s < prev - 0.001) throw Error("continuidade " + d.car.s);
      if ((i + 1) % hz === 0) trace.push(d.car.s);
    }
    expect(d.passed).toBe(6);
    expect(d.arrived).toBe(true);
    expect(d.remaining).toBeLessThan(0.12);
    const atGate = d.car;
    hold(d, 120);
    expect(d.car).toEqual(atGate);
    traces.push(trace);
  }
  for (const t of traces.slice(1))
    expect(Math.max(...t.map((v, i) => Math.abs(v - traces[0][i]) / Math.max(v, 1)))).toBeLessThan(
      0.01,
    );
});
it("não deriva no sinal, limita o tempo acumulado e respeita o freio", () => {
  const d = new Drive();
  hold(d, 150);
  expect(d.car.travel).toBe(0);
  hold(d, 180);
  const start = d.car.s;
  d.resetClock();
  d.advance(180, neutral());
  expect(d.car.s - start).toBeLessThan(3.1);
  hold(d, 240, { ...gas, brake: true });
  expect(d.car.speed).toBe(0);
  const parked = d.car;
  hold(d, 240, neutral());
  expect(distance(parked.p, d.car.p)).toBeLessThan(0.001);
});
it("prioriza o comando manual e recupera o último trecho seguro, sem saltar a rótula", () => {
  const d = new Drive();
  hold(d, 420);
  hold(d, 100, { ...gas, turn: 1 });
  expect(d.blocked).toBe(true);
  expect(d.car.speed).toBe(0);
  d.recover();
  expect(d.blocked).toBe(false);
  expect(d.car.s).toEqual(d.lastSafe);
  d.assisted = false;
  hold(d, 240, { ...gas, turn: -1 });
  expect(d.blocked).toBe(true);
  expect(locate(sample(ROUTE.leave).p, ROUTE.enter).s).toBeLessThan(ROUTE.enter + 6);
});
it("exige aproximação na ordem, alinhamento e imobilidade fora da cobertura", () => {
  const car = parked(sample(ROUTE.length));
  expect(canFinish(car, 6)).toBe(true);
  expect(canFinish(car, 5)).toBe(false);
  expect(canFinish({ ...car, yaw: Math.PI }, 6)).toBe(false);
  expect(canFinish({ ...car, p: offset(car.p, 0, 0, 9) }, 6)).toBe(false);
  expect(canFinish({ ...car, speed: 1 }, 6)).toBe(false);
  expect(canFinish({ ...car, p: offset(car.p, 0, 2, 0) }, 6)).toBe(false);
});
