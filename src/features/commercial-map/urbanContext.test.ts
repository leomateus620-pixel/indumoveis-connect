import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { isDeepStrictEqual } from "node:util";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { ENTITIES } from "./data/territory";
import { DISTRICT_REFERENCE } from "./urbanDistrictReference";
import { pointInPolygon } from "./geometry";
import { URBAN_REFERENCE, ACTIVE_REFERENCE_ROADS } from "./urbanReference";
import { derivePavement, PAVEMENT } from "./pavement";
import { PARK_RENDER_ENTITIES } from "./permanentParkLayout";
import { EAST_APPROACH, deriveUrbanPavement } from "./urbanPavement";
import { deriveRoadRibbon } from "./roadGeometry";
import { createSurfaceMaterials } from "./surfaceMaterials";
import { deriveUrbanContact } from "./urbanContact";
import { DAYLIGHT } from "./daylight";
import {
  createUrbanContext,
  prepareUrbanContext,
  deriveUrbanHouses,
  deriveUrbanRoads,
  deriveUrbanVacantLots,
  deriveResidentialBuffer,
  urbanPolygonAllowed,
  URBAN_CONTEXT,
} from "./urbanContext";

const captureIndexing = vi.hoisted(() => ({
  active: false,
  pairs: [] as { before: THREE.BufferGeometry; after: THREE.BufferGeometry }[],
}));
vi.mock("./urbanIndex", async (importOriginal) => {
  const original = await importOriginal<typeof import("./urbanIndex")>();
  return {
    ...original,
    indexUrbanBatch(geometry: THREE.BufferGeometry) {
      const indexed = original.indexUrbanBatch(geometry);
      if (captureIndexing.active) captureIndexing.pairs.push({ before: geometry, after: indexed });
      return indexed;
    },
  };
});
const elementCount = (geometry: THREE.BufferGeometry) =>
  geometry.index?.count ?? geometry.getAttribute("position").count;
const vertexIndex = (geometry: THREE.BufferGeometry, element: number) =>
  geometry.index?.getX(element) ?? element;

describe("approximate residential context outside the source park", () => {
  it("keeps the denser reference-inspired homes inside separate contextual parcels without changing source geometry", () => {
    const before = JSON.stringify(ENTITIES);
    const a = deriveUrbanHouses(),
      b = deriveUrbanHouses();
    expect(a).toEqual(b);
    // One building per roof digitised from the registered orthophoto: four
    // residential blocks, the institutional volume east of the gate and the
    // two structures of the triangular wedge by the roundabout.
    expect(a).toHaveLength(DISTRICT_REFERENCE.filter((record) => record.house).length);
    expect(a).toHaveLength(39);
    expect([0, 1, 2, 3, 4].map((cluster) => a.filter((h) => h.cluster === cluster).length)).toEqual(
      [10, 9, 11, 7, 2],
    );
    const vacant = deriveUrbanVacantLots();
    expect(vacant).toHaveLength(DISTRICT_REFERENCE.filter((record) => !record.house).length);
    expect(vacant.length).toBeGreaterThanOrEqual(5);
    for (const lot of vacant) {
      expect(urbanPolygonAllowed(lot.parcel)).toBe(true);
      // An empty lot never hides under a house or its parcel.
      const centre: [number, number] = [
        lot.parcel.reduce((sum, p) => sum + p[0], 0) / lot.parcel.length,
        lot.parcel.reduce((sum, p) => sum + p[1], 0) / lot.parcel.length,
      ];
      expect(a.some((house) => pointInPolygon(centre, house.parcel))).toBe(false);
    }
    expect(new Set(a.map((h) => h.roof))).toEqual(new Set(["hip", "gable", "flat"]));
    expect(a.filter((h) => h.pool).length).toBeGreaterThanOrEqual(8);
    for (const house of a) {
      expect(urbanPolygonAllowed(house.footprint)).toBe(true);
      expect(urbanPolygonAllowed(house.parcel)).toBe(true);
      expect(house.parcel.every(([, z]) => z >= URBAN_CONTEXT.minimumZ)).toBe(true);
      for (const road of ACTIVE_REFERENCE_ROADS) {
        const ribbon = deriveRoadRibbon(road.path, road.width + 1.05);
        expect(
          house.footprint.some((p) => pointInPolygon(p, ribbon)),
          house.form + " " + road.id,
        ).toBe(false);
      }
      expect(house.footprint.every((p) => pointInPolygon(p, house.parcel))).toBe(true);
      // Check edges as well as vertices: a road can cross a parcel without
      // enclosing any of its vertices. Include the presentation sidewalk.
      const cross = (a: number[], b: number[], c: number[]) =>
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      for (const road of ACTIVE_REFERENCE_ROADS) {
        const ribbon = deriveRoadRibbon(road.path, road.width + 1.05);
        const contains =
          house.parcel.some((p) => pointInPolygon(p, ribbon)) ||
          ribbon.some((p) => pointInPolygon(p, house.parcel));
        const crosses = house.parcel.some((a, i) =>
          ribbon.some((c, j) => {
            const b = house.parcel[(i + 1) % house.parcel.length],
              d = ribbon[(j + 1) % ribbon.length];
            return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
          }),
        );
        expect(contains || crosses, `${house.cluster} / ${road.id} / ${house.center}`).toBe(false);
      }
    }
    expect(JSON.stringify(ENTITIES)).toBe(before);
    expect(urbanPolygonAllowed(ENTITIES[0].polygon)).toBe(false);
    expect(
      urbanPolygonAllowed([
        [70, 50],
        [76, 50],
        [76, 56],
        [70, 56],
      ]),
    ).toBe(false);
  });
  it("orients source frontages and draws direct entrances only where a clear road edge exists", () => {
    const houses = deriveUrbanHouses();
    const records = DISTRICT_REFERENCE.filter((record) => record.house);
    expect(houses).toHaveLength(records.length);
    expect(houses.filter((house) => house.roadAccess).length).toBeGreaterThan(30);
    for (const [index, house] of houses.entries()) {
      const frontage = records[index].house!.frontage;
      expect(house.heading).toBe(
        frontage === "east" ? Math.PI / 2 : frontage === "west" ? -Math.PI / 2 : 0,
      );
      // Sheds and outbuildings are reached through their lot, not a driveway.
      if (house.form === "shed") expect(house.roadAccess).toBe(false);
      if (!house.roadAccess) continue;
      expect(house.frontageDistance).toBeGreaterThan(house.depth / 2);
      // Sample the full driveway and footpath width; neither may pass through
      // any other parcel on its way to the sidewalk.
      for (const side of [-0.2, 0.27])
        for (let step = 0; step <= 24; step++) {
          const z = -house.depth / 2 - ((house.frontageDistance - house.depth / 2) * step) / 24;
          for (const inset of [-0.3, 0, 0.3]) {
            const x = house.width * side + inset;
            const world: [number, number] = [
              house.center[0] + x * Math.cos(house.heading) - z * Math.sin(house.heading),
              house.center[1] + x * Math.sin(house.heading) + z * Math.cos(house.heading),
            ];
            expect(
              houses.some((other) => other !== house && pointInPolygon(world, other.parcel)),
            ).toBe(false);
          }
        }
      const endpoint: [number, number] = [
        house.center[0] + Math.sin(house.heading) * house.frontageDistance,
        house.center[1] - Math.cos(house.heading) * house.frontageDistance,
      ];
      const distanceToSegment = (p: [number, number], a: [number, number], b: [number, number]) => {
        const dx = b[0] - a[0],
          dz = b[1] - a[1];
        const t = Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)),
        );
        return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
      };
      const nearAvenue = Math.abs(endpoint[1] - (URBAN_REFERENCE.avenueSouth + 1.05)) < 1e-6;
      const nearSidewalk = ACTIVE_REFERENCE_ROADS.some((road) =>
        road.path.slice(1).some((p, i) => {
          const distance = distanceToSegment(endpoint, road.path[i], p);
          return Math.abs(distance - (road.width / 2 + 0.525)) < 0.4;
        }),
      );
      expect(nearAvenue || nearSidewalk).toBe(true);
    }
    expect(houses.some((house) => house.roadAccess)).toBe(true);
    expect(houses.some((house) => !house.roadAccess)).toBe(true);
  });
  it("has finite south-side geometry and explicit noncommercial picking even when raycast recursively includes the whole context", () => {
    const context = createUrbanContext();
    try {
      let meshCount = 0;
      context.group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        meshCount++;
        const p = object.geometry.getAttribute("position"),
          n = object.geometry.getAttribute("normal");
        for (let i = 0; i < p.count; i++) {
          expect(
            [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)].every(
              Number.isFinite,
            ),
          ).toBe(true);
          const minimum =
            object.name === "urban-road"
              ? Math.min(...EAST_APPROACH.highway.map((point) => point[1])) - 1.85
              : URBAN_CONTEXT.minimumZ;
          expect(p.getZ(i)).toBeGreaterThanOrEqual(minimum);
        }
        expect(object.userData.entityId).toBeUndefined();
        expect(object.userData.commercialPickable).toBe(false);
        expect(object.castShadow || object.receiveShadow).toBe(false);
        expect(object.frustumCulled).toBe(true);
      });
      expect(meshCount).toBeLessThanOrEqual(37);
      context.group.updateMatrixWorld(true);
      const raycaster = new THREE.Raycaster(
        new THREE.Vector3(51, 20, 106.5),
        new THREE.Vector3(0, -1, 0),
      );
      expect(raycaster.intersectObject(context.group, true)).toHaveLength(0);
      expect(context.metadata.commercialInventory).toBe(false);
      expect(context.metadata.triangleCount).toBeLessThan(65000);
      expect(context.metadata.textureBytes).toBe(0);
    } finally {
      context.dispose();
    }
  });
  it("indexes every static batch without changing expanded triangle order, attributes or hard-edge/UV seams", () => {
    captureIndexing.active = true;
    captureIndexing.pairs.length = 0;
    const context = createUrbanContext();
    try {
      const categories = new Map<THREE.BufferGeometry, string>();
      context.group.traverse((object) => {
        if (object instanceof THREE.Mesh) categories.set(object.geometry, object.name);
      });
      expect(captureIndexing.pairs.length).toBe(categories.size);
      let originalElements = 0,
        vertices = 0;
      for (const { before, after } of captureIndexing.pairs) {
        const expected = mergeVertices(before, 1e-6);
        expect(isDeepStrictEqual(expected.index!.array, after.index!.array)).toBe(true);
        for (const [key, attr] of Object.entries(expected.attributes))
          expect(isDeepStrictEqual(attr.array, after.getAttribute(key).array)).toBe(true);
        expected.dispose();
        const index = after.getIndex()!;
        expect(index).not.toBeNull();
        expect(index.count).toBe(before.getAttribute("position").count);
        originalElements += index.count;
        vertices += after.getAttribute("position").count;
        expect(Object.keys(after.attributes)).toEqual(Object.keys(before.attributes));
        for (const name of Object.keys(before.attributes)) {
          const a = before.getAttribute(name),
            b = after.getAttribute(name);
          expect(b.itemSize).toBe(a.itemSize);
          expect(b.normalized).toBe(a.normalized);
          let maximumError = 0;
          for (let element = 0; element < index.count; element++)
            for (let channel = 0; channel < a.itemSize; channel++)
              maximumError = Math.max(
                maximumError,
                Math.abs(
                  a.array[element * a.itemSize + channel] -
                    b.array[index.getX(element) * b.itemSize + channel],
                ),
              );
          // mergeVertices quantizes all attributes at 1e-6; signed values
          // around zero share one truncation bucket up to two units wide.
          expect(maximumError, categories.get(after) + ":" + name).toBeLessThanOrEqual(2e-6);
        }
      }
      expect(context.metadata.indexCount).toBe(originalElements);
      expect(context.metadata.triangleCount).toBe(originalElements / 3);
      expect(context.metadata.vertexCount).toBe(vertices);
      expect(vertices).toBeLessThan(originalElements * 0.85);
      context.updateLod(900, [95, 55]);
      context.group.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || object.name !== "urban-detail") return;
        expect(object.geometry.drawRange.count).toBe(object.userData.persistentDetailIndices);
        expect(object.geometry.drawRange.count % 3).toBe(0);
        expect(object.geometry.drawRange.count).toBeLessThanOrEqual(object.geometry.index!.count);
      });
    } finally {
      context.dispose();
      captureIndexing.active = false;
      captureIndexing.pairs.length = 0;
    }
  });
  it("uses spatial batches and bounded LOD without changing any mesh transform or commercial bounds", () => {
    const context = createUrbanContext({ quality: "detailed" });
    try {
      context.group.updateMatrixWorld(true);
      const matrix = JSON.stringify(context.group.children.map((g) => g.matrixWorld.toArray()));
      const detailedVertices = () => {
        let total = 0;
        context.group.traverse((o) => {
          if (o instanceof THREE.Mesh && o.name === "urban-detail" && o.visible)
            total += Math.min(o.geometry.drawRange.count, elementCount(o.geometry));
        });
        return total;
      };
      context.updateLod(30, [80, 140]);
      const closeVertices = detailedVertices();
      const foliage = context.group.children
        .flatMap((g) => g.children)
        .filter((o) => o.name === "urban-foliage");
      expect(foliage.length).toBe(5);
      context.setQuality("light");
      context.updateLod(500, [95, 55]);
      expect(detailedVertices()).toBeGreaterThan(0);
      expect(detailedVertices()).toBeLessThan(closeVertices);
      expect(foliage.every((o) => o.visible)).toBe(true);
      context.setQuality("detailed");
      context.updateLod(40, [80, 140]);
      expect(detailedVertices()).toBe(closeVertices);
      context.group.updateMatrixWorld(true);
      expect(JSON.stringify(context.group.children.map((g) => g.matrixWorld.toArray()))).toBe(
        matrix,
      );
      expect(context.metadata.spatialBatches).toBe(5);
    } finally {
      context.dispose();
    }
  });
  it("shares final PBR textures through owned clones with preserved atlas shader callbacks and valid facade UVs", () => {
    const surfaces = createSurfaceMaterials({ maps: false });
    const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const disposeTexture = vi.spyOn(texture, "dispose");
    const shader = vi.fn(),
      cacheKey = () => "urban-final-atlas-fixture";
    for (const source of [surfaces.materials.paintedWall, surfaces.materials.paintedSheet]) {
      source.map = source.normalMap = texture;
      source.onBeforeCompile = shader;
      source.customProgramCacheKey = cacheKey;
    }
    const context = createUrbanContext({ sharedSurfaces: surfaces });
    try {
      const glass = (context.group.getObjectByName("urban-glass") as THREE.Mesh)
        .material as THREE.MeshStandardMaterial;
      expect(glass.color.equals(surfaces.materials.glass.color)).toBe(true);
      expect(glass.roughness).toBeLessThan(0.4);
      surfaces.setSoftwareMode(true);
      context.updateLod(50);
      for (const name of ["urban-walls", "urban-roof", "urban-glass"]) {
        const material = (context.group.getObjectByName(name) as THREE.Mesh)
          .material as THREE.MeshStandardMaterial;
        expect(
          material.normalMap ||
            material.bumpMap ||
            material.roughnessMap ||
            material.aoMap ||
            material.envMap,
        ).toBeNull();
      }
      surfaces.setSoftwareMode(false);
      context.updateLod(50);
      context.group.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || !["urban-walls", "urban-roof"].includes(object.name))
          return;
        const material = object.material as THREE.MeshStandardMaterial;
        expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
        expect(material).not.toBe(surfaces.materials.paintedWall);
        expect(material).not.toBe(surfaces.materials.paintedSheet);
        expect(material.color.getHex()).toBe(0xffffff);
        expect(material.map).toBe(texture);
        expect(material.onBeforeCompile).toBe(shader);
        expect(material.customProgramCacheKey).toBe(cacheKey);
        const uv = object.geometry.getAttribute("uv");
        for (let i = 0; i < elementCount(object.geometry); i += 3) {
          const [a, b, c] = [0, 1, 2].map((j) => vertexIndex(object.geometry, i + j));
          const area =
            (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) -
            (uv.getY(b) - uv.getY(a)) * (uv.getX(c) - uv.getX(a));
          expect(Math.abs(area)).toBeGreaterThan(0);
        }
      });
      context.dispose();
      expect(disposeTexture).not.toHaveBeenCalled();
    } finally {
      context.dispose();
      surfaces.dispose();
      texture.dispose();
    }
  });
  it("disposes the unpublished district on cancellation between batches", async () => {
    const dispose = vi.spyOn(THREE.Material.prototype, "dispose");
    let time = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => (time += 6));
    try {
      await expect(
        prepareUrbanContext({}, async () => {
          throw new Error("cancelled");
        }),
      ).rejects.toThrow("cancelled");
      expect(dispose).toHaveBeenCalledTimes(10);
    } finally {
      clock.mockRestore();
      dispose.mockRestore();
    }
  });

  it("releases partially prepared batches and owned materials when geometry preparation fails", () => {
    const disposeGeometry = vi.spyOn(THREE.BufferGeometry.prototype, "dispose");
    const disposeMaterial = vi.spyOn(THREE.Material.prototype, "dispose");
    const fail = vi
      .spyOn(THREE.BufferGeometry.prototype, "computeVertexNormals")
      .mockImplementationOnce(() => {
        throw new Error("urban-geometry-fixture");
      });
    try {
      expect(() => createUrbanContext()).toThrow("urban-geometry-fixture");
      expect(disposeGeometry).toHaveBeenCalledTimes(1);
      expect(disposeMaterial).toHaveBeenCalledTimes(10);
    } finally {
      fail.mockRestore();
      disposeGeometry.mockRestore();
      disposeMaterial.mockRestore();
    }
  });
  it("disposes owned resources once while preserving borrowed asphalt material", () => {
    const surfaces = createSurfaceMaterials({ maps: false });
    const asphaltDispose = vi.spyOn(surfaces.materials.asphalt, "dispose");
    const context = createUrbanContext({ sharedSurfaces: surfaces });
    const geometrySpies: ReturnType<typeof vi.spyOn>[] = [];
    context.group.traverse((o) => {
      if (o instanceof THREE.Mesh) geometrySpies.push(vi.spyOn(o.geometry, "dispose"));
    });
    context.dispose();
    context.dispose();
    context.updateLod(20);
    context.setQuality("light");
    expect(geometrySpies.every((spy) => spy.mock.calls.length === 1)).toBe(true);
    expect(asphaltDispose).not.toHaveBeenCalled();
    expect(context.group.children).toHaveLength(0);
    surfaces.dispose();
    expect(asphaltDispose).toHaveBeenCalledTimes(1);
  });
  it("keeps the field-edge canopy outside parcels and street corridors and bakes contact from the fixed world sun", () => {
    const context = createUrbanContext();
    try {
      const buffer = deriveResidentialBuffer();
      expect(buffer.length).toBeGreaterThanOrEqual(10);
      for (const center of buffer) {
        const disc = Array.from({ length: 32 }, (_, i): [number, number] => [
          center[0] + Math.cos((i * Math.PI) / 16) * 2.2475,
          center[1] + Math.sin((i * Math.PI) / 16) * 2.2475,
        ]);
        expect(urbanPolygonAllowed(disc)).toBe(true);
        for (const polygon of [
          ...context.houses.map((h) => h.parcel),
          ...deriveUrbanRoads().map((r) => deriveRoadRibbon(r.path, r.width + 1.05)),
        ])
          expect(disc.some((point) => pointInPolygon(point, polygon))).toBe(false);
      }
      expect(context.metadata.landscaping.housesWithTrees).toBeGreaterThanOrEqual(24);
      expect(context.metadata.landscaping.pools).toBeGreaterThanOrEqual(4);
      expect(
        context.metadata.architecture.filter((a) => a.landscape.tree?.species === "palm").length,
      ).toBeGreaterThanOrEqual(3);
      const contact = context.group.getObjectByName("urban-contact") as THREE.Mesh;
      const geometry = contact.geometry;
      const positions = geometry.getAttribute("position");
      const shadeAt = (point: [number, number]) => {
        for (let i = 0; i < elementCount(geometry); i += 3)
          if (
            pointInPolygon(
              point,
              [0, 1, 2].map((j) => {
                const v = vertexIndex(geometry, i + j);
                return [positions.getX(v), positions.getZ(v)];
              }),
            )
          )
            return true;
        return false;
      };
      // A mirrored garage/wing must cast from its rendered side of the home,
      // with the world sun unchanged. Canonical metadata alone is insufficient.
      for (const [index, architecture] of context.metadata.architecture.entries()) {
        if (architecture.handedness > 0) continue;
        const house = context.houses[index];
        const expected = deriveUrbanContact(
          [
            {
              center: house.center,
              heading: house.heading,
              structuralVolumes: architecture.structuralVolumes.map((v) => ({
                ...v,
                x0: -v.x1,
                x1: -v.x0,
              })),
            },
          ],
          {
            sunDirection: DAYLIGHT.sunDirection,
            groundElevation: URBAN_CONTEXT.groundY,
            buildingBaseElevation: -0.1,
          },
        );
        for (const cell of expected.cells) {
          const centroid: [number, number] = [
            cell.reduce((sum, p) => sum + p[0], 0) / cell.length,
            cell.reduce((sum, p) => sum + p[1], 0) / cell.length,
          ];
          expect(shadeAt(centroid)).toBe(true);
        }
      }
      const snapshot = JSON.stringify(Array.from(geometry.getAttribute("position").array));
      context.updateLod(30, [130, 140]);
      context.setQuality("light");
      context.updateLod(800, [-40, 100]);
      expect(JSON.stringify(Array.from(geometry.getAttribute("position").array))).toBe(snapshot);
      expect(context.metadata.staticContact.dynamicPasses).toBe(0);
      expect(context.metadata.staticContact.sourceVolumes).toBeGreaterThan(context.houses.length);
    } finally {
      context.dispose();
    }
  });
  it("honours A2 floor ownership and matches asphalt texture coordinates across the main entrance", () => {
    const park = derivePavement(PARK_RENDER_ENTITIES);
    const external = deriveUrbanPavement(park);
    const witness: [number, number] = [146.95, 95.5];
    expect(park.asphaltCells.some((polygon) => pointInPolygon(witness, polygon))).toBe(true);
    expect(external.asphalt.some((polygon) => pointInPolygon(witness, polygon))).toBe(false);
    const context = createUrbanContext({ parkPavement: park });
    try {
      const road = (context.group.getObjectByName("urban-road") as THREE.Mesh).geometry;
      const positions = road.getAttribute("position");
      const uv = road.getAttribute("uv");
      for (let i = 0; i < positions.count; i++) {
        expect(uv.getX(i)).toBeCloseTo(positions.getX(i) / PAVEMENT.grainTile, 4);
        expect(uv.getY(i)).toBeCloseTo(positions.getZ(i) / PAVEMENT.grainTile, 4);
      }
      // Each triangle belongs to a single linear section of the approach.
      for (let i = 0; i < elementCount(road); i += 3) {
        const zs = [0, 1, 2].map((j) => positions.getZ(vertexIndex(road, i + j)));
        for (const seam of [URBAN_REFERENCE.avenueSouth, URBAN_REFERENCE.avenueSouth + 5])
          expect(Math.min(...zs) < seam - 1e-5 && Math.max(...zs) > seam + 1e-5).toBe(false);
      }
    } finally {
      context.dispose();
    }
  });
  it("uses mapped street connections, two continuous circles and separated contextual parcels without replacing the source", () => {
    const before = JSON.stringify(ENTITIES),
      context = createUrbanContext();
    try {
      const road = context.group.getObjectByName("urban-road") as THREE.Mesh;
      const p = road.geometry.getAttribute("position");
      const asphaltAt = (point: [number, number]) => {
        for (let i = 0; i < elementCount(road.geometry); i += 3)
          if (
            pointInPolygon(
              point,
              [0, 1, 2].map((j) => {
                const v = vertexIndex(road.geometry, i + j);
                return [p.getX(v), p.getZ(v)];
              }),
            )
          )
            return true;
        return false;
      };
      for (const x of [50, 80, 110]) {
        expect(asphaltAt([x, 95.81])).toBe(true);
        expect(asphaltAt([x, 102.9])).toBe(true);
        // The north band is angled parking painted on the same asphalt; the
        // kerbs bound the carriageway on both sides.
        expect(asphaltAt([x, 94.5])).toBe(true);
        expect(asphaltAt([x, URBAN_REFERENCE.avenueSection.asphaltNorth - 0.3])).toBe(false);
        expect(asphaltAt([x, URBAN_REFERENCE.avenueSection.asphaltSouth + 0.3])).toBe(false);
      }
      const pavement = deriveUrbanPavement();
      const on = (point: [number, number], cells: [number, number][][]) =>
        cells.some((polygon) => pointInPolygon(point, polygon));
      // Divergent one-way branches leave an unpaved splitter. A continuous
      // public ribbon extended to both nodes used to cover this entire area.
      expect(on([-35, 95.7], pavement.asphalt)).toBe(false);
      expect(on([-35, 95.7], pavement.sidewalks)).toBe(false);
      for (const point of EAST_APPROACH.highway.slice(1, -1)) expect(asphaltAt(point)).toBe(true);
      const graph = deriveUrbanRoads();
      for (const r of graph.filter((road) => road.terminal || road.id === "campeira")) {
        const [a, b] = r.path;
        const south = URBAN_REFERENCE.avenueSouth + 0.5;
        const t = (south - a[1]) / (b[1] - a[1]);
        const mouth: [number, number] = [a[0] + t * (b[0] - a[0]), south];
        expect(on(mouth, pavement.asphalt)).toBe(true);
        expect(on(mouth, pavement.sidewalks)).toBe(false);
      }
      expect(graph.find((r) => r.id === "campeira")!.connects).toContain("tuparendi");
      for (const id of ["musicanto", "fenasoja", "10-de-agosto"]) {
        const r = graph.find((r) => r.id === id)!;
        expect(r.terminal).toBe(true);
        expect(r.connects).toEqual(["benvenuto"]);
        const end = r.path.at(-1)!;
        expect(asphaltAt([end[0], end[1] + 4])).toBe(false);
      }
      const end = graph.find((r) => r.id === "campeira")!.path.at(-1)!;
      expect(graph.find((r) => r.id === "tuparendi")!.path).toContainEqual(end);
      expect(asphaltAt(end)).toBe(true);
      const paintGeometry = (context.group.getObjectByName("urban-paint") as THREE.Mesh).geometry;
      const paint = paintGeometry.getAttribute("position");
      const paintAt = (point: [number, number]) => {
        for (let i = 0; i < elementCount(paintGeometry); i += 3)
          if (
            pointInPolygon(
              point,
              [0, 1, 2].map((j) => {
                const v = vertexIndex(paintGeometry, i + j);
                return [paint.getX(v), paint.getZ(v)];
              }),
            )
          )
            return true;
        return false;
      };
      // The avenue carries only proportional markings: a double centre line
      // (open at side-street mouths), lane dashes and angled bays on the
      // north band. No direction arrow is painted in either carriageway.
      const section = URBAN_REFERENCE.avenueSection;
      for (const side of [-1, 1])
        expect(paintAt([62.36, section.centerLine + side * 0.06])).toBe(true);
      const lanes = [
        (section.parkingSouth + section.centerLine) / 2,
        (section.centerLine + section.asphaltSouth) / 2,
      ];
      for (const z of lanes) {
        let painted = 0;
        const samples = 400;
        for (let i = 0; i < samples; i++) if (paintAt([40 + (i * 30) / samples, z])) painted++;
        // Dashes, not a solid stripe and not an arrow body.
        expect(painted).toBeGreaterThan(samples * 0.2);
        expect(painted).toBeLessThan(samples * 0.5);
        for (const offset of [0.25, 0.6])
          for (let i = 0; i < samples; i += 4)
            expect(paintAt([40 + (i * 30) / samples, z + offset])).toBe(false);
      }
      expect(context.metadata.avenue.paint.arrows).toBe(0);
      expect(context.metadata.avenue.paint.stalls).toBeGreaterThan(80);
      // The public avenue stops at the main gate.
      expect(context.metadata.avenue.endsAtGate).toBeCloseTo(URBAN_REFERENCE.mainGate.x, 0);
      expect(asphaltAt([URBAN_REFERENCE.mainGate.x - 6, section.centerLine])).toBe(true);
      for (const r of [URBAN_REFERENCE.roundabout, URBAN_REFERENCE.secondaryJunction]) {
        expect(asphaltAt(r.center)).toBe(false);
        for (let i = 0; i < 200; i++) {
          const angle = (i * Math.PI) / 100;
          expect(
            asphaltAt([
              r.center[0] + Math.cos(angle) * (r.centerlineRadius + r.roadWidth * 0.4),
              r.center[1] + Math.sin(angle) * (r.centerlineRadius + r.roadWidth * 0.4),
            ]),
          ).toBe(true);
        }
      }
      expect(context.metadata.roundabout.center[0]).toBeLessThan(-45);
      expect(context.metadata.secondaryJunction.center[0]).toBeLessThan(
        context.metadata.roundabout.center[0] - 40,
      );
      expect(context.metadata.avenue).toMatchObject({
        shared: true,
        duplicate: false,
        sourceId: "indumoveis:road:benvenuto",
        southEdge: section.asphaltSouth,
      });
      expect(context.houses.filter((h) => h.cluster === 3)).toHaveLength(7);
      expect(context.houses.filter((h) => h.cluster === 4)).toHaveLength(2);
      expect(new Set(context.houses.map((h) => h.form)).size).toBe(7);
      expect(JSON.stringify(ENTITIES)).toBe(before);
    } finally {
      context.dispose();
    }
  });
});
