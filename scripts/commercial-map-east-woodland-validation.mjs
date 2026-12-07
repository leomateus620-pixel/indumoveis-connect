// Run once per frozen production build with MAP_BASE_URL and MAP_ARTIFACT_DIR.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  artifactDir,
  baseURL,
  browser,
  newContext,
  report,
} from "./commercial-map-browser-fixtures.mjs";

const viewport = { width: 1439, height: 860 };
const arena = { position: [381.06, 66.4, -6.48], target: [53.66, 47.05] };
const top = { position: [196.6, 139.4, 63.252], target: [196.6, 62.85] };
const promenade = { position: [178.8, 29, 119], target: [167.4, 85.6] };
const snapshots = [];

async function pose(page, view) {
  await page.evaluate(
    ({ position, target }) => window.__indumoveisMap.setReferencePose(position, target),
    view,
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

function traverse(page, motion) {
  return page.evaluate(
    async ({ arena, motion }) => {
      const d = window.__indumoveisMap;
      const target = motion === "orbit" ? arena.target : [200, 62];
      const x = arena.position[0] - arena.target[0];
      const z = arena.position[2] - arena.target[1];
      const azimuth = Math.atan2(x, z);
      const radius = motion === "orbit" ? Math.hypot(x, z) : 118;
      const height = motion === "orbit" ? arena.position[1] : 54;
      const intervals = [];
      const draws = [];
      let previousTime;
      let previousFrame = d.frames;
      await new Promise((resolve) => {
        let start;
        function tick(now) {
          start ??= now;
          if (d.frames !== previousFrame) {
            if (previousTime !== undefined) intervals.push(now - previousTime);
            previousTime = now;
            previousFrame = d.frames;
            draws.push(d.drawCalls);
          }
          const progress = Math.min(1, (now - start) / 2400);
          const cycle = Math.sin(progress * Math.PI);
          const angle = azimuth + (motion === "orbit" ? 0.48 * cycle : 0);
          const zoom = motion === "zoom" ? 1 - 0.54 * cycle : 1;
          d.setReferencePose(
            [
              target[0] + Math.sin(angle) * radius * zoom,
              height * zoom,
              target[1] + Math.cos(angle) * radius * zoom,
            ],
            target,
          );
          if (progress < 1) requestAnimationFrame(tick);
          else requestAnimationFrame(resolve);
        }
        requestAnimationFrame(tick);
      });
      const percentile = (values, p) =>
        values.sort((a, b) => a - b)[Math.ceil(p * values.length) - 1];
      return {
        samples: intervals.length,
        frameP50Ms: percentile(intervals, 0.5),
        frameP95Ms: percentile(intervals, 0.95),
        drawsP50: percentile(draws, 0.5),
        drawsMax: Math.max(...draws),
      };
    },
    { arena, motion },
  );
}

try {
  for (const profile of ["light", "balanced", "detailed"]) {
    for (let run = 1; run <= 3; run++) {
      const context = await newContext({ viewport, reducedMotion: true });
      try {
        await context.addInitScript(
          ({ origin, profile }) => {
            if (location.origin !== origin) return;
            localStorage.setItem("indumoveis:map-quality", profile);
            localStorage.setItem("indumoveis:map-lighting", "warm");
          },
          { origin: new URL(baseURL).origin, profile },
        );
        const page = await context.newPage();
        await page.goto(baseURL + "/mapa?mapDiagnostics=1", { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.__indumoveisMap?.readyAt);
        const stage = page.locator(".im-map-stage");
        const box = await stage.boundingBox();
        const before = await page.evaluate(() => window.__indumoveisMap.azimuth);
        await page.mouse.move(box.x + box.width * 0.68, box.y + box.height * 0.52);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.68 + 28, box.y + box.height * 0.52, {
          steps: 4,
        });
        await page.mouse.up();
        await page.waitForFunction(
          (initial) => Math.abs(window.__indumoveisMap.azimuth - initial) > 0.001,
          before,
        );
        await page.getByRole("button", { name: "Tela cheia", exact: true }).click();
        await page.waitForFunction(
          () => {
            const d = window.__indumoveisMap;
            return d?.realism.ready && d.realism.woodland?.totalTrees && d.landscape.finalAt;
          },
          null,
          { timeout: 90000 },
        );
        await pose(page, arena);
        const stable = await page.evaluate(() => {
          const d = window.__indumoveisMap;
          return {
            readyMs: d.readyAt,
            renderer: window.__MAP_LAB__.rendererInfo().unmaskedRenderer,
            buffer: [...d.buffer],
            quality: d.tier,
            pose: { position: [...d.position], target: [...d.target] },
            woodland: d.realism.woodland.totalTrees,
            woodlandDraws: d.realism.woodland.maximumVisibleDraws,
            arenaDraws: d.drawCalls,
            arenaTriangles: d.triangles,
            failures: [...d.optionalFailures],
          };
        });
        assert.equal(stable.quality, profile);
        assert.deepEqual(stable.failures, []);
        const orbit = await traverse(page, "orbit");
        const zoom = await traverse(page, "zoom");
        assert(orbit.samples > 5 && zoom.samples > 5);
        snapshots.push({ profile, run, ...stable, orbit, zoom });
        console.log(profile, run, Math.round(stable.readyMs), orbit.frameP95Ms, zoom.frameP95Ms);
        if (run === 1 && profile !== "balanced") {
          await pose(page, arena);
          await stage.screenshot({ path: path.join(artifactDir, `arena-${profile}.png`) });
          await pose(page, top);
          await stage.screenshot({ path: path.join(artifactDir, `top-${profile}.png`) });
          if (profile === "detailed") {
            await pose(page, promenade);
            await stage.screenshot({ path: path.join(artifactDir, "promenade.png") });
            const audit = await page.evaluate(() => {
              const { realism } = window.__indumoveisMap;
              return {
                woodland: realism.woodland.auditedTrees,
                planting: realism.planting?.auditedTrees,
              };
            });
            await writeFile(
              path.join(artifactDir, "planting.json"),
              JSON.stringify(audit, null, 2),
            );
          }
        }
      } finally {
        await context.close();
      }
    }
  }
  assert.deepEqual(report.errors, []);
  await writeFile(
    path.join(artifactDir, "performance.json"),
    JSON.stringify({ conditions: report.conditions, samples: snapshots }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
