import { describe, expect, it } from "vitest";
import extendedNetwork from "../../../scripts/park-walking-preview/extended-network.json";
import { CONTEXT_WOODLAND } from "./contextPlanting";
import { ENTITIES, TREES, type Point } from "./data/territory";
import { pointInPolygon, polygonBounds } from "./geometry";
import { distanceToPolygon } from "./planting";
import { deriveParkDetails } from "./parkDetails";
import { PARK_EAST_WOODLAND, PARK_EAST_WOODLAND_CLEARINGS } from "./parkEastWoodland";
import { PARK_LOT_TREES } from "./parkLotPlanting";
import { derivePavilionGround } from "./pavilionGround";
import { derivePavement } from "./pavement";
import { PARK_GATES, PARK_RENDER_ENTITIES } from "./permanentParkLayout";
import { referenceMetresToScene } from "./urbanReference";
import { distance, projectOnPath } from "./walking/network";
import { PILOT_SCENE_EDGES, pilotScenePath } from "./walking/pilot";
import {
  buildRegisteredParkWoodland,
  PARK_PLANTING,
  PARK_PLANTING_AUDIT,
  PARK_PLANTING_BARRIERS,
  getRegisteredParkWoodland,
  PARK_WOODLAND_MASSES,
  parkRegisteredCrownRadius,
  parkRegisteredPlantingAllowed,
  parkPlantingCrownClearsRoads,
} from "./parkPlanting";

const PARK_REGISTERED_WOODLAND = getRegisteredParkWoodland();

describe("registered park woodland", () => {
  it("keeps full crowns outside commercial parcels, buildings, circulation and clearings", () => {
    expect(PARK_REGISTERED_WOODLAND.length).toBeGreaterThan(80);
    expect(PARK_PLANTING_AUDIT.find((mass) => mass.id === "lunar-woodland")!.count).toBeGreaterThan(
      0,
    );
    expect(
      PARK_PLANTING_AUDIT.find((mass) => mass.id === "nations-woodland")!.count,
    ).toBeGreaterThan(0);
    for (const record of PARK_REGISTERED_WOODLAND) {
      const radius = parkRegisteredCrownRadius(record);
      expect(parkRegisteredPlantingAllowed(record), record.id).toBe(true);
      expect(parkPlantingCrownClearsRoads(record.world, radius), record.id).toBe(true);
      for (const barrier of PARK_PLANTING_BARRIERS) {
        const hole = barrier.holes?.find((ring) => pointInPolygon(record.world, ring));
        if (!hole)
          expect(
            pointInPolygon(record.world, barrier.polygon),
            `${record.id} / ${barrier.id}`,
          ).toBe(false);
        expect(
          distanceToPolygon(record.world, hole ?? barrier.polygon),
          `${record.id} / ${barrier.id}`,
        ).toBeGreaterThanOrEqual(radius + PARK_PLANTING.accessMargin);
      }
      for (const gate of PARK_GATES)
        expect(
          Math.hypot(record.world[0] - gate.point[0], record.world[1] - gate.point[1]),
          `${record.id} / ${gate.id}`,
        ).toBeGreaterThanOrEqual(radius + gate.width / 2 + PARK_PLANTING.accessMargin);
    }
  });

  it("represents documented masses and preserves the unplanted civic and access spaces", () => {
    for (const record of PARK_REGISTERED_WOODLAND) {
      const mass = PARK_WOODLAND_MASSES.find((zone) =>
        record.id.startsWith(`park-registered:${zone.id}:`),
      )!;
      expect(pointInPolygon(record.world, mass.polygon)).toBe(true);
      expect(distanceToPolygon(record.world, mass.polygon)).toBeGreaterThanOrEqual(
        parkRegisteredCrownRadius(record),
      );
    }
    const first = PARK_REGISTERED_WOODLAND[0];
    expect(
      parkRegisteredPlantingAllowed({
        ...first,
        world: ENTITIES.find((entity) => entity.kind === "lot")!.anchor,
      }),
    ).toBe(false);
    expect(parkRegisteredPlantingAllowed({ ...first, world: PARK_GATES[0].point })).toBe(false);
    expect(parkRegisteredPlantingAllowed({ ...first, world: [NaN, 0] })).toBe(false);
    expect(PARK_PLANTING_AUDIT.every((mass) => !mass.individualTrunksSurveyed)).toBe(true);
  });

  it("fills the A2 grass islands and narrow avenue verge with distinct canopy scales", () => {
    for (const zone of PARK_EAST_WOODLAND) {
      const records = PARK_REGISTERED_WOODLAND.filter(({ id }) =>
        id.startsWith(`park-registered:${zone.id}:`),
      );
      for (const crown of zone.crowns)
        expect(
          records.find(({ id }) => id === `park-registered:${zone.id}:${crown.id}`)?.world,
        ).toEqual(crown.world);
      for (const grove of zone.groves)
        expect(
          records.some(
            ({ id, world }) =>
              id.startsWith(`park-registered:${zone.id}:${grove.id}:`) &&
              pointInPolygon(world, grove.polygon),
          ),
          grove.id,
        ).toBe(true);
      expect(records.length).toBeGreaterThanOrEqual(zone.id === "east-c" ? 50 : 4);
      const mature = records.filter(({ canopyHeight }) => canopyHeight! > 6.4);
      expect(mature.length).toBeGreaterThanOrEqual(zone.id === "east-c" ? 12 : 0);
      if (zone.id !== "east-c") expect(mature).toHaveLength(0);
      if (zone.id === "east-south-verge")
        expect(records.every((record) => parkRegisteredCrownRadius(record) <= 1.22)).toBe(true);
    }
  });

  it("keeps east crowns clear of the actual paved cells, walking network and other trees", () => {
    const { asphaltCells, walkCells } = derivePavement(PARK_RENDER_ENTITIES);
    const ground = derivePavilionGround(PARK_RENDER_ENTITIES);
    const { concrete } = deriveParkDetails(PARK_RENDER_ENTITIES, ground);
    const paved = [
      ...asphaltCells,
      ...walkCells,
      ...concrete,
      ...ground.sidewalk,
      ...ground.curb,
    ].map((polygon) => ({ polygon, ...polygonBounds(polygon) }));
    const paths = [
      ...extendedNetwork.edges.map(({ path }) =>
        path.map(([east, north]) => referenceMetresToScene([east, north])),
      ),
      ...PILOT_SCENE_EDGES.map(pilotScenePath),
    ];
    const existing = [
      ...PARK_LOT_TREES.map((tree) => ({ ...tree, canopyHeight: undefined })),
      ...CONTEXT_WOODLAND.map((tree) => ({
        ...tree,
        crownRadius: parkRegisteredCrownRadius(tree),
      })),
      ...PARK_REGISTERED_WOODLAND.map((tree) => ({
        ...tree,
        crownRadius: parkRegisteredCrownRadius(tree),
      })),
    ];
    const east = PARK_REGISTERED_WOODLAND.filter(({ canopyHeight }) => canopyHeight !== undefined);
    for (const record of east) {
      const radius = parkRegisteredCrownRadius(record);
      const [x, z] = record.world;
      const clash = paved.find(
        ({ polygon, minX, maxX, minY, maxY }) =>
          x >= minX - radius &&
          x <= maxX + radius &&
          z >= minY - radius &&
          z <= maxY + radius &&
          (pointInPolygon(record.world, polygon) ||
            distanceToPolygon(record.world, polygon) < radius),
      );
      expect(clash, record.id).toBeUndefined();
      expect(
        paths.some((path) => projectOnPath(record.world, path).offset < radius),
        record.id,
      ).toBe(false);
      const neighbour = existing.find(
        (tree) =>
          tree.id !== record.id &&
          distance(record.world, tree.world) <
            (radius + tree.crownRadius) *
              (tree.canopyHeight === undefined
                ? PARK_PLANTING.existingCanopySpacing
                : PARK_PLANTING.eastCanopySpacing) -
              1e-9,
      );
      expect(neighbour?.id, record.id).toBeUndefined();
      expect(
        TREES.some((tree) => distance(record.world, tree) < radius + 1.8),
        record.id,
      ).toBe(false);
    }
    const corridors: Point[] = [
      [168.6, 77],
      [183.7, 76],
      [162, 65.9],
      [215, 42.4],
      [210, 97],
    ];
    for (const point of corridors)
      expect(parkPlantingCrownClearsRoads(point, 1), point.join(",")).toBe(false);
    for (const clearing of PARK_EAST_WOODLAND_CLEARINGS)
      expect(
        east.some(({ world }) => pointInPolygon(world, clearing.polygon)),
        clearing.id,
      ).toBe(false);
  });

  it("prepares a deterministic irregular distribution without mutating cadastre or tree symbols", () => {
    const before = JSON.stringify([ENTITIES, TREES]);
    expect(buildRegisteredParkWoodland()).toEqual(PARK_REGISTERED_WOODLAND);
    expect(new Set(PARK_REGISTERED_WOODLAND.map((record) => record.id)).size).toBe(
      PARK_REGISTERED_WOODLAND.length,
    );
    const points = PARK_REGISTERED_WOODLAND.map((record) => record.world);
    expect(new Set(points.map((point) => point[0])).size).toBe(points.length);
    expect(new Set(points.map((point) => point[1])).size).toBe(points.length);
    expect(JSON.stringify([ENTITIES, TREES])).toBe(before);
  });
});
