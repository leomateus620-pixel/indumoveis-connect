// Standalone cold-worker alternative. No worker or dependency from this script ships with the map.
import { build } from "vite";
import { resolve } from "node:path";
import { writeFile, readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { browser, artifactDir } from "./commercial-map-browser-fixtures.mjs";

const root = resolve("src/features/commercial-map");
const moduleId = resolve(root, "worker-lab-only.js");
const entry = `
import { TextureLoader, Texture } from "three";
import { PARK_RENDER_ENTITIES as park } from "./permanentParkLayout";
import { derivePavilionGround } from "./pavilionGround";
import { createPavement, derivePavement } from "./pavement";
import { deriveParkDetails } from "./parkDetails";
import { deriveUrbanPavement } from "./urbanPavement";
import { getRegisteredParkWoodland } from "./parkPlanting";
import { selectParkLotTrees } from "./parkLotPlanting";
import { createUrbanContext } from "./urbanContext";
import { createSurfaceMaterials } from "./surfaceMaterials";
// The gravel image plays no part in computing the final shoulder polygons.
TextureLoader.prototype.load = () => new Texture();
const times={};
function time(key,fn){const t=performance.now();const result=fn();times[key]=performance.now()-t;return result}
const base=time("base",()=>derivePavement(park));
const pavement=createPavement(park,undefined,{topology:base,openSouthEdgesOf:new Set(["indumoveis:road:benvenuto","indumoveis:road:imigrantes"])});
const ground=derivePavilionGround(park);
const details=time("details",()=>deriveParkDetails(park,ground));
const woodland=time("woodland",()=>getRegisteredParkWoodland());
time("cached",()=>getRegisteredParkWoodland());
const urban=time("urbanPavement",()=>deriveUrbanPavement(pavement.topology));
const lotTrees=time("lots",()=>selectParkLotTrees(pavement.topology,ground,details.concrete));
const geometry={base,details,woodland,urban,lotTrees};
postMessage({geometry,times});
const surfaces=createSurfaceMaterials();
const city=time("city",()=>createUrbanContext({quality:"detailed",sharedSurfaces:surfaces,parkPavement:pavement.topology,pavement:urban}));
const buffers=[];
city.group.traverse(m=>{
 if(!m.isMesh)return;
 for(const attr of [...Object.values(m.geometry.attributes),m.geometry.index])buffers.push(attr.array.buffer);
});
postMessage({buffers,times},buffers);
city.dispose();surfaces.dispose();pavement.resources.forEach(r=>r.dispose());
`;
try {
  const built = await build({
    configFile: false,
    logLevel: "error",
    publicDir: false,
    plugins: [
      {
        name: "worker-bench",
        resolveId(id) {
          if (id === moduleId) return id;
        },
        load(id) {
          if (id === moduleId) return entry;
        },
      },
    ],
    build: {
      write: false,
      target: "es2022",
      lib: { entry: moduleId, name: "MapLab", formats: ["iife"] },
    },
  });
  const code = [built].flat()[0].output.find((o) => o.type === "chunk").code;
  const json = await readFile(root + "/parkSnapshot.generated.json", "utf8");
  const p = await browser.newPage();
  const samples = await p.evaluate(
    async ([code, json]) => {
      const series = [];
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      const { format, sha256, ...source } = JSON.parse(json);
      for (let i = 0; i < 5; i++) {
        const start = performance.now();
        const snapshot = JSON.parse(json);
        const decode = performance.now() - start;
        const t = performance.now();
        const worker = new Worker(url);
        try {
          series.push(
            await new Promise((resolve, reject) => {
              const result = { decode };
              worker.onerror = (e) => reject(Error(e.message));
              worker.onmessage = ({ data }) => {
                if (data.geometry) {
                  result.geometryMs = performance.now() - t;
                  result.exact = JSON.stringify(source) === JSON.stringify(data.geometry);
                  result.maxDelta = 0;
                  result.nonNumeric = 0;
                  function compare(a, b, path) {
                    if (a === b) return;
                    if (typeof a === "number" && typeof b === "number") {
                      const diff = Math.abs(a - b);
                      if (diff > result.maxDelta) {
                        result.maxDelta = diff;
                        result.maxPath = path;
                      }
                    } else if (a && b && typeof a === "object" && typeof b === "object") {
                      const keys = Object.keys(a);
                      if (keys.join("|") !== Object.keys(b).join("|")) {
                        result.nonNumeric++;
                        result.example ??= path;
                      }
                      for (const key of keys) compare(a[key], b[key], path + "." + key);
                    } else {
                      result.nonNumeric++;
                      result.example ??= path;
                    }
                  }
                  compare(source, data.geometry, "park");
                  result.matches = result.maxDelta < 1e-9 && !result.nonNumeric;
                } else {
                  result.totalMs = performance.now() - t;
                  result.buffers = data.buffers.reduce((n, a) => n + a.byteLength, 0);
                  result.times = data.times;
                  resolve(result);
                }
              };
            }),
          );
        } finally {
          worker.terminate();
        }
        if (!snapshot.base) throw Error("snapshot");
      }
      URL.revokeObjectURL(url);
      return series;
    },
    [code, json],
  );
  const output = {
    workerBytes: Buffer.byteLength(code),
    workerGzip: gzipSync(code).length,
    samples,
  };
  console.log(output);
  await writeFile(artifactDir + "/worker.json", JSON.stringify(output, null, 2));
  assert(samples.every((s) => s.matches && s.buffers === 4315770));
} finally {
  await browser.close();
}
