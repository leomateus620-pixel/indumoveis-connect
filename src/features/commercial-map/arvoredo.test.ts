import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import preview from "../../../scripts/park-walking-preview/extended-network.json";
import { createArvoredo } from "./arvoredo";
import { ARVOREDO, ARVOREDO_ID } from "./arvoredoLayout";
import { ENTITIES, type Point } from "./data/territory";
import { pointInPolygon } from "./geometry";
import { PAVEMENT, createPavement } from "./pavement";
import { PARK_RENDER_ENTITIES } from "./permanentParkLayout";
import { referenceMetresToScene } from "./urbanReference";

describe("Arvoredo construction on the registered park", () => {
  it("keeps the source area and assigns distinct walking surfaces at the apron and ramp", () => {
    const walk = ENTITIES.find(({ id }) => id === ARVOREDO_ID)!;
    expect(walk.declaredAreaM2).toBeUndefined();
    expect(PARK_RENDER_ENTITIES.find(({ id }) => id === ARVOREDO_ID)?.polygon).toEqual(
      walk.polygon,
    );
    const pavement = createPavement(PARK_RENDER_ENTITIES);
    try {
      const [start, end] = ARVOREDO.ramp;
      const model = pavement.group.getObjectByName("indumoveis-arvoredo-pavement")!;
      const yAt = (x: number, z: number) =>
        new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0))
          .intersectObject(model)
          .at(0)?.point.y;
      expect(yAt(ARVOREDO.front - 0.002, (start + end) / 2)).toBeCloseTo(
        PAVEMENT.asphaltElevation,
        2,
      );
      expect(yAt(ARVOREDO.front - 0.002, start - 0.5)).toBeCloseTo(ARVOREDO.floor, 3);
      expect(yAt(ARVOREDO.front + 0.09, 30.4)).toBeCloseTo(PAVEMENT.asphaltElevation, 2);
      expect(pavement.topology.asphaltCells.some((p) => pointInPolygon([64, 32], p))).toBe(false);
    } finally {
      pavement.resources.forEach((resource) => resource.dispose());
    }
  });

  it("keeps the aisle and existing preview routes clear and decoration out of selection", () => {
    const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const model = createArvoredo();
    context.mockRestore();
    try {
      const obstacles: THREE.Mesh[] = [];
      model.group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        expect(object.userData.entityId).toBeUndefined();
        expect(object.raycast).not.toBe(THREE.Mesh.prototype.raycast);
        if (["arvoredo-earth", "arvoredo-built", "arvoredo-trunk"].includes(object.name))
          obstacles.push(new THREE.Mesh(object.geometry, object.material));
      });
      const route = preview.edges.flatMap(({ path }) => {
        const points = path.map((point) => referenceMetresToScene(point as Point));
        return points.slice(1).flatMap((b, i) => {
          const a = points[i];
          return [a, b].some(([x, z]) => x >= 54 && x <= 70.2 && z >= 23.5 && z <= 52)
            ? [[a, b] as [Point, Point]]
            : [];
        });
      });
      expect(route.length).toBeGreaterThan(20);
      const middle = (ARVOREDO.aisle[0] + ARVOREDO.aisle[1]) / 2;
      for (const [a, b] of [
        ...route,
        [
          [middle, 27.8],
          [middle, 50.98],
        ] as [Point, Point],
      ]) {
        for (const height of [0.28, 0.75, 1.24]) {
          const direction = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]);
          const ray = new THREE.Raycaster(
            new THREE.Vector3(a[0], height, a[1]),
            direction.clone().normalize(),
            0,
            direction.length(),
          );
          expect(ray.intersectObjects(obstacles), `${a} / ${b} @ ${height}`).toHaveLength(0);
        }
      }
      const detail = model.group.getObjectByName("arvoredo-close-relief")!;
      model.updateLod(80, [62, 38], "light");
      expect(detail.visible).toBe(false);
      expect(model.group.getObjectByName("arvoredo-canopy")?.visible).toBe(true);
      model.updateLod(10, [62, 38], "detailed");
      expect(detail.visible).toBe(true);
    } finally {
      model.dispose();
    }
  });
});
