import { benvenuto } from "./benvenuto";
import * as T from "three";
import {
  fromEN,
  sample,
  ROUTE,
  metres,
  road,
  roadBridge,
  roadEnd,
  roadDeck,
  ground,
  offset,
  direction,
} from "./route";
import { finish as surfaceMaterial } from "./finishes";
import { streetscape } from "./streetscape";
import { splitterBeds } from "./islands";
import { xyz, at, Batch } from "./mesh";
import type { Point } from "../data/territory";
import { URBAN_REFERENCE } from "../urbanReference";
import { aerialShader, type LandscapeUniforms } from "../regionalLandscape";
import district from "./district.generated.json";

export const { bounds, shoulder } = district;
const paint = "#ead9a1",
  yellow = "#e6b746";
export function createAvenue(out: T.Group, uniforms: LandscapeUniforms) {
  const verge = new Batch(),
    pavers = new Batch(),
    asphalt = new Batch(),
    base = new Batch(),
    finish = new Batch(),
    soil = new Batch();
  for (const [west, south, east, north] of [bounds, shoulder]) {
    // Replace only the loaded window. Overlap the underlying soil and close its cut edges.
    const surface = (x: number, z: number) => at(fromEN(x, z), -0.145);
    for (let n = south - 2; n < north + 2; n += 5) {
      for (let x = west - 2; x < east + 2; x += 8) {
        const right = Math.min(east + 2, x + 8);
        const a = surface(x, n),
          b = surface(right, n),
          c = surface(right, n + 5),
          d = surface(x, n + 5);
        soil.quad(a, b, c, d, "#7e8d51");
        for (const [p, q] of [
          ...(x === west - 2 ? [[a, d]] : []),
          ...(right === east + 2 ? [[b, c]] : []),
          ...(n === south - 2 ? [[a, b]] : []),
          ...(n + 5 >= north + 2 ? [[c, d]] : []),
        ]) {
          soil.quad(p, q, [q[0], -88, q[2]], [p[0], -88, p[2]], "#71694c");
        }
      }
    }
  }
  const grass = surfaceMaterial("turf");
  // Keep the registered landscape chromatic variation but give the near soil
  // metric grain, relief, direct sunlight and dynamic shadows.
  const hook = grass.onBeforeCompile;
  grass.onBeforeCompile = (shader, renderer) => {
    hook.call(grass, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader =
      aerialShader +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
   if(landscapeActive){
    vec3 aerial=landscapeAerial(place.xz*${URBAN_REFERENCE.unitsPerMetre});
    float built=smoothstep(-.025,.03,aerial.r-aerial.g);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.24,.168),built*.69);
    diffuseColor.rgb=mix(diffuseColor.rgb,aerial,.21+.64*smoothstep(62.,245.,cameraPosition.y));
   }`,
      );
  };
  grass.customProgramCacheKey = () => "avenue-ground";
  soil.emit(out, grass, "arrival-soil");
  splitterBeds(out, base);
  streetscape(base);
  benvenuto(base, pavers, verge);
  for (const [width, stream, vertices] of district.streets as [number, number, Point[]][]) {
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1],
        b = vertices[i],
        yaw = direction(a, b);
      const corners = [
        offset(a, yaw, -0.18, -width / 2),
        offset(a, yaw, -0.18, width / 2),
        offset(b, yaw, 0.18, width / 2),
        offset(b, yaw, 0.18, -width / 2),
      ];
      const [l, r, x, y] = corners.map((p) => at(p, stream ? -0.096 : -0.036));
      asphalt.quad(l, r, x, y, stream ? "#4e7770" : "#656463", true);
    }
  }
  const [bridgeStart, bridgeEnd] = roadBridge;
  const joins = district.crossings;
  const opening = (s: number, side: number) =>
    joins.some(([d, j, w]) => side === j && Math.abs(s - d) < w / 2 + 1.6);
  const access = (s: number, side: number) =>
    side === -1 &&
    ((s > 24 && s < 38) || (s > 83 && s < 96) || (s > 175 && s < 190) || (s > 209 && s < 225));
  // Both boundaries are sampled in the very same metric frame as the tyre contacts.
  for (let s = -90; s < ROUTE.fork - 2; s++) {
    const a = road(s),
      b = road(s >= roadEnd ? s + 1 : Math.min(s + 1, roadEnd));
    const strip = (batch: Batch, from: number, to: number, y: number, color: string, dy = y) => {
      batch.quad(
        at(offset(a.p, a.yaw, 0, from), y),
        at(offset(a.p, a.yaw, 0, to), dy),
        at(offset(b.p, b.yaw, 0, to), dy),
        at(offset(b.p, b.yaw, 0, from), y),
        color,
        true,
      );
    };
    const w = a.half;
    if (s > roadEnd) {
      // The opposite side hosts the mapped secondary junction. Carry only
      // the unobstructed east kerb through the existing park pavement.
      if (s > 1138 && !opening(s, 1)) {
        strip(base, w, w, -0.16, "#a49982", 0.157);
        strip(base, w, w + 0.22, 0.157, "#d9bd69");
        strip(pavers, w + 0.22, w + 2.58, 0.157, "#b6af9e");
        strip(base, w + 2.58, w + 2.58, 0.157, "#92846e", -0.16);
        strip(pavers, w + 2.58, 14, 0.047, "#a39988");
      }
      continue;
    }
    const seam = Math.min(1, Math.max(0, (s - roadEnd + 50) / 50));
    const grey = (v: number) => Math.round(v + seam * 23).toString(16);
    for (const [a, b, c, d] of roadDeck(s))
      asphalt.quad(at(a), at(b), at(c), at(d), "#" + grey(87) + grey(89) + grey(91), true);
    // Kerb channel, paired wear tracks and concrete approaches. The openings
    // for the intersecting streets take precedence over all shoulder furniture.
    if (Math.abs(s - 14) > 6 && s < roadEnd - 46) {
      for (const side of [-1, 1])
        for (const tyre of [1.16, 2.74]) {
          strip(asphalt, side * (tyre - 0.26), side * (tyre + 0.26), 0.002, "#525456");
        }
    }
    if (Math.abs(s - 14) > 6) {
      for (const i of [-1, 1]) strip(finish, i * 0.06, i * 0.166, 0.007, yellow);
    }
    for (const side of [-1, 1]) {
      const ramp = access(s, side);
      if (opening(s, side)) continue;
      strip(base, side * (w - 0.32), side * w, 0.005, "#979181");
      strip(asphalt, side * (w - 0.58), side * (w - 0.32), 0.004, "#484849");
      if (s % 31 === 1 && !ramp) {
        for (let i = 0; i < 4; i++)
          strip(
            base,
            side * (w - 0.29 + 0.066 * i),
            side * (w - 0.25 + 0.066 * i),
            0.013,
            "#363536",
          );
      }
      const fore = district.forecourts.find(([a, b, d]) => side === d && s >= a - 2 && s <= b + 2);
      const station = side === -1 && s > 171 && s < 229;
      const yard = station || fore;
      const depth = station ? 34 : fore ? Math.min(37, fore[3] + 12) : 14;
      for (let r = w + 2.75; r < depth; r += 2.5) {
        const end = Math.min(depth, r + 2.5);
        strip(
          yard ? pavers : verge,
          r * side,
          end * side,
          yard ? 0.013 : -0.041,
          yard ? (station ? "#bcb7aa" : fore?.[4] === 9801 ? "#918e86" : "#b0a895") : "#849252",
        );
      }
      if (
        !ramp &&
        yard &&
        depth > 17 &&
        (fore?.[4] === 9801 || fore?.[4] === 2321) &&
        s % 3 === 0
      ) {
        const peg = (f: number, d: number) => at(offset(a.p, a.yaw, f, d * side), 0.033);
        finish.quad(peg(0, 9.48), peg(0.09, 9.48), peg(1.28, 14.3), peg(1.19, 14.3), "#eee6bd");
      }
      if (s % 7 === 0) strip(finish, side * 4.07, side * 4.17, 0.008, paint);
      const y = ramp ? 0.022 : 0.146;
      strip(base, side * w, side * w, -0.09, "#8f8b7c", y);
      strip(
        base,
        side * w,
        side * (w + 0.22),
        y,
        s < 95 || s > roadEnd - 55 ? "#e5b849" : "#c9c4b1",
      );
      strip(pavers, side * (w + 0.22), side * (w + 2.75), y, s % 4 === 0 ? "#c1bbaa" : "#c9c4b9");
      strip(
        pavers,
        side * (w + 1.16),
        side * (w + 1.49),
        y + 0.004,
        s < 96 ? "#bc7950" : "#a99a80",
      );
      strip(base, side * (w + 2.75), side * (w + 2.75), y, "#918b76", -0.15);
      if (s > bridgeStart && s < bridgeEnd) {
        const p = offset(a.p, a.yaw, 0, side * (w + 2.4)),
          q = offset(b.p, b.yaw, 0, side * (w + 2.4));
        base.rod(at(p, 0.12), at(p, 1.18), 0.06, "#b4bab6");
        for (const h of [0.61, 1.16]) base.rod(at(p, h), at(q, h), 0.06, "#e6ded1");
      }
    }
  }
  const signal = road(14);
  const bar = (s: number, l: number, r: number, span: number) => {
    const { p, yaw } = road(s);
    const pt = (along: number, lat: number) => at(offset(p, yaw, along, lat), 0.012);
    finish.quad(pt(0, l), pt(0, r), pt(span, r), pt(span, l), "#e9e8de");
  };
  bar(4, 0.22, 6.3, 0.42);
  for (let j = -6; j <= 5; j++) bar(5.9, j, j + 0.48, 3.2);
  for (const side of [-1, 1]) {
    const p = offset(signal.p, signal.yaw, side * 5.8, side * 7.2),
      end = offset(p, signal.yaw, 0, -side * 5.1);
    const y = ground(p);
    base.rod(xyz(p, y), xyz(p, y + 5.96), 0.12, "#515557", 0.079);
    base.rod(xyz(p, y + 5.88), xyz(end, y + 5.88), 0.082, "#53595a");
    base.box(p, signal.yaw, y + 0.96, 0.24, 0.33, 0.32, "#e9b742");
    base.box(end, signal.yaw, y + 4.43, 0.31, 1.39, 0.57, "#24272a");
    const control = offset(p, signal.yaw, 0.14 * side, 0.12);
    base.box(control, signal.yaw, y + 1, 0.134, 0.24, 0.17, "#373a39");
    base.rod(
      xyz(control, y + 1.12),
      xyz(offset(control, signal.yaw, 0.109 * side, 0), y + 1.12),
      0.047,
      "#ffcb52",
    );
    for (let j = 0; j < 3; j++) {
      const hood = offset(end, signal.yaw, -side * 0.29, 0);
      base.box(hood, signal.yaw, y + 5.747 - j * 0.443, 0.336, 0.036, 0.402, "#23272c");
    }
  }
  const lights = ["#ff392e", "#efa11a", "#13df82"].map((color, j) => {
    const mat = new T.MeshBasicMaterial({ color });
    const p = offset(signal.p, signal.yaw, 5.8, 2.1);
    for (const side of [-1, 1]) {
      const light = new T.Mesh(new T.SphereGeometry(0.171, 12, 8), mat);
      const q = offset(p, signal.yaw, side * 0.147, 0);
      light.position.set(
        q[0],
        ground(offset(signal.p, signal.yaw, 5.8, 7.2)) + 5.56 - 0.443 * j,
        q[1],
      );
      out.add(light);
    }
    return mat;
  });
  // Tapered monument with a stepped stone plinth and recessed bronze panels on the existing island.
  const center = metres(URBAN_REFERENCE.roundabout.center);
  const y0 = ground(center);
  base.rod(xyz(center, y0), xyz(center, y0 + 0.47), 2.33, "#aa997a", 2.16, 24);
  base.box(center, 0.3, y0 + 0.45, 3.2, 0.6, 3.2, "#d6bf87");
  const contour = (i: number, r: number, y: number) =>
    xyz(offset(center, 0.3 + (i * Math.PI) / 2, r, 0), y0 + y);
  for (let j = 0; j < 4; j++) {
    base.quad(
      contour(j, 1.88, 1.05),
      contour(j + 1, 1.88, 1.05),
      contour(j + 1, 0.18, 11.64),
      contour(j, 0.18, 11.64),
      j % 2 ? "#e0c482" : "#dfb863",
    );
    const yaw = 0.3 + (j * Math.PI) / 2 + Math.PI / 4;
    base.box(offset(center, yaw, 1.273, 0), yaw, y0 + 1.25, 0.118, 1.21, 1.05, "#775329");
  }
  base.face(
    Array.from({ length: 4 }, (_, i) => offset(center, 0.3 + (i * Math.PI) / 2, 0.18, 0)),
    y0 + 11.64,
    "#d8b760",
  );
  // Narrow raised kerb on the inner edge and short yield bars at the mapped entry.
  const radius =
    (URBAN_REFERENCE.roundabout.centerlineRadius - URBAN_REFERENCE.roundabout.roadWidth / 2) /
    URBAN_REFERENCE.unitsPerMetre;
  for (let i = 0; i < 80; i++) {
    const arc = (j: number, r: number) => offset(center, (j * Math.PI) / 40, r, 0);
    const p = arc(i, radius),
      q = arc(i + 1, radius);
    base.wall(p, q, y0, y0 + 0.16, "#e6b442");
    base.quad(
      at(p, 0.16),
      at(q, 0.16),
      at(arc(i + 1, radius - 0.34), 0.16),
      at(arc(i, radius - 0.34), 0.16),
      "#fed369",
    );
  }
  const lane = sample(ROUTE.enter - 6);
  for (let i = -2; i <= 2; i++) {
    const p = offset(lane.p, lane.yaw, 0, i * 0.92);
    finish.face(
      [offset(p, lane.yaw, 0, -0.31), offset(p, lane.yaw, 0, 0.31), offset(p, lane.yaw, -0.9, 0)],
      ground(p) + 0.024,
      "#ebdfbc",
    );
  }
  // Modelled lamp and utility poles use representative spacings. Leave side street mouths free.
  let last: Point | undefined;
  for (let s = -67; s < ROUTE.fork - 7; s += 37) {
    const { p, yaw, half } = road(s);
    if (opening(s, 1) || access(s, 1) || (s > bridgeStart - 5 && s < bridgeEnd + 4)) continue;
    const post = offset(p, yaw, 0, half + 0.58),
      h = ground(post);
    base.rod(xyz(post, h), xyz(post, h + 9.9), 0.15, "#938878", 0.09);
    base.box(post, yaw, h + 9.3, 0.11, 0.1, 1.9, "#514941");
    if (last) {
      for (const d of [-0.74, 0.74, 0]) {
        const joint = (u: number) => {
          const q: Point = [last![0] * (1 - u) + u * post[0], last![1] * (1 - u) + u * post[1]];
          return xyz(
            offset(q, yaw, 0, d),
            ground(last!) * (1 - u) +
              h * u +
              (d ? 9.56 : 6.99) -
              4 * u * (1 - u) * (d ? 0.54 : 0.86),
          );
        };
        for (let j = 0; j < 7; j++)
          base.rod(
            joint(j / 7),
            joint((j + 1) / 7),
            d ? 0.017 : 0.028,
            "#3d3b38",
            d ? 0.017 : 0.028,
            4,
          );
      }
    }
    for (const d of [-0.74, 0.74])
      base.box(offset(post, yaw, 0, d), yaw, h + 9.4, 0.094, 0.18, 0.1, "#3c4141");
    last = post;
    // Meter cabinets, paired conduits and banding.
    if (s % 2) {
      base.box(offset(post, yaw, 0, 0.187), yaw, h + 1.83, 0.34, 0.58, 0.24, "#868986");
      base.rod(
        xyz(offset(post, yaw, 0, 0.164), h + 0.23),
        xyz(offset(post, yaw, 0, 0.164), h + 3.96),
        0.028,
        "#595c59",
      );
      for (const level of [1, 5.85, 6.49])
        base.rod(xyz(post, h + level), xyz(post, h + level + 0.078), 0.157, "#484748");
    }
    const tip = offset(post, yaw, 0, -2.15);
    base.rod(xyz(post, h + 7.2), xyz(tip, h + 8.14), 0.045, "#858789");
    base.box(tip, yaw, h + 8.04, 0.32, 0.115, 0.78, "#4c5053");
  }
  verge.emit(out, surfaceMaterial("turf"), "arrival-soil-verge");
  pavers.emit(out, surfaceMaterial("paving"), "arrival-soil-pavers");
  const material = (roughness: number) =>
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness });
  const aggregate = surfaceMaterial("asphalt");
  asphalt.emit(out, aggregate, "arrival-asphalt");
  base.emit(out, material(0.72), "arrival-verges");
  finish.emit(out, material(0.85), "arrival-paint");
  return (elapsed: number) =>
    lights.forEach((mat, i) =>
      mat.color.set(i === (elapsed < 2.6 ? 0 : 2) ? (i === 0 ? "#ff1709" : "#22ff69") : "#313432"),
    );
}
