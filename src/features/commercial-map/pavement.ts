import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { MapEntity, Point } from "./data/territory";
import { pointInPolygon, polygonBounds, signedPolygonArea } from "./geometry";
import { createSurfaceMaterials, type SurfaceMaterials } from "./surfaceMaterials";
import type { RoadPhysicalClass } from "./roadGeometry";
import { subtractConvexPolygon } from "./parkGeometry";
import { ARVOREDO, ARVOREDO_ID } from "./arvoredoLayout";
import { arvoredoFloor, arvoredoTileMaterial, floorTransitions } from "./arvoredoPaving";
import {
  EAST_AVENUE_PARKING_APRONS,
  EAST_AVENUE_PARKING_PAINT,
  EAST_WALK_FORMER_ASPHALT,
  EAST_WALK_ID,
} from "./eastParkWalk";
import gravelUrl from "./assets/east-walk-gravel.webp";

/** Drawing proportions only. The source coordinate system is not measured in metres. */
export const PAVEMENT = {
  asphaltElevation: -0.025,
  walkElevation: -0.018,
  paintElevation: -0.012,
  junctionTolerance: 0.025,
  grainTile: 1.5,
  textureSize: 128,
} as const;

const EPSILON = 1e-7;
type Edge = { a: Point; b: Point };
export type PavementSurface = { polygon: Point[]; holes?: Point[][] };
const surfaceRings = (surface: PavementSurface) => [surface.polygon, ...(surface.holes ?? [])];
const pointInSurface = (point: Point, surface: PavementSurface) =>
  surfaceRings(surface).filter((ring) => pointInPolygon(point, ring)).length % 2 === 1;

function triangulateSurface(surface: PavementSurface): Point[][] {
  const rings = surfaceRings(surface).map((ring) =>
    ring.filter(
      (p, i) => i !== ring.length - 1 || Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]) > EPSILON,
    ),
  );
  const points = rings.flat();
  return THREE.ShapeUtils.triangulateShape(
    rings[0].map((p) => new THREE.Vector2(...p)),
    rings.slice(1).map((ring) => ring.map((p) => new THREE.Vector2(...p))),
  ).map((indices) => indices.map((i) => points[i]));
}

/** Static broad phase only. Every candidate still undergoes polygon clipping;
 * a shared grid bucket never establishes occupancy or physical connection. */
export function pavementClipper(blockers: readonly Point[][]) {
  if (!blockers.length) return (input: Point[][]) => input;
  const bounds = blockers.map(polygonBounds);
  const envelope = bounds.reduce((a, b) => ({
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }));
  const grid = new Map<string, number[]>();
  bounds.forEach((b, index) => {
    for (let x = Math.floor(b.minX / 8); x <= Math.floor(b.maxX / 8); x++)
      for (let z = Math.floor(b.minY / 8); z <= Math.floor(b.maxY / 8); z++) {
        const key = `${x}:${z}`,
          bucket = grid.get(key) ?? [];
        bucket.push(index);
        grid.set(key, bucket);
      }
  });
  return (input: Point[][]) =>
    input.flatMap((cell) => {
      const b = polygonBounds(cell),
        candidates = new Set<number>();
      if (
        b.maxX <= envelope.minX ||
        b.minX >= envelope.maxX ||
        b.maxY <= envelope.minY ||
        b.minY >= envelope.maxY
      )
        return [cell];
      for (let x = Math.floor(b.minX / 8); x <= Math.floor(b.maxX / 8); x++)
        for (let z = Math.floor(b.minY / 8); z <= Math.floor(b.maxY / 8); z++)
          for (const i of grid.get(`${x}:${z}`) ?? []) candidates.add(i);
      let pieces = [cell];
      for (const index of [...candidates].sort((a, b) => a - b)) {
        const blocker = bounds[index];
        pieces = pieces.flatMap((piece) => {
          const p = polygonBounds(piece);
          return p.maxX <= blocker.minX ||
            p.minX >= blocker.maxX ||
            p.maxY <= blocker.minY ||
            p.minY >= blocker.maxY
            ? [piece]
            : subtractConvexPolygon(piece, blockers[index]);
        });
      }
      return pieces;
    });
}
export type PavementEdge = Edge & {
  sourceId: string;
  inward: Point;
  width: number;
};
export type PavementTopology = {
  /** Nonoverlapping convex cells of the rendered union, not cadastral polygons. */
  asphaltCells: Point[][];
  walkCells: Point[][];
  gravelCells: Point[][];
  parkingPaint: Point[][];
  parkingAprons: Point[][];
  lateralEdges: PavementEdge[];
  connectorCount: number;
};

const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const subtract = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const interpolate = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const polygonEdges = (polygon: readonly Point[]): Edge[] =>
  polygon.map((a, i) => ({ a, b: polygon[(i + 1) % polygon.length] }));

/** Source IDs resolve physical function, not commercial state or a road name.
 * Only Av. Benvenuto de Conti is a public road: it ends at the main gate and
 * its paint is owned by urbanContext. Avenida dos Imigrantes carries an avenue
 * name on the plan but is park circulation that starts at that gate, so it is
 * finished like every other internal street (no lane paint, no public kerb).
 * New context roads are internal until their public function is established. */
export function classifyRoad(entity: Pick<MapEntity, "id">): RoadPhysicalClass {
  if (entity.id.startsWith("indumoveis:context:walk:")) return "park-pedestrian";
  switch (entity.id) {
    case "indumoveis:road:arvoredo":
    case "indumoveis:road:east-walk-upper":
    case "indumoveis:road:east-walk-lower":
      return "park-pedestrian";
    case "indumoveis:road:benvenuto":
      return "public-external";
    default:
      return "park-internal";
  }
}

export function isPedestrianRoad(entity: MapEntity): boolean {
  return classifyRoad(entity) === "park-pedestrian";
}

/** Intersections include the ends of collinear overlaps; no geographic rounding. */
function splitParameters(edge: Edge, other: Edge): number[] {
  const r = subtract(edge.b, edge.a);
  const s = subtract(other.b, other.a);
  const delta = subtract(other.a, edge.a);
  const denominator = cross(r, s);
  if (Math.abs(denominator) < EPSILON) {
    if (Math.abs(cross(delta, r)) > EPSILON) return [];
    const squared = dot(r, r);
    return [dot(delta, r) / squared, dot(subtract(other.b, edge.a), r) / squared].filter(
      (t) => t >= -EPSILON && t <= 1 + EPSILON,
    );
  }
  const t = cross(delta, s) / denominator;
  const u = cross(delta, r) / denominator;
  return t >= -EPSILON && t <= 1 + EPSILON && u >= -EPSILON && u <= 1 + EPSILON
    ? [Math.max(0, Math.min(1, t))]
    : [];
}

const uniqueSorted = (values: number[]) =>
  values
    .sort((a, b) => a - b)
    .filter((value, index, all) => !index || value - all[index - 1] > EPSILON);

/** Close only subpixel drafting gaps at facing road boundaries. A connector never
 * extends a road past a source edge; commercial polygons remain untouched. */
function junctionConnectors(polygons: readonly Point[][]): Point[][] {
  const directed = polygons.flatMap((polygon, polygonIndex) => {
    const sign = Math.sign(signedPolygonArea(polygon));
    return polygonEdges(polygon).map((edge) => {
      const dx = edge.b[0] - edge.a[0],
        dy = edge.b[1] - edge.a[1];
      const length = Math.hypot(dx, dy);
      return {
        ...edge,
        polygonIndex,
        length,
        direction: [dx / length, dy / length] as Point,
        inward: [(-dy / length) * sign, (dx / length) * sign] as Point,
      };
    });
  });
  const connectors: Point[][] = [];
  for (let i = 0; i < directed.length; i++) {
    const a = directed[i];
    for (let j = i + 1; j < directed.length; j++) {
      const b = directed[j];
      if (
        a.polygonIndex === b.polygonIndex ||
        Math.abs(cross(a.direction, b.direction)) > 1e-5 ||
        dot(a.inward, b.inward) > -0.9999
      )
        continue;
      const separation = dot(subtract(b.a, a.a), a.inward);
      if (separation >= -EPSILON || separation < -PAVEMENT.junctionTolerance) continue;
      const ta = dot(subtract(b.a, a.a), a.direction);
      const tb = dot(subtract(b.b, a.a), a.direction);
      const start = Math.max(0, Math.min(ta, tb));
      const end = Math.min(a.length, Math.max(ta, tb));
      if (end - start < PAVEMENT.junctionTolerance) continue;
      const p = interpolate(a.a, a.b, start / a.length);
      const q = interpolate(a.a, a.b, end / a.length);
      connectors.push([
        p,
        q,
        [q[0] + a.inward[0] * separation, q[1] + a.inward[1] * separation],
        [p[0] + a.inward[0] * separation, p[1] + a.inward[1] * separation],
      ]);
    }
  }
  return connectors;
}

/** Vertical decomposition of a polygon union. Slabs split at every crossing, so
 * each band has linear sides and can be triangulated once without coplanar
 * overlapping meshes, holes at junctions, or an additional clipping dependency. */
export function pavementSurfaceUnionCells(surfaces: readonly PavementSurface[]): Point[][] {
  const edges = surfaces.flatMap((surface) => surfaceRings(surface).flatMap(polygonEdges));
  const xs = edges.flatMap(({ a }) => [a[0]]);
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++)
      for (const t of splitParameters(edges[i], edges[j]))
        xs.push(interpolate(edges[i].a, edges[i].b, t)[0]);
  const ordered = uniqueSorted(xs);
  const cells: Point[][] = [];
  const ordinate = (edge: Edge, x: number) =>
    edge.a[1] + ((x - edge.a[0]) * (edge.b[1] - edge.a[1])) / (edge.b[0] - edge.a[0]);
  for (let i = 1; i < ordered.length; i++) {
    const x0 = ordered[i - 1],
      x1 = ordered[i],
      middle = (x0 + x1) / 2;
    const intervals: { low: Edge; high: Edge; lowY: number; highY: number }[] = [];
    for (const surface of surfaces) {
      // Parity is evaluated per physical surface across ALL its rings. The
      // outer ring is never filled as a standalone polygon over its blocks.
      const crossings = surfaceRings(surface)
        .flatMap(polygonEdges)
        .filter(({ a, b }) => middle > Math.min(a[0], b[0]) && middle < Math.max(a[0], b[0]))
        .sort((a, b) => ordinate(a, middle) - ordinate(b, middle));
      for (let j = 0; j + 1 < crossings.length; j += 2)
        intervals.push({
          low: crossings[j],
          high: crossings[j + 1],
          lowY: ordinate(crossings[j], middle),
          highY: ordinate(crossings[j + 1], middle),
        });
    }
    intervals.sort((a, b) => a.lowY - b.lowY);
    const merged: typeof intervals = [];
    for (const interval of intervals) {
      const previous = merged[merged.length - 1];
      if (!previous || interval.lowY > previous.highY + EPSILON) merged.push({ ...interval });
      else if (interval.highY > previous.highY) {
        previous.high = interval.high;
        previous.highY = interval.highY;
      }
    }
    for (const { low, high } of merged) {
      const cell: Point[] = [
        [x0, ordinate(low, x0)],
        [x1, ordinate(low, x1)],
        [x1, ordinate(high, x1)],
        [x0, ordinate(high, x0)],
      ];
      if (Math.abs(signedPolygonArea(cell)) > EPSILON) cells.push(cell);
    }
  }
  return cells;
}

/** Compatibility wrapper for simple source polygons without interior rings. */
export function pavementUnionCells(polygons: readonly Point[][]): Point[][] {
  return pavementSurfaceUnionCells(polygons.map((polygon) => ({ polygon })));
}

function roadDimensions(road: MapEntity) {
  const bounds = polygonBounds(road.polygon);
  const width = bounds.maxX - bounds.minX,
    depth = bounds.maxY - bounds.minY;
  return {
    axis: (width > depth ? [1, 0] : [0, 1]) as Point,
    breadth: Math.min(
      width,
      depth,
      ...polygonEdges(road.polygon).map(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1])),
    ),
  };
}

/** White is paint inside exposed lateral asphalt edges. Short transverse ends
 * stay open. The union test removes shared boundaries at T/cross junctions;
 * source accesses and the existing gate make openings in the remaining sides. */
export function derivePavement(entities: readonly MapEntity[]): PavementTopology {
  const roads = entities.filter((entity) => entity.kind === "road");
  const protectedVolumes = entities.filter(
    (entity) =>
      entity.kind === "lot" ||
      entity.kind === "pavilion" ||
      (entity.kind === "support" && entity.id !== "indumoveis:support:gate-03"),
  );
  // Commercial/source footprints keep priority over a graphical registration
  // residual. Do not append overlapping parcel holes to an even-odd A2 ring:
  // their XOR could fill the parcel. Triangulate each actual blocker once and
  // subtract its triangles from the already decomposed pavement cells.
  const protectedTriangles = protectedVolumes.flatMap(triangulateSurface);
  const clipProtected = pavementClipper(protectedTriangles);
  const asphalt = roads.filter((entity) => !isPedestrianRoad(entity));
  // A2 components are already disjoint, including their original holes. Earcut
  // preserves every source vertex exactly and avoids thousands of raster-x
  // slabs. Only remaining simple surfaces need the generic polygon union.
  const referenceSurfaces = asphalt.filter((entity) =>
    entity.id.startsWith("indumoveis:context:road:a2-network:"),
  );
  const simpleAsphalt = asphalt.filter((entity) => !referenceSurfaces.includes(entity));
  const polygons = simpleAsphalt.map((entity) => entity.polygon);
  const connectors = junctionConnectors(polygons);
  const network: PavementSurface[] = [...asphalt, ...connectors.map((polygon) => ({ polygon }))];
  const walks = roads.filter(isPedestrianRoad);
  const walkCells = clipProtected(pavementSurfaceUnionCells(walks));
  const gravelWalks = walks.filter(({ id }) =>
    id.startsWith(`indumoveis:context:walk:${EAST_WALK_ID}:`),
  );
  const gravelCells = clipProtected(pavementSurfaceUnionCells(gravelWalks));
  const networkEdges = [...network, ...walks, ...protectedVolumes].flatMap((surface) =>
    surfaceRings(surface).flatMap(polygonEdges),
  );
  const inside = (point: Point) =>
    network.some((surface) => pointInSurface(point, surface)) &&
    !walks.some((surface) => pointInSurface(point, surface)) &&
    !protectedVolumes.some((surface) => pointInSurface(point, surface));
  const portals = entities.flatMap((entity) => [
    ...(entity.accesses ?? []),
    ...(entity.id === "indumoveis:support:gate-03" ? [entity.anchor] : []),
  ]);
  const lateralEdges: PavementEdge[] = [];
  for (const road of simpleAsphalt) {
    const sign = Math.sign(signedPolygonArea(road.polygon));
    const { axis, breadth } = roadDimensions(road);
    for (const edge of polygonEdges(road.polygon)) {
      const direction = subtract(edge.b, edge.a);
      const length = Math.hypot(...direction);
      const tangent: Point = [direction[0] / length, direction[1] / length];
      if (Math.abs(dot(tangent, axis)) < 0.65) continue;
      const inward: Point = [-tangent[1] * sign, tangent[0] * sign];
      const cuts = uniqueSorted([
        0,
        1,
        ...networkEdges.flatMap((other) => splitParameters(edge, other)),
      ]);
      const openings = portals.flatMap((portal) => {
        // An access outside this side must not punch an additional hole in the
        // opposite side of the same narrow street.
        if (dot(subtract(portal, edge.a), inward) > EPSILON) return [];
        const t = dot(subtract(portal, edge.a), direction) / (length * length);
        if (t < 0 || t > 1) return [];
        const projected = interpolate(edge.a, edge.b, t);
        if (Math.hypot(...subtract(portal, projected)) > breadth * 1.35) return [];
        const half = Math.min(1.1, breadth * 0.32) / length;
        return [[Math.max(0, t - half), Math.min(1, t + half)]];
      });
      const divided = uniqueSorted([...cuts, ...openings.flat()]);
      for (let i = 1; i < divided.length; i++) {
        const start = divided[i - 1],
          end = divided[i],
          t = (start + end) / 2;
        if (openings.some(([a, b]) => t > a && t < b)) continue;
        const midpoint = interpolate(edge.a, edge.b, t);
        const probe = 1e-5;
        if (
          !inside([midpoint[0] + inward[0] * probe, midpoint[1] + inward[1] * probe]) ||
          inside([midpoint[0] - inward[0] * probe, midpoint[1] - inward[1] * probe])
        )
          continue;
        lateralEdges.push({
          a: interpolate(edge.a, edge.b, start),
          b: interpolate(edge.a, edge.b, end),
          inward,
          sourceId: road.id,
          width: Math.max(0.05, Math.min(0.09, breadth * 0.024)),
        });
      }
    }
  }
  // Walks own their crossings. Difference is applied to convex union cells,
  // outside gestures; no second union of the resulting fragments is needed.
  // Each visual point consequently has one asphalt/concrete surface owner.
  const simpleNetwork: PavementSurface[] = [
    ...simpleAsphalt,
    ...connectors.map((polygon) => ({ polygon })),
  ];
  const simpleCells = pavementSurfaceUnionCells(simpleNetwork);
  const referenceCells = referenceSurfaces.flatMap(triangulateSurface);
  let asphaltCells = [...pavementClipper(simpleCells)(referenceCells), ...simpleCells];
  asphaltCells = clipProtected(pavementClipper(walkCells)(asphaltCells));
  let parkingPaint: Point[][] = [];
  let parkingAprons: Point[][] = [];
  if (gravelCells.length) {
    asphaltCells = pavementClipper([EAST_WALK_FORMER_ASPHALT])(asphaltCells);
    // Suppress a marking if a future A2 revision moves any part off the asphalt.
    const removeAsphalt = pavementClipper(asphaltCells);
    const onAsphalt = (polygon: Point[]) =>
      removeAsphalt([polygon]).every((piece) => Math.abs(signedPolygonArea(piece)) < EPSILON);
    parkingPaint = EAST_AVENUE_PARKING_PAINT.filter(onAsphalt);
    parkingAprons = EAST_AVENUE_PARKING_APRONS.filter(onAsphalt);
  }
  return {
    asphaltCells,
    walkCells,
    gravelCells,
    parkingPaint,
    parkingAprons,
    lateralEdges,
    connectorCount: connectors.length,
  };
}

function surfaceGeometry(
  polygons: readonly Point[][],
  elevation: number | ((x: number, z: number) => number),
  textured = false,
  tile = PAVEMENT.grainTile as number,
  tint?: string,
) {
  const positions: number[] = [],
    uvs: number[] = [];
  for (const polygon of polygons) {
    const indices = THREE.ShapeUtils.triangulateShape(
      polygon.map(([x, y]) => new THREE.Vector2(x, y)),
      [],
    );
    for (const [a, b, c] of indices) {
      const points = [polygon[a], polygon[b], polygon[c]];
      const crossY = -cross(subtract(points[1], points[0]), subtract(points[2], points[0]));
      if (crossY < 0) [points[1], points[2]] = [points[2], points[1]];
      for (const [x, y] of points) {
        positions.push(x, typeof elevation === "number" ? elevation : elevation(x, y), y);
        if (textured) uvs.push(x / tile, y / tile);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  // The semantic material is also shared with vertex-coloured architecture.
  // Built-in Standard materials have no defaultAttributeValues fallback: an
  // absent colour attribute would read GL's zero and turn asphalt/paint black.
  const colors = new Float32Array(positions.length);
  if (tint) {
    const { r, g, b } = new THREE.Color(tint);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = r;
      colors[i + 1] = g;
      colors[i + 2] = b;
    }
  } else colors.fill(1);
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  if (textured) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Visible batches own disjoint surfaces. Source-road selection/picking remains with the
 * renderer and its original entities; these derived meshes never own an ID. */
export function createPavement(
  entities: readonly MapEntity[],
  sharedSurfaces?: SurfaceMaterials,
  options: {
    topology?: PavementTopology;
    openSouthEdgesOf?: ReadonlySet<string>;
    onMaterialReady?: () => void;
  } = {},
) {
  const surfaces = sharedSurfaces ?? createSurfaceMaterials();
  const topology = options.topology ?? derivePavement(entities);
  const group = new THREE.Group();
  group.name = "indumoveis-derived-pavement";
  const resources: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  if (!sharedSurfaces) resources.push(...surfaces.textures, ...Object.values(surfaces.materials));
  // An adjoining contextual carriageway makes these old source south sides
  // interior seams. Omit only their paint; source topology and asphalt stay exact.
  const southEdges = new Map(
    entities
      .filter((entity) => options.openSouthEdgesOf?.has(entity.id))
      .map((entity) => [entity.id, polygonBounds(entity.polygon).maxY]),
  );
  const paint = topology.lateralEdges
    .filter(({ sourceId, a, b }) => {
      const south = southEdges.get(sourceId);
      return (
        south === undefined || Math.abs(a[1] - south) > EPSILON || Math.abs(b[1] - south) > EPSILON
      );
    })
    .map(({ a, b, inward, width }): Point[] => [
      a,
      b,
      [b[0] + inward[0] * width, b[1] + inward[1] * width],
      [a[0] + inward[0] * width, a[1] + inward[1] * width],
    ]);
  const walk = entities.find((entity) => entity.id === ARVOREDO_ID);
  const splitAt = (axis: 0 | 1, cut: number, keepAbove: boolean) => (polygon: Point[]) =>
    polygon.flatMap((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const inside = keepAbove ? a[axis] >= cut : a[axis] <= cut;
      const nextInside = keepAbove ? b[axis] >= cut : b[axis] <= cut;
      return [
        ...(inside ? [a] : []),
        ...(inside !== nextInside
          ? [interpolate(a, b, (cut - a[axis]) / (b[axis] - a[axis]))]
          : []),
      ];
    });
  const arvoredoCells = walk
    ? topology.walkCells
        .map(splitAt(0, ARVOREDO.back, true))
        .map(splitAt(0, ARVOREDO.front, false))
        .map(splitAt(1, ARVOREDO.brasil, true))
        .map(splitAt(1, ARVOREDO.end, false))
        .filter((cell) => cell.length >= 3 && Math.abs(signedPolygonArea(cell)) > EPSILON)
    : [];
  const regularWalk = pavementClipper([...(walk ? [walk.polygon] : []), ...topology.gravelCells])(
    topology.walkCells,
  );
  const batches = [
    {
      polygons: pavementClipper(topology.parkingAprons)(topology.asphaltCells),
      elevation: PAVEMENT.asphaltElevation,
      material: surfaces.materials.asphalt,
      textured: true,
    },
    {
      polygons: regularWalk,
      elevation: PAVEMENT.walkElevation,
      material: surfaces.materials.concrete,
      textured: true,
    },
    {
      polygons: [...paint, ...topology.parkingPaint],
      elevation: PAVEMENT.paintElevation,
      material: surfaces.materials.whitePaint,
      textured: true,
    },
  ];
  for (const { polygons, elevation, material, textured } of batches) {
    const geometry = surfaceGeometry(polygons, elevation, textured);
    resources.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (topology.parkingAprons.length) {
    const geometry = surfaceGeometry(
      topology.parkingAprons,
      PAVEMENT.asphaltElevation,
      true,
      1.5,
      "#d9dcdb",
    );
    const mesh = new THREE.Mesh(geometry, surfaces.materials.asphalt);
    mesh.name = "indumoveis-east-parking-aprons";
    mesh.receiveShadow = true;
    group.add(mesh);
    resources.push(geometry);
  }
  let localTextureBytes = 0;
  if (topology.gravelCells.length) {
    const texture = new THREE.TextureLoader().load(gravelUrl, options.onMaterialReady);
    texture.name = "indumoveis-east-walk-gravel";
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
    texture.anisotropy = 4;
    const material = new THREE.MeshStandardMaterial({
      color: "#d9dfe9",
      map: texture,
      bumpMap: texture,
      bumpScale: 0.018,
      roughness: 0.96,
    });
    const geometry = surfaceGeometry(topology.gravelCells, PAVEMENT.walkElevation, true, 1.13);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "indumoveis-east-walk-gravel";
    mesh.receiveShadow = true;
    group.add(mesh);
    resources.push(texture, material, geometry);
    localTextureBytes += (384 * 384 * 4 * 4) / 3;
  }
  let curbShoulder: Point[][] = [];
  if (arvoredoCells.length) {
    // A2 leaves a narrow unclassified strip at the V1 curb. Fill it up to
    // the existing asphalt edge, without extending any road or source polygon.
    const { front, brasil, back, end } = ARVOREDO;
    const shoulderCandidates: Point[][] = [
      [
        [back, brasil - 0.59],
        [front, brasil - 0.59],
        [front, brasil],
        [back, brasil],
      ],
      [
        [front, brasil],
        [front + 0.45, brasil],
        [front + 0.45, end],
        [front, end],
      ],
    ];
    const occupied = [
      ...topology.asphaltCells,
      ...topology.walkCells,
      ...entities
        .filter(
          (entity) =>
            entity.kind === "lot" || entity.kind === "support" || entity.kind === "pavilion",
        )
        .flatMap(triangulateSurface),
    ];
    curbShoulder = pavementClipper(occupied)(shoulderCandidates);
    let slabs = arvoredoCells;
    for (const axis of [0, 1] as const)
      for (const cut of axis === 0 ? floorTransitions.x : floorTransitions.z)
        slabs = slabs
          .flatMap((cell) => [splitAt(axis, cut, false)(cell), splitAt(axis, cut, true)(cell)])
          .filter((cell) => cell.length >= 3 && Math.abs(signedPolygonArea(cell)) > EPSILON);
    const { texture, material, textureBytes } = arvoredoTileMaterial();
    const deck = surfaceGeometry(slabs, arvoredoFloor, true, 0.7);
    const shoulder = surfaceGeometry(curbShoulder, -0.023, true, 0.7);
    const geometry = mergeGeometries([deck, shoulder]);
    deck.dispose();
    shoulder.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "indumoveis-arvoredo-pavement";
    mesh.receiveShadow = true;
    geometry.computeBoundingBox();
    group.add(mesh);
    resources.push(geometry, texture, material);
    localTextureBytes += textureBytes;
  }
  return {
    group,
    resources,
    topology: { ...topology, walkCells: [...topology.walkCells, ...curbShoulder] },
    textureBytes: (sharedSurfaces ? 0 : surfaces.textureBytes) + localTextureBytes,
  };
}
