// MAP_REBUILD_PARK=1 node_modules/.bin/vitest run src/features/commercial-map/parkSnapshot.test.ts
import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { isDeepStrictEqual } from "node:util";
import { PARK_RENDER_ENTITIES as park } from "./permanentParkLayout";
import { derivePavilionGround } from "./pavilionGround";
import { createPavement, derivePavement } from "./pavement";
import { deriveParkDetails } from "./parkDetails";
import { deriveUrbanPavement } from "./urbanPavement";
import { getRegisteredParkWoodland } from "./parkPlanting";
import { selectParkLotTrees } from "./parkLotPlanting";
import { createUrbanContext } from "./urbanContext";
import { createSurfaceMaterials } from "./surfaceMaterials";
import { Mesh } from "three";
import { readParkSnapshot, parkSnapshot } from "./parkSnapshot";

it("accepts the bundled snapshot and falls back on damaged or outdated data", () => {
  expect(parkSnapshot?.format).toBe(1);
  expect(readParkSnapshot("{")).toBeUndefined();
  expect(readParkSnapshot('{"format":0}')).toBeUndefined();
});

it("reproduces the registered surfaces, final shoulder, lot selection and ordered woodland", () => {
  const root = "src/features/commercial-map/";
  const path = root + "parkSnapshot.generated.json";
  const inputs = createHash("sha256").update(JSON.stringify(park));
  for (const file of [
    "parkDetails",
    "pavilionGround",
    "pavement",
    "parkPlanting",
    "parkLotPlanting",
    "urbanPavement",
    "permanentParkLayout",
    "parkRegistration",
    "parkA2Reference",
    "urbanReference",
    "eastParkWalk",
    "arvoredoLayout",
  ])
    inputs.update(readFileSync(root + file + ".ts"));
  const ground = derivePavilionGround(park);
  const base = derivePavement(park);
  const pavement = createPavement(park, undefined, {
    openSouthEdgesOf: new Set(["indumoveis:road:benvenuto", "indumoveis:road:imigrantes"]),
  });
  try {
    const details = deriveParkDetails(park, ground);
    const woodland = getRegisteredParkWoodland();
    expect(getRegisteredParkWoodland()).toBe(woodland);
    const snapshot = {
      format: 1,
      sha256: inputs.digest("hex"),
      base,
      details,
      woodland,
      urban: deriveUrbanPavement(pavement.topology),
      lotTrees: selectParkLotTrees(pavement.topology, ground, details.concrete),
    };
    const raw = JSON.stringify(snapshot);
    if (process.env.MAP_REBUILD_PARK === "1") writeFileSync(path, raw + "\n");
    const stored = readFileSync(path, "utf8").trim();
    expect(stored === raw, "Regenerate the park snapshot after geometry changes").toBe(true);
    const restored = JSON.parse(stored);
    expect(isDeepStrictEqual(restored, snapshot)).toBe(true);
    const copy = createPavement(park, undefined, {
      topology: restored.base,
      openSouthEdgesOf: new Set(["indumoveis:road:benvenuto", "indumoveis:road:imigrantes"]),
    });
    try {
      expect(isDeepStrictEqual(copy.topology, pavement.topology)).toBe(true);
    } finally {
      copy.resources.forEach((r) => r.dispose());
    }
    if (process.env.MAP_BENCH) {
      const compressed = gzipSync(raw);
      const surfaces = createSurfaceMaterials();
      for (let i = 0; i < 7; i++) {
        const a = performance.now();
        JSON.parse(gunzipSync(compressed).toString());
        const b = performance.now();
        const city = createUrbanContext({
          quality: "detailed",
          sharedSurfaces: surfaces,
          parkPavement: pavement.topology,
        });
        const end = performance.now();
        const hash = createHash("sha256");
        const buffers: Buffer[] = [];
        city.group.traverse((m) => {
          if (m instanceof Mesh) {
            hash.update(m.name + ":" + m.userData.persistentDetailIndices);
            for (const attr of [...Object.values(m.geometry.attributes), m.geometry.index!]) {
              const data = Buffer.from(
                attr.array.buffer,
                attr.array.byteOffset,
                attr.array.byteLength,
              );
              hash.update(data);
              buffers.push(data);
            }
          }
        });
        const data = Buffer.concat(buffers);
        console.log(
          JSON.stringify({
            raw: raw.length,
            gzip: compressed.length,
            read: b - a,
            city: end - b,
            bytes: data.length,
            meshGzip: gzipSync(data).length,
            hash: hash.digest("hex"),
          }),
        );
        city.dispose();
      }
      surfaces.dispose();
    }
  } finally {
    pavement.resources.forEach((r) => r.dispose());
  }
}, 30000);
