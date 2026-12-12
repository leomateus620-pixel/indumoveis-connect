// One fresh browser per A/B side. Alternate MAP_BASE_URL externally, MAP_ARTIFACT_DIR keeps raw trials.
import {
  browser,
  newContext,
  baseURL,
  artifactDir,
  report,
} from "./commercial-map-browser-fixtures.mjs";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const segments = [1, 3, 8, 12, 13, 14].map((n) => ({
  key: "p" + n,
  pavilionNumber: n,
  total: 10,
  sold: 3,
  soldPercent: 30,
}));
const profile = process.env.PROFILE ?? "detailed",
  off = !!process.env.NO_DIAGNOSTICS;
const viewport = process.env.MOBILE ? { width: 390, height: 844 } : { width: 1536, height: 1010 };
const context = await newContext({
  viewport,
  nativeHttpCache: true,
  reducedMotion: true,
  commercialOverview: { segments },
});
const page = await context.newPage();
// Explicit lab override only, to compare context hints on one machine.
if (process.env.MAP_POWER) {
  const hint = process.env.MAP_POWER;
  assert(["default", "low-power", "high-performance"].includes(hint));
  await page.addInitScript((powerPreference) => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, options) {
      return original.call(
        this,
        kind,
        kind === "webgl2" ? { ...options, powerPreference } : options,
      );
    };
  }, hint);
}
const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.setBlockedURLs", {
  urls: ["*://fonts.googleapis.com/*", "*://fonts.gstatic.com/*"],
});
const warnings = [];
page.on("console", (m) => {
  if (m.text().includes("Indumóveis map")) warnings.push(m.text());
});
await page.addInitScript(
  ({ profile, off }) => {
    if (location.protocol !== "http:") return;
    localStorage.setItem("indumoveis:map-quality", profile);
    localStorage.setItem("indumoveis:map-lighting", "natural");
    performance.setResourceTimingBufferSize(1500);
    const s = (window.sample = {
      tasks: [],
      changes: [],
      gestures: [],
      cpu: [],
      gpu: [],
      compile: [],
      intervals: [],
      cadence: [],
      uploads: [],
    });
    const now = () => performance.now();
    new PerformanceObserver((list) => {
      for (const t of list.getEntries()) s.tasks.push([t.startTime, t.duration]);
    }).observe({ type: "longtask", buffered: true });
    let pending, last, lastStamp, previous;
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.buttons !== 1 || !e.isTrusted || pending) return;
        const d = window.__indumoveisMap;
        pending = { event: e.timeStamp, handler: now(), angle: d.azimuth, frame: d.frames };
      },
      true,
    );
    const tick = (stamp) => {
      const d = window.__indumoveisMap;
      const at = now();
      if (!s.svg && document.querySelector(".im-map-svg")) s.svg = at;
      if (d?.frames) {
        if (
          !s.ready &&
          document
            .querySelector(
              '.im-map-stage[data-representation="ready"] canvas[data-map-ready="true"]',
            )
            ?.checkVisibility({ opacityProperty: true })
        )
          s.ready = at;
        if (d.frames !== previous) {
          const key = [d.tier, ...d.buffer, d.landscape.requested, d.landscape.level].join("/");
          if (s.changes.at(-1)?.[1] !== key) s.changes.push([at, key]);
          if (pending && d.frames > pending.frame && Math.abs(d.azimuth - pending.angle) > 0.0001) {
            s.gestures.push([
              pending.event,
              pending.handler - pending.event,
              at - pending.event,
              at,
            ]);
            pending = null;
          }
          if (s.motion && last) {
            s.intervals.push(at - last);
            s.cadence.push(stamp - lastStamp);
          }
          lastStamp = stamp;
          last = s.motion ? at : undefined;
          previous = d.frames;
        }
        if (
          !s.full &&
          d.realism.ready &&
          d.realism.planting &&
          d.realism.woodland &&
          d.landscape.finalAt &&
          d.landscape.level === d.landscape.requested &&
          !d.activeLoops
        ) {
          s.full = at;
          s.fullFrame = d.frames;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    if (off) return;
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: r }) => {
      if (!r.isWebGLRenderer) return;
      const gl = r.getContext(),
        ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"),
        queue = [];
      const render = r.render,
        compile = r.compileAsync;
      const initTexture = r.initTexture;
      r.initTexture = function (texture) {
        const t = now();
        try {
          return initTexture.call(r, texture);
        } finally {
          s.uploads.push([texture.image?.width, texture.image?.height, t, now() - t]);
        }
      };
      r.compileAsync = async function (...args) {
        const t = now();
        try {
          return await compile.apply(r, args);
        } finally {
          s.compile.push([args[0].name, t, now() - t]);
        }
      };
      r.render = function (scene, camera) {
        if (!camera.isPerspectiveCamera || !scene.isScene) return render.call(r, scene, camera);
        if (ext && queue.length) {
          const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
          while (
            queue.length &&
            (disjoint || gl.getQueryParameter(queue[0], gl.QUERY_RESULT_AVAILABLE))
          ) {
            const q = queue.shift();
            if (!disjoint) s.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
            gl.deleteQuery(q);
          }
        }
        const query = s.motion && ext && queue.length < 8 ? gl.createQuery() : null;
        if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        const start = now();
        try {
          return render.call(r, scene, camera);
        } finally {
          if (s.motion) s.cpu.push(now() - start);
          if (query) {
            gl.endQuery(ext.TIME_ELAPSED_EXT);
            queue.push(query);
          }
        }
      };
    });
  },
  { profile, off },
);
try {
  for (const cache of ["cold", "warm"]) {
    const result = { cache, profile, viewport, off, browser: browser.version(), valid: false };
    try {
      await page.goto(baseURL + "/mapa" + (off ? "" : "?mapDiagnostics=1"), {
        waitUntil: "domcontentloaded",
      });
      await page.waitForFunction(() => window.sample.ready, null, { timeout: 15000 });
      const box = await page.locator(".im-map-stage").boundingBox(),
        x = box.x + box.width * 0.53,
        y = box.y + box.height * 0.48;
      async function drag(dx, steps) {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y, { steps });
        await page.mouse.up();
      }
      if (!process.env.IDLE) {
        await drag(35, 2);
        await page.waitForFunction(() => window.sample.gestures.length);
      }
      await page.waitForFunction(() => window.sample.full, null, { timeout: 20000 });
      await page.evaluate(() => {
        window.sample.motion = true;
        window.sample.motionStart = performance.now();
        window.__indumoveisMap.resetSamples();
      });
      await drag(119, Number(process.env.MAP_DRAG_STEPS ?? 72));
      await page.evaluate(() => {
        window.sample.motion = false;
        window.sample.end = performance.now();
      });
      await page.waitForFunction(() => !window.__indumoveisMap.activeLoops);
      Object.assign(
        result,
        await page.evaluate(() => {
          const d = window.__indumoveisMap,
            s = window.sample;
          const resources = performance
            .getEntriesByType("resource")
            .filter((e) => new URL(e.name).origin === location.origin);
          const sum = (a) => a.reduce((n, e) => n + e.transferSize, 0);
          return {
            ...s,
            valid: s.intervals.length > 0 && s.gestures.length > 0,
            renderer: window.__MAP_LAB__.rendererInfo(),
            contexts: window.__MAP_LAB__.contexts(),
            marks: Object.fromEntries(
              performance
                .getEntriesByType("mark")
                .filter((e) => e.name.startsWith("indumoveis"))
                .map((e) => [e.name, e.startTime]),
            ),
            frames: d.frames,
            draw: d.readyAt,
            compileEssential: d.essentialProgramsPreparationMs,
            skyPrepare: d.skyPreparationMs,
            envPrepare: d.environmentPrepareMs,
            terrainPrepare: d.terrainPreparationMs,
            envPeak: d.environmentPeakBytes,
            sky: d.daylight.skyDetail,
            shadows: d.realism.shadows,
            terrain: d.terrain.mapsReady,
            geometry: d.geometries,
            contextPreparation: d.realism.preparationMs,
            workers: window.__MAP_LAB__.workers().events.map((e) => [e.kind, e.atMs]),
            tier: d.tier,
            buffer: d.buffer,
            dpr: d.dpr,
            render: d.renderDurations,
            phases: d.phases,
            textureBytes: d.textureBytes,
            peakEstimate: d.textureBytes - d.landscape.textureBytes + d.landscape.peakTextureBytes,
            programs: d.programs,
            calls: d.drawCalls,
            triangles: d.triangles,
            failures: d.optionalFailures,
            pbr: d.realism.pbr,
            landscape: d.landscape,
            bytes: sum(resources),
            deferred: sum(resources.filter((e) => e.startTime > d.readyAt)),
            requests: resources
              .filter((e) => e.transferSize > 30000)
              .map((e) => [e.name.split("/").at(-1), e.startTime, e.responseEnd, e.transferSize]),
          };
        }),
      );
    } catch (e) {
      result.error = String(e);
      result.warnings = warnings;
      result.state = await page.evaluate(() => [
        window.sample,
        window.__indumoveisMap?.realism.ready,
        window.__indumoveisMap?.landscape,
        document.querySelector(".im-map-stage")?.dataset.representation,
      ]);
    }
    await writeFile(artifactDir + "/" + cache + ".json", JSON.stringify(result));
    console.log(
      cache,
      result.valid,
      result.svg,
      result.draw,
      result.gestures?.[0],
      result.full,
      result.bytes,
      result.error,
    );
    assert(result.valid);
    assert.deepEqual(result.failures, []);
    assert.deepEqual(report.errors, []);
    await page.goto("about:blank");
  }
} finally {
  await browser.close();
}
