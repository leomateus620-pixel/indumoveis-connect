// Separate from timing runs. Native canvas, fixed lens, no motion or UI changes in production.
import {
  browser,
  newContext,
  report,
  baseURL,
  artifactDir,
} from "./commercial-map-browser-fixtures.mjs";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const poses = {
  avenida: [
    [137, 10, 90],
    [80, 85],
  ],
  pavilhoes: [
    [212, 32, 69],
    [77, 65],
  ],
  divisa: [
    [-46, 215, 95],
    [-46, 94],
  ],
  arena: [
    [-292, 112, -42],
    [66, 23],
  ],
  brasil: [
    [69, 13, 11.5],
    [62, 36],
  ],
  p3: [
    [126.3874, 9, 54.4818],
    [123.3874, 78.4818],
  ],
  corredor: [
    [93, 6, 57],
    [128, 66],
  ],
  portico: [
    [70.6, 1.78, 44.3],
    [62, 1.85, 43.2],
  ],
  banco: [
    [70.2, 1.7, 32.5],
    [59.5, 1.68, 30.2],
  ],
};
try {
  const context = await newContext({
    viewport: { width: 1536, height: 1010 },
    reducedMotion: true,
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem("indumoveis:map-quality", "detailed");
    localStorage.setItem("indumoveis:map-lighting", "natural");
    // Same street inspection mechanism as the Arvoredo study. Clone the lens, never move the navigation anchor.
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: r }) => {
      if (!r.isWebGLRenderer) return;
      const draw = r.render;
      r.render = function (scene, camera) {
        if (
          camera.isPerspectiveCamera &&
          scene.getObjectByName("indumoveis-permanent-park-context")
        ) {
          window.street = (p, t) => {
            const c = camera.clone();
            c.position.set(...p);
            c.lookAt(...t);
            draw.call(r, scene, c);
          };
          window.isolate = (layer) => {
            const seen = new Set(),
              undo = [];
            scene.traverse((o) => {
              if (
                !o.material?.isMeshStandardMaterial ||
                (layer !== "shadow" && seen.has(o.material))
              )
                return;
              const m = o.material;
              seen.add(m);
              if (layer === "shadow") {
                const v = o.receiveShadow;
                o.receiveShadow = false;
                undo.push(() => (o.receiveShadow = v));
                return;
              }
              if (typeof layer === "number") {
                for (const t of [m.map, m.normalMap, m.roughnessMap])
                  if (t && !seen.has(t)) {
                    seen.add(t);
                    const v = t.anisotropy;
                    t.anisotropy = layer;
                    t.needsUpdate = true;
                    undo.push(() => {
                      t.anisotropy = v;
                      t.needsUpdate = true;
                    });
                  }
                return;
              }
              const v = m[layer];
              m[layer] = null;
              m.needsUpdate = true;
              undo.push(() => {
                m[layer] = v;
                m.needsUpdate = true;
              });
            });
            draw.call(r, scene, camera);
            undo.forEach((f) => f());
          };
          window.surfaceAudit = () => {
            const data = {};
            scene.traverse((o) => {
              const m = o.material;
              if (!m?.isMeshStandardMaterial || data[m.name]) return;
              data[m.name] = [
                m.map?.image.width,
                m.normalMap?.image.width,
                m.envMapIntensity,
                m.roughness,
                m.customProgramCacheKey(),
              ];
            });
            return data;
          };
        }
        return draw.call(r, scene, camera);
      };
    });
  });
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("net::")) console.log(m.text().slice(0, 500));
  });
  await page.goto(baseURL + "/mapa?mapDiagnostics=1");
  await page.waitForFunction(
    () =>
      window.__indumoveisMap?.realism.ready &&
      window.__indumoveisMap.landscape.finalAt &&
      !window.__indumoveisMap.activeLoops,
  );
  const canvas = page.locator("canvas[data-map-ready=true]");
  const info = await page.evaluate(() => ({
    gpu: window.__MAP_LAB__.rendererInfo(),
    materials: window.surfaceAudit(),
    marks: performance
      .getEntriesByType("mark")
      .filter((m) => m.name.startsWith("indumoveis"))
      .map((m) => [m.name, m.startTime]),
  }));
  console.log(info.gpu, info.marks);
  info.views = {};
  for (const [key, [position, target]] of Object.entries(poses)) {
    if (target.length === 2 || key === "portico") {
      await page.evaluate(
        ([p, t]) => window.__indumoveisMap.setReferencePose(p, t),
        target.length === 2
          ? [position, target]
          : [
              [74, 5.7, 37],
              [61, 38],
            ],
      );
      await page.waitForFunction(() => !window.__indumoveisMap.activeLoops);
    }
    const current = await page.evaluate(() => {
      const d = window.__indumoveisMap;
      return {
        position: d.position,
        target: d.target,
        buffer: d.buffer,
        tier: d.tier,
        triangles: d.triangles,
        calls: d.drawCalls,
        failures: d.optionalFailures,
      };
    });
    if (target.length === 3)
      await page.evaluate(([p, t]) => window.street(p, t), [position, target]);
    info.views[key] = { position, target, stage: current };
    await canvas.screenshot({ path: artifactDir + "/" + key + ".png" });
    if (process.env.SWEEP && ["avenida", "p3"].includes(key)) {
      await page.screencast.start({
        path: artifactDir + "/" + key + ".webm",
        size: { width: 1536, height: 1010 },
      });
      await page.evaluate(
        async ([p, t]) => {
          const d = window.__indumoveisMap;
          const radius = Math.hypot(p[0] - t[0], p[2] - t[1]),
            angle = Math.atan2(p[0] - t[0], p[2] - t[1]);
          await new Promise((done) => {
            let start;
            function step(now) {
              start ??= now;
              const u = Math.min(1, (now - start) / 4500);
              const a = angle + 0.095 * (1 - Math.cos(Math.PI * u * 2));
              d.setReferencePose(
                [t[0] + radius * Math.sin(a), p[1], t[1] + radius * Math.cos(a)],
                t,
              );
              if (u < 1) requestAnimationFrame(step);
              else requestAnimationFrame(() => requestAnimationFrame(done));
            }
            requestAnimationFrame(step);
          });
        },
        [position, target],
      );
      await page.screencast.stop();
    }
    if (process.env.ABLATE && ["p3", "avenida"].includes(key)) {
      for (const layer of ["map", "normalMap", "roughnessMap", "shadow", "envMap", 2, 4, 8]) {
        await page.evaluate((l) => window.isolate(l), layer);
        await canvas.screenshot({ path: artifactDir + "/" + key + "-" + layer + ".png" });
      }
    }
    console.log(key, current.position, current.buffer, current.failures);
  }
  await writeFile(artifactDir + "/poses.json", JSON.stringify(info, null, 2));
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
}
