import * as T from "three";
import type { Point } from "../data/territory";
import data from "./district.generated.json";
import { Batch, at, xyz } from "./mesh";
import { ground, direction, distance, offset, metres, K } from "./route";
import { URBAN_REFERENCE as city } from "../urbanReference";
import { finish } from "./finishes";

export function splitterBeds(out: T.Group, stone: Batch) {
  const turf = new Batch(),
    flowers = new Batch();
  const center = metres(city.roundabout.center);
  const radius = (city.roundabout.centerlineRadius - city.roundabout.roadWidth / 2) / K;
  function kerb(p: Point, q: Point, y: number, side: number, color: string) {
    const yaw = direction(p, q),
      a = offset(p, yaw, -0.05, side),
      b = offset(q, yaw, 0.05, side);
    stone.quad(at(p, -0.12), at(q, -0.12), at(q, y), at(p, y), color);
    stone.quad(at(p, y), at(q, y), at(b, y), at(a, y), color);
    stone.quad(at(a, -0.09), at(b, -0.09), at(b, y), at(a, y), "#898570");
  }
  for (const ring of data.islands as Point[][]) {
    turf.face(ring, (p) => ground(p) + 0.129, "#758846");
    const area = ring.reduce(
      (sum, [x, y], i) =>
        sum + x * ring[(i + 1) % ring.length][1] - y * ring[(i + 1) % ring.length][0],
      0,
    );
    ring.forEach((p, i) =>
      kerb(p, ring[(i + 1) % ring.length], 0.187, Math.sign(area) * 0.27, "#dfc770"),
    );
  }
  const secondary = metres(city.secondaryJunction.center);
  for (const ring of data.edges as Point[][]) {
    for (let i = 1; i < ring.length; i++) {
      const p = ring[i - 1],
        q = ring[i];
      if (distance(p, q) < 0.08) continue;
      if (distance(p, center) > 63 || distance(q, center) > 71) continue;
      kerb(p, q, 0.155, 0.25, "#c1b690");
    }
  }
  // Raised bed inside the separate Rua Brasil loop. Its radius comes
  // from the loop itself, not the monument at the next junction.
  const inner = (city.secondaryJunction.radius - city.secondaryJunction.roadWidth / 2) / K;
  const bed = Array.from({ length: 48 }, (_, i) =>
    offset(secondary, (i * Math.PI) / 24, inner - 0.13, 0),
  );
  bed.forEach((p, i) => kerb(p, bed[(i + 1) % bed.length], 0.148, 0.213, "#d2be85"));
  turf.face(bed, (q) => ground(q) + 0.092, "#7c8b45");
  const arc = (i: number, r: number) => offset(center, (i * Math.PI) / 48, r, 0);
  for (let i = 0; i < 96; i++) {
    const strip = (a: number, b: number, c: string) =>
      turf.quad(
        at(arc(i, a), 0.115),
        at(arc(i, b), 0.115),
        at(arc(i + 1, b), 0.115),
        at(arc(i + 1, a), 0.115),
        c,
      );
    strip(2.22, 3.77, "#aca686");
    strip(3.77, 6.05, "#694f35");
    strip(6.05, radius - 0.25, "#758e44");
    for (let j = 0; j < 4; j++) {
      const p = arc(i + 0.5 * (j % 2), 4.2 + 0.44 * j + 0.17 * Math.sin(i * 76)),
        y = ground(p) + 0.38 + 0.08 * Math.cos(i);
      const petal = j % 3 ? "#597335" : "#91a641";
      for (let a = 0; a < 6; a++) {
        const leaf = offset(p, a * 2.4, 0.25 + 0.08 * Math.sin(i + a), 0);
        flowers.quad(
          at(p, 0.13),
          xyz(offset(leaf, a * 2.4, -0.05, -0.092), y),
          xyz(leaf, y + 0.09),
          xyz(offset(leaf, a * 2.4, -0.05, 0.092), y),
          petal,
        );
      }
      if ((i + j) % 3 === 1)
        flowers.rod(
          xyz(p, y - 0.04),
          xyz(p, y + 0.09),
          0.036,
          i % 3 ? "#f5b860" : "#d57045",
          0.097,
          5,
        );
    }
  }
  turf.emit(out, finish("turf"), "arrival-soil-beds");
  flowers.emit(
    out,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    "arrival-planting",
  );
}
