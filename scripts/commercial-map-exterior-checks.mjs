import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { lab } from "./mapa-vendas-fixtures.mjs";
import { browser, baseURL, artifactDir, report } from "./commercial-map-browser-fixtures.mjs";
const segments = [1, 3, 8, 12, 13, 14].map((n) => ({
  key: "p" + n,
  pavilionNumber: n,
  total: 10,
  sold: 3,
  soldPercent: 30,
}));
const results = {};
const button = (p, name) => p.getByRole("button", { name, exact: true });
const display = (p) => button(p, "Visualização e camadas").click();
const quality = (p, v) => p.getByLabel("Qualidade gráfica").selectOption(v);
const ready = async (p) => {
  await p
    .locator('.im-map-stage[data-representation="ready"] canvas[data-map-ready="true"]')
    .waitFor();
  await p.waitForFunction(
    () =>
      window.__indumoveisMap.realism.ready &&
      window.__indumoveisMap.landscape.finalAt &&
      !window.__indumoveisMap.activeLoops,
  );
};
async function choose(p, s) {
  await button(p, "Buscar lote, pavilhão, via ou estrutura").click();
  await p.getByRole("textbox", { name: "Lote, pavilhão, via ou estrutura" }).fill(s);
  const r = p
    .locator(".im-map-result")
    .filter({ has: p.locator("strong", { hasText: new RegExp("^" + s + "(?![0-9])", "i") }) })
    .first();
  const match = await r.innerText();
  await r.click();
  return match;
}
async function check(name, run, options = {}, params = "") {
  if (process.env.CASES && !process.env.CASES.split(",").includes(name)) return;
  const { ctx, p } = await lab({
    reducedMotion: true,
    commercialOverview: { segments },
    ...options,
  });
  const warnings = [],
    widths = [];
  results[name] = { warnings, widths };
  try {
    p.setDefaultTimeout(10000);
    p.on("console", (m) => {
      if (m.text().includes("Indumóveis map")) warnings.push(m.text());
    });
    p.on("request", (r) => {
      if (r.url().includes(".ktx2")) widths.push(r.url().split("/").at(-1));
    });
    if (name === "promotion-failure") await p.route("**/surfaces-1024-*.ktx2*", (r) => r.abort());
    if (name === "delay")
      await p.route("**/*.ktx2*", async (r) => {
        await new Promise((done) => setTimeout(done, 1200));
        await r.continue();
      });
    await p.addInitScript((tier) => {
      localStorage.setItem("indumoveis:map-quality", tier);
      window.__THREE_DEVTOOLS__ = new EventTarget();
      window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: r }) => {
        if (!r.isWebGLRenderer) return;
        const render = r.render;
        r.render = function (scene, cam) {
          if (cam.isPerspectiveCamera && scene.isScene)
            window.bound = () => {
              const materials = {};
              scene.traverse((o) => {
                const m = o.material;
                if (!["indumoveis-paintedSheet", "urban-roof", "urban-wall"].includes(m?.name))
                  return;
                materials[m.name] = [m.map, m.normalMap, m.roughnessMap, m.aoMap].map(
                  (t) => t?.image?.width ?? null,
                );
                materials[m.name].push(m.envMap !== null, m.customProgramCacheKey());
              });
              return materials;
            };
          return render.call(r, scene, cam);
        };
      });
    }, options.quality ?? "detailed");
    await p.goto(baseURL + "/mapa?mapDiagnostics=1" + params, { waitUntil: "domcontentloaded" });
    if (!options.noWebGL && name !== "delay") await ready(p);
    await run(p, results[name]);
    console.log("OK", name);
  } catch (e) {
    results[name].error = String(e).slice(0, 600);
    console.error("FAIL", name, results[name].error);
    await p.screenshot({ path: artifactDir + "/" + name + "-error.png" }).catch(() => {});
  } finally {
    await ctx.close();
    await writeFile(
      artifactDir + "/checks.json",
      JSON.stringify({ ...results, errors: report.errors }, null, 2),
    );
  }
}
const state = (p) =>
  p.evaluate(() => {
    const d = window.__indumoveisMap;
    return {
      tier: d.tier,
      buffer: d.buffer,
      dpr: d.dpr,
      ctx: window.__MAP_LAB__.contexts(),
      position: d.position,
      texture: d.textureBytes,
      frames: d.frames,
      level: d.landscape.level,
      shadows: d.realism.shadows,
      failures: d.optionalFailures,
      pbr: d.realism.pbr,
      terrain: d.terrain.mapsReady,
      materials: window.bound(),
      light: d.daylight.mode,
      full: d.phases?.fullDraw,
    };
  });
async function drag(p) {
  const box = await p.locator(".im-map-stage").boundingBox();
  const az = await p.evaluate(() => window.__indumoveisMap.azimuth);
  const x = box.x + box.width * 0.55,
    y = box.y + box.height * 0.55;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 45, y, { steps: 7 });
  await p.mouse.up();
  await p.waitForFunction((a) => Math.abs(window.__indumoveisMap.azimuth - a) > 0.001, az);
}
const baseline = process.env.MAP_LANDSCAPE_PHASE === "before";
try {
  await check("session", async (p, r) => {
    const canvas = p.locator("canvas[data-map-ready=true]");
    await canvas.screenshot({ path: artifactDir + "/comercial.png" });
    const b = await canvas.boundingBox();
    r.pick = await p.evaluate(() => {
      const d = window.__indumoveisMap,
        id = "indumoveis:external:lot:36";
      const { x, y } = d.project(id, 0);
      return {
        x: Math.round(x),
        y: Math.round(y),
        selected: d.pickAt(Math.round(x), Math.round(y)),
      };
    });
    await p.mouse.click(b.x + r.pick.x, b.y + r.pick.y);
    await p.getByRole("heading", { name: "Lote 36", exact: true }).waitFor({ timeout: 2000 });
    await p.keyboard.press("Escape");
    r.search = await choose(p, "Pavilhão 3");
    await button(p, "Acesso Interno").waitFor();
    await ready(p);
    const initial = await p.evaluate(() => window.__indumoveisMap.instance);
    r.park = await state(p);
    r.cycles = [];
    for (let i = 0; i < 10; i++) {
      await button(p, "Acesso Interno").click();
      await button(p, "Planta").click();
      await p.locator('[data-environment="142"]').waitFor();
      const t = await p.evaluate(() => performance.now());
      await p.goBack({ waitUntil: "commit" });
      await ready(p);
      const cycle = await p.evaluate(
        ([id, t]) => {
          const d = window.__indumoveisMap;
          return {
            ms: performance.now() - t,
            same: d.instance === id,
            ctx: window.__MAP_LAB__.contexts(),
            position: d.position,
            texture: d.textureBytes,
          };
        },
        [initial, t],
      );
      r.cycles.push(cycle);
      assert(cycle.same && cycle.ctx.active === 1);
      assert(Math.hypot(...cycle.position.map((n, j) => n - r.park.position[j])) < 0.01);
    }
    assert.equal(new Set(r.cycles.map((x) => x.texture)).size, 1);
  });
  await check(
    "promotion",
    async (p, r) => {
      r.initial = await state(p);
      await display(p);
      for (const v of ["detailed", "light", "balanced", "detailed"]) await quality(p, v);
      await p.getByLabel("Iluminação").selectOption("warm");
      await p.waitForTimeout(1400);
      r.final = await state(p);
      if (!baseline) {
        for (const m of ["urban-roof", "urban-wall", "indumoveis-paintedSheet"])
          assert.deepEqual(r.final.materials[m].slice(0, 4), [1024, 1024, 1024, 1024]);
        assert.equal(r.widths.filter((s) => s.includes("1024")).length, 3);
      }
      await p.getByLabel("Iluminação").selectOption("natural");
      await p.keyboard.press("Escape");
      await drag(p);
    },
    { quality: "auto" },
  );
  await check(
    "motion",
    async (p, r) => {
      const canvas = p.locator("canvas[data-map-ready=true]");
      await display(p);
      const labels = p.getByLabel("Números dos lotes"),
        progress = p.getByLabel("Ocupação dos pavilhões");
      await labels.uncheck();
      await progress.uncheck();
      await p.keyboard.press("Escape");
      await ready(p);
      await canvas.screenshot({ path: artifactDir + "/sem-legenda.png" });
      await display(p);
      await labels.check();
      await progress.check();
      await p.keyboard.press("Escape");
      await p.evaluate(() => window.__indumoveisMap.setReferencePose([137, 10, 90], [80, 85]));
      await ready(p);
      const clip = await canvas.boundingBox();
      const x = clip.x + clip.width * 0.5,
        y = clip.y + clip.height * 0.48;
      await p.mouse.move(x, y);
      await p.mouse.down();
      const sweep = p.mouse.move(x + 30, y, { steps: 40 });
      await p.waitForTimeout(300);
      await p.screenshot({ path: artifactDir + "/movimento.png", clip });
      await sweep;
      await p.mouse.up();
      const elapsed = () => p.evaluate(() => performance.now()),
        start = await elapsed();
      r.rest = [];
      for (const ms of [100, 300, 1000]) {
        await p.waitForTimeout(Math.max(0, ms - ((await elapsed()) - start)));
        const actual = (await elapsed()) - start;
        await p.screenshot({ path: artifactDir + "/repouso-" + ms + ".png", clip });
        r.rest.push({
          ms,
          actual,
          finished: (await elapsed()) - start,
          buffer: await p.evaluate(() => window.__indumoveisMap.buffer),
        });
      }
      await button(p, "Tela cheia").click();
      await button(p, "Sair da tela cheia").click();
      await ready(p);
      await drag(p);
      r.state = await state(p);
    },
    { viewport: { width: 1536, height: 1010 } },
  );
  if (!baseline)
    await check("lifecycle", async (p, r) => {
      // A frozen headless page can remain "visible" in Chromium. Inject only
      // the visibility signal in this separate test, leaving the rAF clock live.
      r.simulatedVisibility = true;
      const previous = await p.evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
        return window.__indumoveisMap.frames;
      });
      await p.setViewportSize({ width: 1376, height: 776 });
      await p.waitForTimeout(450);
      r.hiddenFrames = (await p.evaluate(() => window.__indumoveisMap.frames)) - previous;
      assert.equal(r.hiddenFrames, 0);
      await p.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await drag(p);
      await ready(p);
      r.restored = await state(p);
      await display(p);
      await button(p, "Usar planta leve 2D").click();
      await p.locator('.im-map-stage[data-representation="2d"] .im-map-svg').waitFor();
      r.voluntary = await p.evaluate(() => window.__MAP_LAB__.contexts());
      if (!(await button(p, "Tentar visualização 3D").isVisible())) await display(p);
      await button(p, "Tentar visualização 3D").click();
      await p.keyboard.press("Escape");
      await ready(p);
      await drag(p);
      r.retry = await state(p);
      assert.equal(r.retry.ctx.active, 1);
    });
  await check("reentry", async (p, r) => {
    const cdp = await p.context().newCDPSession(p);
    await p.evaluate(() => {
      window.changes = [];
      document.addEventListener("visibilitychange", () =>
        window.changes.push([document.visibilityState, window.__indumoveisMap.frames]),
      );
    });
    await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
    await p.waitForTimeout(400);
    await cdp.send("Page.setWebLifecycleState", { state: "active" });
    await p.bringToFront();
    await ready(p);
    await drag(p);
    r.visibility = await p.evaluate(() => window.changes);
    r.trials = [];
    for (let i = 0; i < 5; i++) {
      const instance = await p.evaluate(() => window.__indumoveisMap.instance);
      await p.locator('a[href="/financeiro"]:visible').first().click();
      await p.locator("canvas[data-map-ready=true]").waitFor({ state: "detached" });
      const link = p.locator('a[href="/mapa"]:visible').first();
      await link.waitFor();
      await link.evaluate((a) =>
        a.addEventListener(
          "click",
          () => {
            window.start = performance.now();
          },
          { once: true },
        ),
      );
      await link.click();
      await p.waitForFunction(
        (old) => window.__indumoveisMap?.instance !== old && window.__indumoveisMap?.readyAt,
        instance,
      );
      const t = await p.evaluate(() => window.__indumoveisMap.readyAt - window.start);
      await drag(p);
      const gesture = await p.evaluate(() => performance.now() - window.start);
      await ready(p);
      r.trials.push({
        controls: t,
        dragCompleted: gesture,
        full: await p.evaluate(() => performance.now() - window.start),
        ctx: await p.evaluate(() => window.__MAP_LAB__.contexts()),
      });
    }
  });
  if (!baseline) {
    await check(
      "promotion-failure",
      async (p, r) => {
        await display(p);
        await quality(p, "detailed");
        await p.waitForFunction(() =>
          window.__indumoveisMap.optionalFailures.includes("atlas-promotion"),
        );
        r.final = await state(p);
        assert.equal(r.final.materials["urban-roof"][0], 512);
        await p.keyboard.press("Escape");
        await drag(p);
      },
      { quality: "balanced" },
    );
    await check(
      "noWebGL",
      async (p, r) => {
        const svg = p.locator('.im-map-stage[data-representation="2d"] .im-map-svg');
        await svg.waitFor();
        r.sold = await svg.locator('polygon[style*="url("]').count();
        assert(r.sold > 0);
        r.search = await choose(p, "Pavilhão 1");
        await p.keyboard.press("Escape");
        await display(p);
        await button(p, "Tentar visualização 3D").click();
        await p.keyboard.press("Escape");
        await p.waitForFunction(() =>
          document.querySelector('.im-map-stage[data-representation="2d"] .im-map-svg'),
        );
        await p.waitForTimeout(300);
        await svg.waitFor();
        assert(warningsFor(r).length >= 2);
      },
      { noWebGL: true },
    );
    for (const flag of [
      "mapPbr=fail",
      "mapSky=fail",
      "mapEnvironment=fail",
      "mapSurfaceMaps=off",
      "mapTerrainMaps=off",
    ])
      await check(
        flag,
        async (p, r) => {
          r.info = await state(p);
          await drag(p);
          assert.equal(r.info.full, undefined);
        },
        {},
        "&" + flag,
      );
    await check("delay", async (p, r) => {
      await p.locator("canvas[data-map-ready=true]").waitFor();
      await drag(p);
      r.beforeMaps = await state(p);
      await ready(p);
      r.complete = await state(p);
      assert(r.complete.pbr.loaded);
      const old = await p.evaluate(() => window.__indumoveisMap.instance);
      await p.evaluate(() => window.__MAP_LAB__.loseContext());
      await p.waitForFunction((old) => window.__indumoveisMap?.instance !== old, old);
      await ready(p);
      r.recovered = await state(p);
      await drag(p);
    });
    for (const [width, height, dpr] of [
      [2560, 1440, 1],
      [1440, 900, 2],
    ])
      await check(
        "dpr" + dpr,
        async (p, r) => {
          r.start = await state(p);
          await drag(p);
          await p.setViewportSize({ width: 1080, height: 800 });
          await p.waitForTimeout(450);
          await ready(p);
          r.resized = await state(p);
        },
        { viewport: { width, height }, deviceScaleFactor: dpr },
      );
  }
  assert(!Object.values(results).some((x) => x.error));
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
}
function warningsFor(r) {
  return r.warnings.filter((s) => s.includes("webgl2-unavailable"));
}
