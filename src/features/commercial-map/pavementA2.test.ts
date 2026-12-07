import { describe, expect, it } from "vitest";
import { PARK_RENDER_ENTITIES } from "./permanentParkLayout";
import { derivePavement, pavementClipper } from "./pavement";
import { polygonsOverlap } from "./parkGeometry";
import { pointInPolygon, polygonBounds } from "./geometry";
import {
  EAST_AVENUE_PARKING_PAINT,
  EAST_WALK_BENCH,
  EAST_WALK_BENCHES,
  EAST_WALK_GRAVEL,
  EAST_WALK_LAWN,
} from "./eastParkWalk";
import { sampleSurfacePath } from "./parkConnectivity";

describe("complete A2 park pavement preparation", () => {
  it("preserves the full trace with bounded geometry and excludes protected commercial/building footprints", () => {
    const reference = PARK_RENDER_ENTITIES.filter((entity) =>
      entity.id.startsWith("indumoveis:context:road:a2-network:"),
    );
    const vertices = reference.reduce(
      (sum, entity) =>
        sum + entity.polygon.length + (entity.holes ?? []).reduce((n, hole) => n + hole.length, 0),
      0,
    );
    const protectedEntities = PARK_RENDER_ENTITIES.filter(
      (entity) =>
        entity.kind === "lot" ||
        entity.kind === "pavilion" ||
        (entity.kind === "support" && entity.id !== "indumoveis:support:gate-03"),
    );
    const before = JSON.stringify(protectedEntities.filter((entity) => entity.kind === "lot"));
    const started = performance.now();
    const topology = derivePavement(PARK_RENDER_ENTITIES);
    const preparationMs = performance.now() - started;
    expect(topology.asphaltCells.length).toBeGreaterThan(0);
    // Exact Earcut/refinement stays proportional to the source boundary. This
    // catches the former raster-x slab explosion without a CPU-specific timer.
    expect(topology.asphaltCells.length + topology.walkCells.length).toBeLessThan(vertices * 4);
    const blockers = protectedEntities.map((entity) => ({
      entity,
      bounds: polygonBounds(entity.polygon),
    }));
    const collisions: string[] = [];
    for (const cell of [...topology.asphaltCells, ...topology.walkCells]) {
      const b = polygonBounds(cell);
      for (const blocker of blockers) {
        const p = blocker.bounds;
        if (b.maxX <= p.minX || b.minX >= p.maxX || b.maxY <= p.minY || b.minY >= p.maxY) continue;
        if (polygonsOverlap(cell, blocker.entity.polygon)) collisions.push(blocker.entity.id);
      }
    }
    expect([...new Set(collisions)]).toEqual([]);
    expect(JSON.stringify(protectedEntities.filter((entity) => entity.kind === "lot"))).toBe(
      before,
    );
    console.info(
      JSON.stringify({
        sourceVertices: vertices,
        asphaltCells: topology.asphaltCells.length,
        walkCells: topology.walkCells.length,
        preparationMs: Math.round(preparationMs * 100) / 100,
      }),
    );
  }, 30000);

  it("connects both gravel lanes to the transverse walks while keeping the bench island free of pavement", () => {
    const { asphaltCells, walkCells, gravelCells } = derivePavement(PARK_RENDER_ENTITIES);
    expect(gravelCells.length).toBeGreaterThan(0);
    const paved = [...asphaltCells, ...walkCells];
    for (const { axis } of EAST_WALK_GRAVEL) {
      const [head, tail] = axis;
      expect(
        sampleSurfacePath([[head[0], 66.45], ...axis, [tail[0], 88.55]], paved).supported,
      ).toBe(true);
      expect(
        sampleSurfacePath(
          [
            [head[0], head[1] + 0.15],
            [tail[0], tail[1] - 0.15],
          ],
          gravelCells,
        ).supported,
      ).toBe(true);
    }
    expect(asphaltCells.some((cell) => polygonsOverlap(cell, EAST_WALK_LAWN))).toBe(false);
    expect(EAST_WALK_BENCHES).toHaveLength(5);
    const { width, length } = EAST_WALK_BENCH;
    for (const {
      center: [x, z],
    } of EAST_WALK_BENCHES) {
      const corners = [-1, 1].flatMap((a) =>
        [-1, 1].map((b) =>
          pointInPolygon([x + (a * width) / 2, z + (b * length) / 2], EAST_WALK_LAWN),
        ),
      );
      expect(corners).toEqual([true, true, true, true]);
    }
  });

  it("puts the avenue markings entirely on asphalt and leaves the passage gap open", () => {
    const { asphaltCells, parkingPaint, parkingAprons } = derivePavement(PARK_RENDER_ENTITIES);
    expect(parkingPaint).toEqual(EAST_AVENUE_PARKING_PAINT);
    expect(parkingAprons).toHaveLength(2);
    expect(pavementClipper(asphaltCells)([...parkingPaint, ...parkingAprons])).toEqual([]);
    expect(parkingPaint.every((polygon) => polygon.every(([x]) => x < 166 || x > 172))).toBe(true);
  });
});
