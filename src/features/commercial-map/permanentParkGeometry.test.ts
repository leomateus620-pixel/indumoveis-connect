import * as THREE from "three";
import { registeredHallFrame, type ParkVertex } from "./parkHallArchitecture";
import { describe, expect, it, vi } from "vitest";
import { createSurfaceMaterials } from "./surfaceMaterials";
import { DAYLIGHT } from "./daylight";
import { createPermanentPark } from "./permanentPark";
import { createGateFascia } from "./mainGateFacade";
import { MAIN_GATE_PORTAL, PERMANENT_PARK_LANDMARKS } from "./permanentParkLayout";

describe("permanent architectural surface orientation", () => {
  it("keeps both stage roof pitches visible and casting into the PCF depth pass", () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const surfaces = createSurfaceMaterials({ maps: false });
    const park = createPermanentPark(surfaces);
    const material = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
    const sheet = surfaces.materials.paintedSheet;
    // WebGLShadowMap's PCF pass defaults a FrontSide material to BackSide.
    const depth = new THREE.MeshDepthMaterial({ side: sheet.shadowSide ?? THREE.BackSide });
    try {
      const source = park.group.getObjectByName("permanent-park-paintedSheet") as THREE.Mesh;
      // Production context never captures commercial clicks. Borrow only the
      // geometry for a test raycaster with the renderer's normal FrontSide.
      const roof = new THREE.Mesh(source.geometry, material);
      const shadowCaster = new THREE.Mesh(source.geometry, depth);
      const sun = new THREE.Vector3(...DAYLIGHT.sunDirection).normalize();
      expect(sheet.side).toBe(THREE.FrontSide);
      roof.updateMatrixWorld(true);
      const stage = PERMANENT_PARK_LANDMARKS.find((item) => item.sourceId === "B13")!;
      const [x0, z0, x1, z1] = stage.bounds;
      for (const fraction of [0.25, 0.75]) {
        const ray = new THREE.Raycaster(
          new THREE.Vector3((x0 + x1) / 2, 12, z0 + (z1 - z0) * fraction),
          new THREE.Vector3(0, -1, 0),
        );
        const hit = ray.intersectObject(roof)[0];
        expect(hit, `stage roof pitch at fraction ${fraction} must face the sky`).toBeDefined();
        expect(hit!.point.y).toBeGreaterThan(2);
        expect(hit!.face!.normal.y).toBeGreaterThan(0);
        const sunRay = new THREE.Raycaster(
          hit!.point.clone().addScaledVector(sun, 1),
          sun.clone().negate(),
          0.99,
          1.01,
        );
        expect(sunRay.intersectObject(shadowCaster).some((entry) => entry.face!.normal.y > 0)).toBe(
          true,
        );
      }
      expect(source.userData.commercialPickable).toBe(false);
    } finally {
      depth.dispose();
      material.dispose();
      park.dispose();
      surfaces.dispose();
      getContext.mockRestore();
    }
  });

  it("keeps the livestock aisle continuous and the Arena open at both ends", () => {
    const surfaces = createSurfaceMaterials({ maps: false });
    const park = createPermanentPark(surfaces);
    const material = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
    try {
      const mesh = (family: string) => {
        const source = park.group.getObjectByName("permanent-park-" + family) as THREE.Mesh;
        return new THREE.Mesh(source.geometry, material);
      };
      const sheet = mesh("paintedSheet"),
        wall = mesh("paintedWall"),
        steel = mesh("exposedMetal");
      const landmark = (id: string) => PERMANENT_PARK_LANDMARKS.find((item) => item.id === id)!;
      const halls = landmark("pavilhoes-6-10-11");
      for (const neighborId of ["pavilhao-7", "pavilhao-5"]) {
        const shared = halls.polygon.filter((p) =>
          landmark(neighborId).polygon.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.001),
        );
        expect(shared, "the A2 outlines meet along a full edge").toHaveLength(2);
      }
      const frame = registeredHallFrame(halls.polygon);
      const ray = (f: typeof frame, a: ParkVertex, b: ParkVertex) => {
        const start = new THREE.Vector3(...f.world(a)),
          direction = new THREE.Vector3(...f.world(b)).sub(start);
        const distance = direction.length();
        return new THREE.Raycaster(start, direction.normalize(), 0, distance);
      };
      for (const fraction of [0.15, 0.5, 0.845]) {
        const x = frame.width * fraction;
        expect(
          ray(frame, [x, 1.56, -0.5], [x, 1.56, frame.depth + 0.5]).intersectObject(wall),
        ).toHaveLength(0);
        const crest = ray(frame, [x, 8, frame.depth / 2], [x, 0, frame.depth / 2]).intersectObject(
          sheet,
        )[0];
        expect(crest.point.y).toBeGreaterThan(3);
      }
      const arena = registeredHallFrame(landmark("arena").polygon);
      expect(
        ray(
          arena,
          [-0.1, 2.2, arena.depth / 2],
          [arena.width + 0.1, 2.2, arena.depth / 2],
        ).intersectObject(steel),
      ).toHaveLength(0);
      for (const depth of [0.98, arena.depth - 0.98]) {
        const contacts = ray(
          arena,
          [-1, 0.71, depth],
          [arena.width + 1, 0.71, depth],
        ).intersectObject(steel);
        const unique = contacts.filter(
          (v, i) => i === 0 || Math.abs(v.distance - contacts[i - 1].distance) > 0.05,
        );
        expect(unique.length).toBe(9);
      }
      expect(park.group.getObjectByName("permanent-park-paintedSheet")!.castShadow).toBe(true);
      expect(park.group.getObjectByName("permanent-park-glass")!.castShadow).toBe(false);
    } finally {
      material.dispose();
      park.dispose();
      surfaces.dispose();
    }
  });
});

describe("Portão 03 on the avenue", () => {
  it("keeps both A3 corridors and the visual side opening clear below the soffit", () => {
    const surfaces = createSurfaceMaterials({ maps: false });
    const park = createPermanentPark(surfaces);
    try {
      const { canopy, booths } = MAIN_GATE_PORTAL;
      const through = (z: number, y: number) =>
        new THREE.Raycaster(
          new THREE.Vector3(canopy.front - 1, y, z),
          new THREE.Vector3(1, 0, 0),
          0,
          canopy.back - canopy.front + 2,
        ).intersectObject(park.gatePick);
      for (const center of [95.8, 100.7])
        for (const offset of [-0.76, 0, 0.76])
          for (const height of [0.18, 1.2, 2.12])
            expect(through(center + offset, height)).toHaveLength(0);
      expect(through((booths[2].right + canopy.right) / 2, 1.1)).toHaveLength(0);
      for (const booth of booths)
        expect(through((booth.left + booth.right) / 2, 1.4).length).toBeGreaterThan(0);
      const hit = through((canopy.left + canopy.right) / 2, 2.48)[0];
      expect(hit.face!.normal.x).toBeLessThan(-0.8);
      expect(hit.object.userData.entityId).toBe(MAIN_GATE_PORTAL.owner);
      const fascia = park.group.getObjectByName("portao-03-front-fascia") as THREE.Mesh;
      expect(fascia.geometry.getAttribute("uv").getX(0)).toBe(0);
      expect(fascia.geometry.getAttribute("uv").getX(1)).toBe(1);
      expect(fascia.geometry.getAttribute("normal").getY(0)).toBeGreaterThan(0);
    } finally {
      park.dispose();
      surfaces.dispose();
    }
  });

  it("loads only the 2027 print and ignores a late decode after an edition switch", () => {
    const changes = vi.fn();
    const fascia = createGateFascia(changes);
    const pending: { texture: THREE.Texture; finish: () => void }[] = [];
    const loader = vi
      .spyOn(THREE.TextureLoader.prototype, "load")
      .mockImplementation((_url, done) => {
        const texture = new THREE.Texture(new Image(1280, 64));
        pending.push({ texture, finish: () => done?.(texture) });
        return texture;
      });
    try {
      fascia.setEdition(2026);
      expect(loader).not.toHaveBeenCalled();
      fascia.setEdition(2027);
      fascia.setEdition(2027);
      expect(loader).toHaveBeenCalledTimes(1);
      const disposeOld = vi.spyOn(pending[0].texture, "dispose");
      fascia.setEdition(2028);
      pending[0].finish();
      expect(disposeOld).toHaveBeenCalledOnce();
      expect(fascia.mesh.material.map).toBe(null);
      fascia.setEdition(2027);
      pending[1].finish();
      expect(fascia.mesh.material.map).toBe(pending[1].texture);
      expect(pending[1].texture.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(fascia.mesh.material.side).toBe(THREE.FrontSide);
      const disposeLoaded = vi.spyOn(pending[1].texture, "dispose");
      fascia.dispose();
      expect(disposeLoaded).toHaveBeenCalledOnce();
      expect(changes.mock.calls.flat().reduce((sum, n) => sum + n, 0)).toBe(0);
    } finally {
      loader.mockRestore();
    }
  });
});
