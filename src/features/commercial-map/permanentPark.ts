import * as THREE from "three";
import { applyMasonryFinish } from "./masonryFinish";
import { buildMainGate, createGateFascia } from "./mainGateFacade";
import { buildParkSupport } from "./parkSupportArchitecture";
import {
  SURFACE_PALETTE,
  type SurfaceFamily,
  type SurfaceMaterials,
  type SurfaceQuality,
} from "./surfaceMaterials";
import {
  buildArenaHall,
  buildLivestockHall,
  createParkMember,
  registeredHallFrame,
} from "./parkHallArchitecture";
import {
  PARK_CONTEXT_BLOCKS,
  PARK_RENDER_ENTITIES,
  PARK_GATES,
  ARENA_APPROACH,
  ARENA_APPROACH_POLYGONS,
  PERMANENT_PARK_LANDMARKS,
  MAIN_GATE_PORTAL,
  type PermanentParkLandmark,
} from "./permanentParkLayout";
import { pavementUnionCells, derivePavement, type PavementTopology } from "./pavement";
import { subtractPolygons } from "./parkGeometry";
import { PARK_REFERENCE_REVISION, PARK_REFERENCE_BUILDINGS } from "./parkReference";
import { PARK_REGISTRATION, registerParkPoint } from "./parkRegistration";
import { registerA2Polygon } from "./parkRegistration";
import { PARK_A2_BUILDING_FOOTPRINTS } from "./parkA2Reference";
import { footprintClipper } from "./architectureClip";
import { EAST_WALK_BENCH, EAST_WALK_BENCHES, EAST_WALK_LAWN } from "./eastParkWalk";

type Vertex = [number, number, number];
type Bucket = { positions: number[]; colors: number[]; uvs: number[] };
const bucket = (): Bucket => ({ positions: [], colors: [], uvs: [] });

/** Lightweight, static presentation geometry; one batch per surface family. */
export function createPermanentPark(
  surfaces: SurfaceMaterials,
  preparedPavement?: PavementTopology,
  onTextureChange: (bytes: number) => void = () => {},
) {
  const buckets = new Map<SurfaceFamily, Bucket>();
  const owned: THREE.BufferGeometry[] = [];
  const group = new THREE.Group();
  group.name = "indumoveis-permanent-park-context";
  const fascia = createGateFascia(onTextureChange);
  // Thin lime paint leaves the staggered mortar visible without mineral-map streaks.
  const boothMasonry = new THREE.MeshStandardMaterial({
    color: SURFACE_PALETTE.paintedMasonry,
    vertexColors: true,
    roughness: 0.94,
  });
  applyMasonryFinish(boothMasonry, "whitewash");
  // One CPU-only copy for picking the physical gate within the shared material batches.
  const gateGeometry = new THREE.BufferGeometry();
  owned.push(gateGeometry);
  const gatePick = new THREE.Mesh(gateGeometry, surfaces.materials.paintedWall);
  gatePick.userData.entityId = MAIN_GATE_PORTAL.owner;
  let pickingGate: number[] | undefined;
  let disposed = false;
  let mirrorX: number | undefined;
  let modelTransform: ((p: Vertex) => Vertex) | undefined;
  let clip: ReturnType<typeof footprintClipper> | undefined;
  const setFootprintClip = (id: string) => {
    clip = footprintClipper(PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!.polygon);
  };
  const get = (family: SurfaceFamily) => {
    let b = buckets.get(family);
    if (!b) buckets.set(family, (b = bucket()));
    return b;
  };
  // Most legacy recipes author multipliers. The reconstructed halls specify
  // final sRGB albedos, which must be divided by the shared family base in
  // linear space, including values above one for light metals and pale glass.
  let authoredAlbedo = false;
  const colors = new Map<string, THREE.Color>();
  const emitTriangle = (family: SurfaceFamily, a: Vertex, b: Vertex, c: Vertex, color: string) => {
    const target = get(family);
    const key = authoredAlbedo ? family + color : color;
    let rgb = colors.get(key);
    if (!rgb) {
      rgb = new THREE.Color(color);
      if (authoredAlbedo) {
        const base = new THREE.Color(SURFACE_PALETTE[family]);
        rgb.setRGB(rgb.r / base.r, rgb.g / base.g, rgb.b / base.b);
      }
      colors.set(key, rgb);
    }
    const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const ac = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const normal = ab.cross(ac);
    if (normal.lengthSq() < 1e-16) return;
    pickingGate?.push(...a, ...b, ...c);
    const axis =
      Math.abs(normal.y) >= Math.max(Math.abs(normal.x), Math.abs(normal.z))
        ? 1
        : Math.abs(normal.x) > Math.abs(normal.z)
          ? 0
          : 2;
    for (const p of [a, b, c]) {
      target.positions.push(...p);
      target.colors.push(rgb.r, rgb.g, rgb.b);
      const tile = family === "paintedSheet" ? 1.4 : 2.8;
      target.uvs.push((axis === 0 ? p[2] : p[0]) / tile, (axis === 1 ? p[2] : p[1]) / tile);
    }
  };
  const tri = (family: SurfaceFamily, a: Vertex, b: Vertex, c: Vertex, color: string) => {
    if (modelTransform) [a, b, c] = [modelTransform(a), modelTransform(b), modelTransform(c)];
    if (mirrorX !== undefined) {
      const mirror = (p: Vertex): Vertex => [mirrorX! - p[0], p[1], p[2]];
      [a, b, c] = [mirror(a), mirror(c), mirror(b)];
    }
    if (clip) for (const [pa, pb, pc] of clip([a, b, c])) emitTriangle(family, pa, pb, pc, color);
    else emitTriangle(family, a, b, c, color);
  };
  const quad = (
    family: SurfaceFamily,
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    color: string,
  ) => {
    tri(family, a, b, c, color);
    tri(family, a, c, d, color);
  };
  const member = createParkMember(quad);
  const box = (
    family: SurfaceFamily,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color = "#ffffff",
  ) => {
    quad(family, [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], color);
    quad(family, [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1], color);
    quad(family, [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], color);
    quad(family, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color);
    quad(family, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], color);
  };
  const roof = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    rise: number,
    color = "#ffffff",
    closedEnds = true,
  ) => {
    const ridge = (z0 + z1) / 2;
    quad(
      "paintedSheet",
      [x0, y, z0],
      [x0, y + rise, ridge],
      [x1, y + rise, ridge],
      [x1, y, z0],
      color,
    );
    quad(
      "paintedSheet",
      [x0, y + rise, ridge],
      [x0, y, z1],
      [x1, y, z1],
      [x1, y + rise, ridge],
      color,
    );
    if (closedEnds) {
      tri("paintedWall", [x0, y, z1], [x0, y + rise, ridge], [x0, y, z0], "#f0eee8");
      tri("paintedWall", [x1, y, z0], [x1, y + rise, ridge], [x1, y, z1], "#f0eee8");
    }
  };
  const hipRoof = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    rise: number,
    color: string,
  ) => {
    const center = (x0 + x1) / 2,
      inset = Math.min((x1 - x0) / 2, (z1 - z0) * 0.42);
    const a: Vertex = [center, y + rise, z0 + inset],
      b: Vertex = [center, y + rise, z1 - inset];
    quad("paintedSheet", [x0, y, z0], [x0, y, z1], b, a, color);
    quad("paintedSheet", a, b, [x1, y, z1], [x1, y, z0], color);
    tri("paintedSheet", [x1, y, z0], [x0, y, z0], a, color);
    tri("paintedSheet", [x0, y, z1], [x1, y, z1], b, color);
  };
  const narrow = (x: number, z: number, y0: number, y1: number) =>
    box("exposedMetal", x - 0.08, y0, z - 0.08, x + 0.08, y1, z + 0.08, "#666f6c");
  const dimensions = (id: PermanentParkLandmark["id"]) =>
    PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!.bounds;
  const flat = (
    polygon: readonly [number, number][],
    y: number,
    family: SurfaceFamily,
    color: string,
  ) => {
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(
      polygon.map((p) => new THREE.Vector2(...p)),
      [],
    )) {
      const v = (i: number): Vertex => [polygon[i][0], y, polygon[i][1]];
      const pa = v(a),
        pb = v(b),
        pc = v(c);
      const crossY = (pb[2] - pa[2]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[2] - pa[2]);
      tri(family, pa, crossY >= 0 ? pb : pc, crossY >= 0 ? pc : pb, color);
    }
  };
  const perimeter = (
    id: string,
    bottom: number,
    top: number,
    family: SurfaceFamily,
    color: string,
    publicFront?: [number, number],
    entryOnly = false,
  ) => {
    const polygon = PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!.polygon;
    let publicEdge = -1,
      best = -Infinity;
    if (publicFront)
      polygon.forEach((a, i) => {
        const b = polygon[(i + 1) % polygon.length],
          length = Math.hypot(b[0] - a[0], b[1] - a[1]),
          alignment = ((b[1] - a[1]) * publicFront[0] - (b[0] - a[0]) * publicFront[1]) / length,
          score = alignment > 0.94 ? 1000 + length : alignment;
        if (score > best) {
          best = score;
          publicEdge = i;
        }
      });
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length];
      if (i === publicEdge) {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
          nx = (b[1] - a[1]) / length,
          nz = -(b[0] - a[0]) / length;
        const point = (t: number, recess = 0): [number, number] => [
          a[0] + (b[0] - a[0]) * t - nx * recess,
          a[1] + (b[1] - a[1]) * t - nz * recess,
        ];
        const wall = (from: number, to: number, low: number, high: number) => {
          const p = point(from),
            q = point(to);
          quad(
            family,
            [p[0], low, p[1]],
            [p[0], high, p[1]],
            [q[0], high, q[1]],
            [q[0], low, q[1]],
            color,
          );
        };
        const openings = entryOnly
          ? [[0.44, 0.57, bottom, top * 0.7]]
          : [
              [0.17, 0.31, bottom + (top - bottom) * 0.3, bottom + (top - bottom) * 0.75],
              [0.44, 0.58, bottom, top * 0.8],
              [0.71, 0.85, bottom + (top - bottom) * 0.3, bottom + (top - bottom) * 0.75],
            ];
        let cursor = 0;
        for (const [from, to, sill, head] of openings) {
          wall(cursor, from, bottom, top);
          wall(from, to, bottom, sill);
          wall(from, to, head, top);
          const p = point(from),
            q = point(to),
            ip = point(from, 0.075),
            iq = point(to, 0.075);
          quad(
            "glass",
            [ip[0], sill, ip[1]],
            [ip[0], head, ip[1]],
            [iq[0], head, iq[1]],
            [iq[0], sill, iq[1]],
            "#b3c7c0",
          );
          quad(
            "paintedWall",
            [p[0], sill, p[1]],
            [p[0], head, p[1]],
            [ip[0], head, ip[1]],
            [ip[0], sill, ip[1]],
            color,
          );
          quad(
            "paintedWall",
            [q[0], sill, q[1]],
            [iq[0], sill, iq[1]],
            [iq[0], head, iq[1]],
            [q[0], head, q[1]],
            color,
          );
          quad(
            "concrete",
            [p[0], sill, p[1]],
            [ip[0], sill, ip[1]],
            [iq[0], sill, iq[1]],
            [q[0], sill, q[1]],
            "#c3c6bc",
          );
          quad(
            "paintedWall",
            [p[0], head, p[1]],
            [q[0], head, q[1]],
            [iq[0], head, iq[1]],
            [ip[0], head, ip[1]],
            color,
          );
          const glazedMid = point((from + to) / 2, 0.047);
          member(
            [glazedMid[0], sill, glazedMid[1]],
            [glazedMid[0], head, glazedMid[1]],
            0.055,
            0.055,
            "#797f76",
          );
          for (const y of [sill + 0.04, head - 0.04]) {
            const s = point(from, 0.043),
              t = point(to, 0.043);
            member([s[0], y, s[1]], [t[0], y, t[1]], 0.06, 0.064, "#818678");
          }
          cursor = to;
        }
        wall(cursor, 1, bottom, top);
        continue;
      }
      quad(
        family,
        [a[0], bottom, a[1]],
        [a[0], top, a[1]],
        [b[0], top, b[1]],
        [b[0], bottom, b[1]],
        color,
      );
    }
  };
  /** End closures follow every source notch. Clipping an enclosing box alone
   * would remove the wall at re-entrant edges, leaving a floating roof. */
  const closeGables = (id: string, eave: number, rise: number, axis: 0 | 1, modules = 1) => {
    const item = PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!;
    const low = axis === 0 ? item.bounds[0] : item.bounds[1],
      high = axis === 0 ? item.bounds[2] : item.bounds[3],
      span = (high - low) / modules;
    const cuts = Array.from({ length: modules * 2 + 1 }, (_, i) => low + (span * i) / 2);
    const height = (p: readonly [number, number]) => {
      const t = (p[axis] - low) / span,
        phase = t - Math.floor(t);
      return eave + rise * (1 - Math.abs(phase * 2 - 1));
    };
    for (let i = 0; i < item.polygon.length; i++) {
      const a = item.polygon[i],
        b = item.polygon[(i + 1) % item.polygon.length],
        delta = b[axis] - a[axis];
      const ts = [
        0,
        1,
        ...cuts.flatMap((c) => (Math.abs(delta) > 1e-8 ? [(c - a[axis]) / delta] : [])),
      ]
        .filter((t) => t >= 0 && t <= 1)
        .sort((a, b) => a - b);
      for (let j = 1; j < ts.length; j++) {
        const p: [number, number] = [
            a[0] + (b[0] - a[0]) * ts[j - 1],
            a[1] + (b[1] - a[1]) * ts[j - 1],
          ],
          q: [number, number] = [a[0] + (b[0] - a[0]) * ts[j], a[1] + (b[1] - a[1]) * ts[j]];
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-7) continue;
        quad(
          "paintedWall",
          [p[0], eave, p[1]],
          [p[0], height(p), p[1]],
          [q[0], height(q), q[1]],
          [q[0], eave, q[1]],
          "#eceee7",
        );
      }
    }
  };
  const closeHipCuts = (id: string, eave: number, rise: number) => {
    const item = PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!,
      [x0, z0, x1, z1] = item.bounds;
    const half = (x1 - x0) / 2,
      inset = Math.min(half, (z1 - z0) * 0.42);
    const planes = ([x, z]: readonly [number, number]) => [
      (x - x0) / half,
      (x1 - x) / half,
      (z - z0) / inset,
      (z1 - z) / inset,
      1,
    ];
    for (let i = 0; i < item.polygon.length; i++) {
      const a = item.polygon[i],
        b = item.polygon[(i + 1) % item.polygon.length],
        pa = planes(a),
        pb = planes(b),
        ts = [0, 1];
      for (let j = 0; j < pa.length; j++)
        for (let k = j + 1; k < pa.length; k++) {
          const start = pa[j] - pa[k],
            end = pb[j] - pb[k];
          if (Math.abs(end - start) > 1e-8) {
            const t = -start / (end - start);
            if (t > 0 && t < 1) ts.push(t);
          }
        }
      ts.sort((a, b) => a - b);
      for (let j = 1; j < ts.length; j++) {
        const p: [number, number] = [
            a[0] + (b[0] - a[0]) * ts[j - 1],
            a[1] + (b[1] - a[1]) * ts[j - 1],
          ],
          q: [number, number] = [a[0] + (b[0] - a[0]) * ts[j], a[1] + (b[1] - a[1]) * ts[j]];
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-7) continue;
        const hp = eave + rise * Math.max(0, Math.min(...planes(p))),
          hq = eave + rise * Math.max(0, Math.min(...planes(q)));
        quad(
          "paintedWall",
          [p[0], eave, p[1]],
          [p[0], hp, p[1]],
          [q[0], hq, q[1]],
          [q[0], eave, q[1]],
          "#e8e6db",
        );
      }
    }
  };
  try {
    // The Exporural sector is a single landscaped ground with the source's
    // physical circulation, without its commercial parcels or status lines.
    const boundsOf = (polygon: readonly [number, number][]) => ({
      x0: Math.min(...polygon.map((p) => p[0])),
      z0: Math.min(...polygon.map((p) => p[1])),
      x1: Math.max(...polygon.map((p) => p[0])),
      z1: Math.max(...polygon.map((p) => p[1])),
    });
    // Keep the shared textured terrain continuous. Small trees sit only on
    // the rural perimeter; no rectangular lawn is layered over the terrain.
    // Roads have ONE owner: createPavement(PARK_RENDER_ENTITIES). Context
    // islands are clipped by actual road/lot/building polygons, never bounds.
    const pavement = preparedPavement ?? derivePavement(PARK_RENDER_ENTITIES);
    const roadCells = [...pavement.asphaltCells, ...pavement.walkCells];
    const obstacleTriangles = [
      ...PARK_RENDER_ENTITIES.filter(
        (e) => e.kind === "lot" || e.kind === "pavilion" || e.kind === "support",
      ).map((e) => e.polygon),
      ...PERMANENT_PARK_LANDMARKS.map((e) => e.polygon),
    ].flatMap((p) =>
      THREE.ShapeUtils.triangulateShape(
        p.map((q) => new THREE.Vector2(...q)),
        [],
      ).map((t) => t.map((i) => p[i])),
    );
    for (const block of PARK_CONTEXT_BLOCKS) {
      const triangles = block.referencePieces.flatMap((piece) =>
        THREE.ShapeUtils.triangulateShape(
          piece.map((p) => new THREE.Vector2(...p)),
          [],
        ).map((t) => t.map((i) => piece[i])),
      );
      for (const fragment of subtractPolygons(triangles, [...roadCells, ...obstacleTriangles]))
        flat(fragment, -0.07, "grass", "#ffffff");
    }
    if (pavement.gravelCells.length) {
      const { ground, width, length } = EAST_WALK_BENCH;
      flat(EAST_WALK_LAWN, ground, "grass", "#eeeea8");
      for (const {
        center: [x, z],
        facing,
      } of EAST_WALK_BENCHES) {
        const from = z - length / 2;
        const to = z + length / 2;
        const back = x - (width / 2 - 0.025) * facing;
        for (const leg of [z - length * 0.32, z + length * 0.32]) {
          box(
            "concrete",
            x - 0.13,
            ground,
            leg - 0.045,
            x + 0.13,
            ground + 0.19,
            leg + 0.045,
            "#aca69a",
          );
          box(
            "exposedMetal",
            back - 0.02,
            ground + 0.16,
            leg - 0.019,
            back + 0.02,
            ground + 0.4,
            leg + 0.019,
            "#554a41",
          );
        }
        for (const offset of [-0.107, 0, 0.107])
          box(
            "warmAccent",
            x + offset - 0.049,
            ground + 0.19,
            from,
            x + offset + 0.049,
            ground + 0.225,
            to,
            "#a37855",
          );
        for (const height of [0.28, 0.36])
          box(
            "warmAccent",
            back - 0.031,
            ground + height,
            from,
            back + 0.031,
            ground + height + 0.069,
            to,
            "#a37855",
          );
      }
    }
    // Source B9 groups P6/P10/P11. Their three clear volumes are treated as
    // a single context group rather than new separately selectable spaces.
    for (const id of ["pavilhao-9", "pavilhao-7", "pavilhoes-6-10-11", "pavilhao-5"] as const) {
      setFootprintClip(id);
      const [x0, z0, x1, z1] = dimensions(id);
      const footprint = PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!.polygon;
      flat(footprint, 0.03, "concrete", "#e4e3dc");
      perimeter(id, -0.15, 0.03, "concrete", "#cdd2c8");
      if (id === "pavilhoes-6-10-11") {
        const frame = registeredHallFrame(footprint);
        modelTransform = frame.world;
        authoredAlbedo = true;
        buildLivestockHall(frame.width, frame.depth, box, quad, member);
        authoredAlbedo = false;
        modelTransform = undefined;
        clip = undefined;
        continue;
      }
      const wall = id === "pavilhao-9" ? 2.85 : id === "pavilhao-5" ? 2.65 : 2.4;
      perimeter(id, 0.03, wall, "paintedWall", "#e9e9e1");
      {
        const a = x0,
          b = x1;
        if (id === "pavilhao-9") {
          // Low-pitch gable with ridge along the long axis, following P9.
          const middle = (a + b) / 2;
          quad(
            "paintedSheet",
            [a, wall, z0],
            [a, wall, z1],
            [middle, wall + 0.8, z1],
            [middle, wall + 0.8, z0],
            "#e0e4e1",
          );
          quad(
            "paintedSheet",
            [middle, wall + 0.8, z0],
            [middle, wall + 0.8, z1],
            [b, wall, z1],
            [b, wall, z0],
            "#e0e4e1",
          );
          for (let bay = 0; bay < 9; bay++)
            for (const x of [a, b]) narrow(x, z0 + 0.7 + (bay * (z1 - z0 - 1.4)) / 8, 0.03, wall);
        } else {
          roof(
            a,
            z0,
            b,
            z1,
            wall,
            id === "pavilhao-5" ? 0.9 : 0.65,
            id === "pavilhao-5" ? "#e1e2d7" : "#cad2d0",
            false,
          );
          for (let bay = 0; bay < 4; bay++)
            narrow(a + 0.5 + (bay * (b - a - 1)) / 3, z1 - 0.3, 0.03, wall);
        }
      }
      closeGables(
        id,
        wall,
        id === "pavilhao-9" ? 0.8 : id === "pavilhao-5" ? 0.9 : 0.65,
        id === "pavilhao-9" ? 0 : 1,
      );
      clip = undefined;
    }
    // D1: a long open dining pavilion, with a legible column rhythm. Its
    // footprint is interpretive and does not replace any protected source item.
    {
      setFootprintClip("alameda");
      const [x0, z0, x1, z1] = dimensions("alameda");
      flat(
        PERMANENT_PARK_LANDMARKS.find((item) => item.id === "alameda")!.polygon,
        0.03,
        "concrete",
        "#e4e3dc",
      );
      perimeter("alameda", -0.15, 0.03, "concrete", "#cbd0c6");
      box("paintedWall", x0 + 0.25, 0.03, z1 - 0.8, x1 - 0.25, 2.4, z1 - 0.25, "#e9e4d8");
      for (let i = 0; i < 5; i++)
        for (const x of [x0 + 0.4, x1 - 0.4])
          narrow(x, z0 + 0.5 + (i * (z1 - z0 - 1)) / 4, 0.03, 2.5);
      const middle = (x0 + x1) / 2;
      quad(
        "paintedSheet",
        [x0 + 0.12, 2.45, z0 + 0.15],
        [x0 + 0.12, 2.45, z1 - 0.15],
        [middle, 2.9, z1 - 0.15],
        [middle, 2.9, z0 + 0.15],
        "#eff1ed",
      );
      quad(
        "paintedSheet",
        [middle, 2.9, z0 + 0.15],
        [middle, 2.9, z1 - 0.15],
        [x1 - 0.12, 2.45, z1 - 0.15],
        [x1 - 0.12, 2.45, z0 + 0.15],
        "#eff1ed",
      );
      clip = undefined;
    }
    // D3: elevated terrace, canopy and rails, kept separate from the Arena.
    {
      setFootprintClip("mirante");
      const [x0, z0, x1, z1] = dimensions("mirante");
      flat(
        PERMANENT_PARK_LANDMARKS.find((item) => item.id === "mirante")!.polygon,
        0.03,
        "concrete",
        "#e4e3dc",
      );
      perimeter("mirante", -0.15, 0.03, "concrete", "#cbd0c6");
      box("concrete", x0 + 0.2, 0.03, z0 + 0.25, x1 - 0.2, 0.32, z1 - 0.25, "#e1e1db");
      for (const x of [x0 + 0.55, x1 - 0.55])
        for (const z of [z0 + 0.7, (z0 + z1) / 2, z1 - 0.7]) narrow(x, z, 0.32, 3.15);
      roof(x0 + 0.25, z0 + 0.35, x1 - 0.25, z1 - 0.35, 3.15, 0.72, "#e4e8e8");
      for (const x of [x0 + 0.32, x1 - 0.32])
        box("exposedMetal", x - 0.035, 1.05, z0 + 0.4, x + 0.035, 1.12, z1 - 0.4, "#929b99");
      clip = undefined;
    }
    // The source's terrace-to-plaza approach joins the two existing context
    // volumes; the 18 risers are a schematic presentation, not surveyed levels.
    {
      const [x0, z0, x1, z1] = ARENA_APPROACH.stairs;
      const [lx0, lz0, lx1, lz1] = ARENA_APPROACH.landing;
      const [cx0, cz0, cx1, cz1] = ARENA_APPROACH.canopy;
      const landingLevel = (x: number) =>
        0.03 + 0.29 * THREE.MathUtils.clamp((x - lx0) / Math.max(cx0 - lx0, 1e-8), 0, 1);
      flat(ARENA_APPROACH_POLYGONS.plaza, 0.03, "concrete", "#e4e3dc");
      // Join overlapping landing/canopy polygons before drawing one surface.
      for (const cell of pavementUnionCells([
        [
          [lx0, lz0],
          [lx1, lz0],
          [lx1, lz1],
          [lx0, lz1],
        ],
        [
          [cx0, cz0],
          [cx1, cz0],
          [cx1, cz1],
          [cx0, cz1],
        ],
      ])) {
        const [a, b, c, d] = cell;
        quad(
          "concrete",
          [a[0], landingLevel(a[0]), a[1]],
          [d[0], landingLevel(d[0]), d[1]],
          [c[0], landingLevel(c[0]), c[1]],
          [b[0], landingLevel(b[0]), b[1]],
          "#e4e3dc",
        );
      }
      // Exposed apron edges meet the terrain; shared boundaries at D1,
      // Mirante and the staircase deliberately have no duplicate faces.
      for (const [a, b] of [
        [
          [lx0, lz0],
          [cx0, lz0],
        ],
        [
          [lx0, lz1],
          [cx0, lz1],
        ],
        [
          [cx0, cz0],
          [cx0, lz0],
        ],
        [
          [cx0, lz1],
          [cx0, cz1],
        ],
        [
          [cx0, cz1],
          [cx1, cz1],
        ],
        [
          [cx1, lz1],
          [cx1, cz1],
        ],
      ] as [[number, number], [number, number]][]) {
        quad(
          "concrete",
          [a[0], -0.15, a[1]],
          [a[0], landingLevel(a[0]), a[1]],
          [b[0], landingLevel(b[0]), b[1]],
          [b[0], -0.15, b[1]],
          "#cbd0ca",
        );
      }
      // Five bays of V supports, referencing the independent covered access.
      const roofHeight = 2.45;
      box(
        "paintedSheet",
        cx0 + 0.03,
        roofHeight,
        cz0 + 0.03,
        cx1 - 0.03,
        roofHeight + 0.12,
        cz1 - 0.03,
        "#e5e8e3",
      );
      for (let i = 0; i <= 5; i++) {
        const z = cz0 + 0.32 + (i * (cz1 - cz0 - 0.64)) / 5;
        for (const x of [cx0 + 0.22, cx1 - 0.22])
          for (const direction of [-1, 1]) {
            const tip = z + direction * 0.27;
            quad(
              "exposedMetal",
              [x - 0.05, 0.32, z],
              [x - 0.05, roofHeight, tip],
              [x + 0.05, roofHeight, tip],
              [x + 0.05, 0.32, z],
              "#6f7875",
            );
            quad(
              "exposedMetal",
              [x + 0.05, 0.32, z],
              [x + 0.05, roofHeight, tip],
              [x - 0.05, roofHeight, tip],
              [x - 0.05, 0.32, z],
              "#6f7875",
            );
          }
      }
      const steps = 18;
      for (let i = 0; i < steps; i++) {
        const a = x0 + ((x1 - x0) * i) / steps,
          b = x0 + ((x1 - x0) * (i + 1)) / steps;
        const y = 0.32 - (0.29 * i) / steps,
          next = 0.32 - (0.29 * (i + 1)) / steps;
        quad("concrete", [a, y, z0], [a, y, z1], [b, y, z1], [b, y, z0], "#deded7");
        quad("concrete", [b, next, z0], [b, y, z0], [b, y, z1], [b, next, z1], "#c8cec7");
      }
      // Two guardrails make the three-bank staircase legible without a new floor.
      for (const z of [z0 + (z1 - z0) / 3, z0 + (2 * (z1 - z0)) / 3]) {
        quad(
          "exposedMetal",
          [x0, 1.12, z - 0.035],
          [x0, 1.12, z + 0.035],
          [x1, 0.83, z + 0.035],
          [x1, 0.83, z - 0.035],
          "#8b9691",
        );
        for (let i = 0; i <= 6; i++) {
          const x = x0 + ((x1 - x0) * i) / 6,
            y = 0.32 - (0.29 * i) / 6;
          narrow(x, z, y, y + 0.8);
        }
      }
    }
    // F: neutral barrel roof and a visibly open stage; no sponsor text, mesh,
    // texture, or branded colours are brought from the source project.
    {
      setFootprintClip("arena");

      flat(
        PERMANENT_PARK_LANDMARKS.find((item) => item.id === "arena")!.polygon,
        0.03,
        "concrete",
        "#e4e3dc",
      );
      perimeter("arena", -0.15, 0.03, "concrete", "#cbd0c6");
      const frame = registeredHallFrame(
        PERMANENT_PARK_LANDMARKS.find((item) => item.id === "arena")!.polygon,
      );
      modelTransform = frame.world;
      authoredAlbedo = true;
      buildArenaHall(frame.width, frame.depth, box, quad);
      authoredAlbedo = false;
      modelTransform = undefined;
      clip = undefined;
    }
    // B12/B13 use the five-volume headquarters and independent stage recipe
    // from fenasojaComplexReconstruction. The common registration also maps
    // their local source-metre frame; no independent sector offset is applied.
    {
      const k = (20.2 * 222) / 658;
      const localModel = (sourceId: string, firstLocal: [number, number]) => {
        const source = PARK_REFERENCE_BUILDINGS.find((e) => e.id === sourceId)!;
        const first = source.sourcePolygon[0];
        const origin: [number, number] = [
          first[0] + firstLocal[1] * k,
          first[1] - firstLocal[0] * k,
        ];
        const original = boundsOf(source.sourcePolygon.map(registerParkPoint));
        const target = PERMANENT_PARK_LANDMARKS.find((item) => item.sourceId === sourceId)!;
        const [x0, z0, x1, z1] = target.bounds;
        // Recipe adaptation within the verified building outline only. This
        // never moves its footprint, a sector, or any commercial entity.
        modelTransform = ([x, y, z]) => {
          const p = registerParkPoint([origin[0] - z * k, origin[1] + x * k]);
          return [
            x0 + ((p[0] - original.x0) / (original.x1 - original.x0)) * (x1 - x0),
            0.03 + y * k * PARK_REGISTRATION.scale,
            z0 + ((p[1] - original.z0) / (original.z1 - original.z0)) * (z1 - z0),
          ];
        };
        setFootprintClip(target.id);
      };
      localModel("B12", [-4.5, -4.85]);
      const volumes = [
        [-3.25, -2.35, 3.25, 4.55, 4.6, 8.2],
        [-4.5, -4.85, 0.7, -1.55, 2.85, 4.05],
        [1.025, -6.525, 4.475, -1.875, 2.85, 4.4],
        [3.225, -3.2, 6.275, -0.3, 2.7, 3.3],
        [-4.5, 4.325, -2.46, 7.575, 2.5, 3.15],
      ];
      for (const [a, c, b, d, eave, ridge] of volumes) {
        if (eave === 4.6) {
          // Recess the entrance into the front, inside the A2 outline. The
          // two side returns and head carry the front instead of a solid box
          // underneath the windows.
          box("paintedWall", a, 0, c, b, eave, d - 0.42, "#efece2");
          for (const [x0, x1] of [
            [a, a + 0.25],
            [b - 0.25, b],
          ])
            box("paintedWall", x0, 0, d - 0.42, x1, eave, d, "#e9e5d9");
          box("paintedWall", a + 0.25, 2.6, d - 0.42, b - 0.25, 4.12, d, "#e9e5d9");
          const middle = (a + b) / 2;
          quad(
            "paintedSheet",
            [a - 0.36, eave, c - 0.36],
            [a - 0.36, eave, d + 0.36],
            [middle, ridge, d + 0.36],
            [middle, ridge, c - 0.36],
            "#b4bab3",
          );
          quad(
            "paintedSheet",
            [middle, ridge, c - 0.36],
            [middle, ridge, d + 0.36],
            [b + 0.36, eave, d + 0.36],
            [b + 0.36, eave, c - 0.36],
            "#c1c5bd",
          );
          // The entrance gable retains the photographed triangular glazing
          // and its horizontal lower strip. All panes face the public side.
          const facade = d - 0.16;
          tri(
            "paintedWall",
            [a, eave, facade - 0.12],
            [b, eave, facade - 0.12],
            [middle, ridge, facade - 0.12],
            "#ece8df",
          );
          tri("glass", [-2.025, 5.38, facade], [2.025, 5.38, facade], [0, 7.73, facade], "#c1dcdd");
          box("glass", -2.025, 4.12, facade - 0.02, 2.025, 5.0, facade, "#c8dedb");
          const trim = "#858e89";
          member([-2.025, 5.38, facade + 0.015], [0, 7.73, facade + 0.015], 0.11, 0.1, trim);
          member([0, 7.73, facade + 0.015], [2.025, 5.38, facade + 0.015], 0.11, 0.1, trim);
          for (const x of [-1, 0, 1]) {
            box(
              "exposedMetal",
              x - 0.042,
              5.38,
              facade + 0.005,
              x + 0.042,
              7.68 - Math.abs(x) * 1.15,
              facade + 0.05,
              trim,
            );
            box("exposedMetal", x - 0.042, 4.12, facade + 0.005, x + 0.042, 5, facade + 0.05, trim);
          }
          for (const y of [4.12, 5.0, 5.38])
            box("exposedMetal", -2.05, y - 0.045, facade, 2.05, y + 0.045, facade + 0.07, trim);
          for (const [l, r] of [
            [a + 0.25, -0.84],
            [-0.84, 0.84],
            [0.84, b - 0.25],
          ]) {
            const sunk = d - 0.3;
            box("glass", l, 0.12, sunk - 0.03, r, 2.56, sunk, "#b7cccc");
            for (const x of [l, r])
              box("exposedMetal", x - 0.045, 0.1, sunk, x + 0.045, 2.6, sunk + 0.075, trim);
            box("exposedMetal", l, 2.16, sunk, r, 2.23, sunk + 0.075, trim);
          }
          box("concrete", a + 0.19, 0, d - 0.4, b - 0.19, 0.09, d, "#ccc9bc");
          box("exposedMetal", -3.15, 3.16, d - 0.28, 3.15, 3.43, d - 0.025, "#69756d");
          for (const x of [a + 0.1, b - 0.1])
            box("paintedSheet", x - 0.08, eave - 0.13, c, x + 0.08, eave, d, "#d1cbc1");
        } else {
          box("concrete", a, 0, c, b, 0.17, d, "#c6bcb0");
          box("paintedWall", a, 0.17, c, b, eave, d, "#e9e5da");
          hipRoof(a - 0.12, c - 0.12, b + 0.12, d + 0.12, eave, ridge - eave, "#b9b7aa");
        }
      }
      modelTransform = undefined;
      clip = undefined;
      localModel("B13", [-8.55, -9.2]);
      box("concrete", -8.55, -0.12, -9.2, 8.55, 0.055, 9.2, "#d5d1c5");
      box("concrete", -8.4, 0.055, -9.0, 8.4, 0.45, -2.9, "#b2ab9d");
      box("paintedWall", -8.36, 0.12, -2.9, 8.36, 0.44, -2.87, "#777b76");
      box("paintedWall", -8.3, 0.45, -9, 8.3, 4.8, -8.6, "#e3dfd4");
      for (const x of [-8.25, 8.25])
        for (const z of [-8.8, -2.5, 4, 8.8]) narrow(x, z, z < -2.9 ? 0.45 : 0.055, 4.8);
      // Symmetric pitched canopy, open to the audience at local +Z / world -X.
      for (const sign of [-1, 1]) {
        const a: Vertex = [sign * 8.91, 4.8, -9.55],
          b: Vertex = [sign * 8.91, 4.8, 9.55],
          c: Vertex = [0, 6.65, 9.55],
          d: Vertex = [0, 6.65, -9.55];
        // Mirroring the eave changes winding. Both water planes face the sky
        // so the positive-X half is not culled from the overhead/reverse view.
        if (sign < 0) quad("paintedSheet", a, b, c, d, "#d7dcd5");
        else quad("paintedSheet", d, c, b, a, "#d7dcd5");
      }
      for (const z of [-8.8, -2.5, 4, 8.8]) {
        box("exposedMetal", -8.4, 4.56, z - 0.09, 8.4, 4.72, z + 0.09, "#7e8984");
        for (const sign of [-1, 1]) {
          member([sign * 8.25, 4.68, z], [0, 6.51, z], 0.17, 0.2, "#8c9890");
          member([sign * 4.12, 4.68, z], [sign * 2.2, 6.02, z], 0.11, 0.11, "#9ca59d");
        }
      }
      for (const x of [-8.25, 8.25])
        box("paintedSheet", x - 0.105, 4.64, -9, x + 0.105, 4.81, 9, "#b9c0b8");
      modelTransform = undefined;
      clip = undefined;
    }
    // C5-C8: four recognisably different cultural houses. These are context
    // structures only; no signage, flags, tenants or source commercial data.
    const cultural = ["etnia-polonesa", "etnia-italiana", "etnia-alema", "etnia-afro"] as const;
    cultural.forEach((id, index) => {
      setFootprintClip(id);
      const [x0, z0, x1, z1] = dimensions(id);
      const y = index === 1 ? 2.8 : 2.25;
      const footprint = PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!.polygon;
      flat(footprint, index === 1 ? 0.55 : 0.03, "concrete", "#d9d8cd");
      perimeter(id, -0.15, index === 1 ? 0.55 : 0.03, "concrete", "#d0c7b7");
      perimeter(
        id,
        index === 1 ? 0.55 : 0.03,
        y,
        "paintedWall",
        index === 0 ? "#bca98d" : index === 3 ? "#e7d9c2" : "#efede4",
        PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!.front,
      );
      if (index === 1 || index === 3) {
        hipRoof(x0, z0, x1, z1, y, 0.85, index === 1 ? "#b9907e" : "#a99d91");
        closeHipCuts(id, y, 0.85);
      } else {
        roof(
          x0,
          z0,
          x1,
          z1,
          y,
          index === 0 ? 1.65 : 1.35,
          index === 0 ? "#8b8176" : "#a99d91",
          false,
        );
        closeGables(id, y, index === 0 ? 1.65 : 1.35, 1);
      }
      mirrorX =
        PERMANENT_PARK_LANDMARKS.find((l) => l.id === id)!.front[0] > 0 ? x0 + x1 : undefined;
      if (index === 3) {
        box("paintedWall", x1 - 1.5, 0.03, z1 - 2.6, x1 - 0.25, 1.4, z1 - 0.25, "#ded2be");
        hipRoof(x1 - 1.55, z1 - 2.65, x1 - 0.2, z1 - 0.2, 1.4, 0.35, "#a99d91");
      }
      for (const z of [z0 + 1.1, z1 - 1.1]) narrow(x0 + 0.22, z, 0.03, 1.9);
      box("paintedSheet", x0 + 0.1, 1.85, z0 + 0.8, x0 + 0.9, 1.96, z1 - 0.8, "#b5b8af");

      if (index === 2) {
        // Timber rhythm suggests the German house without reproducing marks.
        for (const z of [z0 + 1.4, (z0 + z1) / 2, z1 - 1.4])
          box("warmAccent", x0 + 0.36, 0.3, z - 0.045, x0 + 0.43, 2.1, z + 0.045, "#c3a68c");
        for (const [za, zb] of [
          [z0 + 1.4, (z0 + z1) / 2],
          [(z0 + z1) / 2, z1 - 1.4],
        ])
          quad(
            "warmAccent",
            [x0 + 0.35, 0.4, za],
            [x0 + 0.35, 0.5, za],
            [x0 + 0.35, 2.0, zb],
            [x0 + 0.35, 1.9, zb],
            "#c3a68c",
          );
      }
      mirrorX = undefined;
      clip = undefined;
    });
    // Additional permanent equipment retains its own outline/function. Open
    // areas and sporting grounds are never turned into commercial parcels.
    for (const id of [
      "cozinha-soja",
      "churrascaria-rural",
      "cooperativismo",
      "terceira-idade",
      "casa-rotaria",
      "via-expressa",
    ]) {
      const item = PERMANENT_PARK_LANDMARKS.find((l) => l.id === id);
      if (!item) continue;
      setFootprintClip(id);
      const [x0, z0, x1, z1] = item.bounds;
      flat(item.polygon, 0.03, "concrete", "#e4e3dc");
      perimeter(id, -0.15, 0.03, "concrete", "#cbd0c6");
      if (id === "terceira-idade") {
        // B22's low sheet roof and existing registered front. Secondary
        // facade openings are unverified, so give only its entrance a recess.
        perimeter(id, 0.03, 2.55, "paintedWall", "#d2d0c9", item.front, true);
        roof(x0, z0, x1, z1, 2.55, 0.53, "#c4c9c5", false);
        closeGables(id, 2.55, 0.53, 1);
      } else {
        const frame = registeredHallFrame(item.polygon);
        authoredAlbedo = true;
        modelTransform = frame.world;
        buildParkSupport(id, frame.width, frame.depth, { box, quad, tri, member });
        modelTransform = undefined;
        authoredAlbedo = false;
      }
      clip = undefined;
    }
    // Secondary openings keep low flank posts: there is no evidence for a
    // portal, canopy or gatehouse at them.
    for (const gate of PARK_GATES) {
      if (gate.id === "A3") continue;
      const [x, z] = gate.point,
        [dx, dz] = gate.axis;
      for (const sign of [-1, 1]) {
        const px = x - dz * gate.width * 0.65 * sign,
          pz = z + dx * gate.width * 0.65 * sign;
        box("concrete", px - 0.12, -0.15, pz - 0.12, px + 0.12, 1.1, pz + 0.12, "#dadbd0");
      }
    }
    authoredAlbedo = true;
    pickingGate = [];
    buildMainGate({ box, quad, member, tri });
    const fasciaPositions = fascia.mesh.geometry.getAttribute("position");
    for (const i of fascia.mesh.geometry.index!.array)
      pickingGate.push(fasciaPositions.getX(i), fasciaPositions.getY(i), fasciaPositions.getZ(i));
    gateGeometry.setAttribute("position", new THREE.Float32BufferAttribute(pickingGate, 3));
    gateGeometry.computeBoundingSphere();
    pickingGate = undefined;
    authoredAlbedo = false;
    group.add(fascia.mesh);
    const pista = PARK_REFERENCE_BUILDINGS.find((e) => e.id === "PISTA-CAMPEIRA")!;
    const pistaPolygon = PARK_A2_BUILDING_FOOTPRINTS[pista.id]
      ? registerA2Polygon(PARK_A2_BUILDING_FOOTPRINTS[pista.id])
      : pista.sourcePolygon.map(registerParkPoint);
    flat(pistaPolygon, -0.06, "warmAccent", "#b19477");
    const pb = boundsOf(pistaPolygon);
    for (const z of [pb.z0, pb.z1]) {
      box("exposedMetal", pb.x0, 0.42, z - 0.025, pb.x1, 0.47, z + 0.025, "#7c7968");
      for (let x = pb.x0; x < pb.x1; x += 2.6) narrow(x, z, -0.1, 0.8);
    }
    for (const [family, data] of buckets) {
      const geometry = new THREE.BufferGeometry();
      owned.push(geometry);
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(data.positions, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(data.colors, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(data.uvs, 2));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(
        geometry,
        family === "paintedMasonry" ? boothMasonry : surfaces.materials[family],
      );
      mesh.name = `permanent-park-${family}`;
      mesh.userData.commercialPickable = false;
      mesh.raycast = () => {};
      mesh.receiveShadow = true;
      mesh.castShadow =
        family === "paintedWall" ||
        family === "paintedMasonry" ||
        family === "paintedSheet" ||
        family === "exposedMetal" ||
        family === "masonryBrick";
      mesh.frustumCulled = true;
      group.add(mesh);
    }
  } catch (error) {
    fascia.dispose();
    boothMasonry.dispose();
    for (const geometry of owned) geometry.dispose();
    throw error;
  }
  return {
    group,
    gatePick,
    setEdition: fascia.setEdition,
    metadata: {
      sourceRevision: PARK_REFERENCE_REVISION,
      schematic: true,
      landmarks: PERMANENT_PARK_LANDMARKS.map(({ id }) => id),
      drawBatches: group.children.length,
      // Context names stay in search and the selected destination notice.
      // No above-building plates, atlas texture or label draw is allocated.
      labelCount: 0,
      get textureBytes() {
        return fascia.textureBytes;
      },
    },
    // All landmarks and architectural silhouettes are essential at every tier.
    setQuality(_quality: SurfaceQuality) {},
    dispose() {
      if (disposed) return;
      disposed = true;
      fascia.dispose();
      boothMasonry.dispose();
      for (const geometry of owned) geometry.dispose();
      group.clear();
    },
  };
}
