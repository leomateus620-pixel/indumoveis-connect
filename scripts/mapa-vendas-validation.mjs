import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { verifyCollectiveSale } from "./mapa-vendas-transaction.mjs";
import { browser, report, baseURL, artifactDir } from "./commercial-map-browser-fixtures.mjs";
import { lab } from "./mapa-vendas-fixtures.mjs";
const phase = process.env.MAP_REALISM_PHASE ?? "after";
const ready = ".im-map-stage[data-representation=ready]";
const records = {
  phase,
  conditions: { os: report.conditions.os, cpu: report.conditions.cpu, browser: browser.version() },
  cycles: [],
};
async function shot(p, name) {
  await p.screenshot({ path: path.join(artifactDir, phase + "-" + name + ".jpg"), quality: 86 });
}
async function stats(p) {
  return p.evaluate(() => {
    const d = window.__indumoveisMap;
    return {
      position: [...d.position],
      target: [...d.target],
      frames: d.frames,
      contexts: window.__MAP_LAB__.contexts(),
      starts: performance.getEntriesByName("indumoveis-map:renderer-start").length,
      sameCanvas: document.querySelector("canvas[data-map-canvas]") === window.parkCanvas,
    };
  });
}
try {
  const { p, ctx } = await lab();
  await p.goto(baseURL + "/mapa?pavilhao=8&status=vendido&mapDiagnostics=1");
  await p.locator(ready).waitFor();
  await p.waitForTimeout(1300);
  records.conditions.gpu = await p.evaluate(() => window.__MAP_LAB__.rendererInfo());
  await p.evaluate(() => (window.parkCanvas = document.querySelector("canvas[data-map-canvas]")));
  const cdp = await ctx.newCDPSession(p);
  await p.evaluate(() => window.__indumoveisMap.resetSamples());
  for (let n = 0; n < 4; n++) {
    await p
      .getByRole("button", { name: n % 2 ? "Girar à esquerda" : "Girar à direita", exact: true })
      .click();
    await p.waitForTimeout(450);
  }
  records.frameSamples = await p.evaluate(() => ({
    intervals: window.__indumoveisMap.frameIntervals,
    durations: window.__indumoveisMap.renderDurations,
  }));
  for (let i = 0; i < (phase === "before" ? 1 : 10); i++) {
    if (!i) {
      await p.getByRole("button", { name: "Aproximar", exact: true }).click();
      await p.getByRole("button", { name: "Girar à direita", exact: true }).click();
      await p.waitForTimeout(650);
    }
    const from = await stats(p);
    await p.getByRole("button", { name: "Acesso Interno" }).click();
    await p.locator(".is-pavilion-8 [data-environment='07']").waitFor();
    const frames = await p.evaluate(() => window.__indumoveisMap.frames);
    if (!i) {
      await shot(p, "P8");
      await p.locator('a[aria-label="Acesso ao Pavilhão 13"]').focus();
      await p.keyboard.press("Enter");
      await p.locator(".is-pavilion-13 [data-environment='63']").waitFor();
    }
    if (!i && phase === "after") {
      for (const code of ["63", "64", "65", "66", "67"]) {
        const member = p.locator('[data-environment="' + code + '"] [data-part=interior]');
        await member.focus();
        await p.keyboard.press("Enter");
        const expected = code === "67" ? "67" : "63";
        await p.locator('[data-sold-group=true][data-environment="' + expected + '"]').waitFor();
        assert.deepEqual(
          await p
            .locator("[data-sold-group=true]")
            .evaluateAll((els) => els.map((e) => e.dataset.environment).sort()),
          code === "67" ? ["67", "68", "69", "70"] : ["63", "64", "65", "66"],
        );
      }
      assert(await p.locator("div[inert] canvas[data-map-canvas]").count());
      assert.equal(await p.evaluate(() => window.__indumoveisMap.activeLoops), 0);
    }
    const hiddenFrames = (await p.evaluate(() => window.__indumoveisMap.frames)) - frames;
    await p.getByRole("button", { name: "Voltar ao parque", exact: true }).evaluate((button) => {
      button.addEventListener(
        "click",
        () => {
          window.parkReturnAt = performance.now();
        },
        { capture: true, once: true },
      );
    });
    await p.getByRole("button", { name: "Voltar ao parque", exact: true }).click();
    await p.locator(ready).waitFor();
    const readyMs = await p.evaluate(() => performance.now() - window.parkReturnAt);
    const to = await stats(p);
    const initialDistance = await p.evaluate(() => window.__indumoveisMap.distance);
    await p.getByRole("button", { name: i % 2 ? "Afastar" : "Aproximar", exact: true }).click();
    await p.waitForFunction(
      (distance) => Math.abs(window.__indumoveisMap.distance - distance) > 0.01,
      initialDistance,
    );
    const end = await p.evaluate(() => {
      const start = window.parkReturnAt;
      const files = performance
        .getEntriesByType("resource")
        .filter((e) => /\.(png|svg|webp|ktx2|wasm|js|css|woff2)(\?|$)/.test(e.name));
      const resident = new Set(files.filter((e) => e.startTime < start).map((e) => e.name));
      const assets = files
        .filter((e) => e.startTime >= start)
        .map((e) => ({
          path: new URL(e.name).pathname,
          bytes: e.transferSize,
          previouslyLoaded: resident.has(e.name),
        }));
      return { elapsedMs: performance.now() - start, assets };
    });
    await p.waitForTimeout(700);
    await cdp.send("HeapProfiler.collectGarbage");
    records.cycles.push({
      from,
      to,
      ...end,
      hiddenFrames,
      readyMs,
      ...(await cdp.send("Memory.getDOMCounters")),
      heap: (await cdp.send("Runtime.getHeapUsage")).usedSize,
    });
    if (phase === "after") {
      assert.equal(to.sameCanvas, true);
      assert.equal(to.contexts.created, 1);
      assert.equal(to.contexts.active, 1);
      assert.equal(to.starts, from.starts);
      assert.deepEqual(to.position, from.position);
      assert.deepEqual(to.target, from.target);
      assert.equal(hiddenFrames, 0);
      assert.equal(end.assets.filter((a) => a.previouslyLoaded && a.bytes > 0).length, 0);
    }
  }
  if (phase === "after") {
    assert.equal(new URL(p.url()).searchParams.get("status"), "vendido");
    await p.getByRole("button", { name: "Opções de visualização" }).click();
    await p.getByLabel("Qualidade gráfica").selectOption("balanced");
    await p.getByLabel("Iluminação", { exact: true }).selectOption("warm");
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Camadas e legenda" }).click();
    await p.getByLabel("Números dos lotes").uncheck();
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Tela cheia", exact: true }).click();
    await p.waitForFunction(() => !!document.fullscreenElement);
    await p.getByRole("button", { name: "Acesso Interno" }).click();
    await p.locator(".is-pavilion-8 [data-environment='07']").waitFor();
    await p.waitForFunction(() => !document.fullscreenElement);
    await p.goBack();
    await p.locator(ready).waitFor();
    await p.goForward();
    await p.locator(".is-pavilion-8 [data-environment='07']").waitFor();
    await p.getByRole("button", { name: "Voltar ao parque", exact: true }).click();
    await p.locator(ready).waitFor();
    assert((await stats(p)).sameCanvas);
    await p.getByRole("button", { name: "Opções de visualização" }).click();
    assert.equal(await p.getByLabel("Qualidade gráfica").inputValue(), "balanced");
    assert.equal(await p.getByLabel("Iluminação", { exact: true }).inputValue(), "warm");
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Camadas e legenda" }).click();
    assert.equal(await p.getByLabel("Números dos lotes").isChecked(), false);
    await p.keyboard.press("Escape");
    records.preservedFilterLayersAndPreferences = true;
    const old = await stats(p);
    await p.reload();
    await p.locator(ready).waitFor();
    await p.waitForTimeout(350);
    const restored = await stats(p);
    assert.deepEqual(restored.position, old.position);
    records.historyFullscreenAndReload = true;
  }
  await ctx.close();
  const captures = await lab();
  const q = captures.p;
  await q.goto(baseURL + "/mapa?mapDiagnostics=1");
  await q.locator(ready).waitFor();
  await q.waitForTimeout(1700);
  for (const [name, position] of [
    ["superior", [93, 56, 36.08]],
    ["obliqua", [100, 39, 74]],
  ]) {
    await q
      .getByRole("button", { name: name === "superior" ? "Superior" : "Oblíqua", exact: true })
      .click();
    await q.waitForTimeout(500);
    await q.evaluate((pos) => window.__indumoveisMap.setReferencePose(pos, [93, 36]), position);
    await q.waitForTimeout(550);
    await shot(q, name);
  }
  if (phase === "after") {
    for (const code of ["43", "44", "45"]) {
      const id = "indumoveis:external:lot:" + code;
      const point = await q.evaluate((id) => {
        const d = window.__indumoveisMap;
        const pt = d.project(id, 0);
        return { pt, picked: d.pickAt(pt.x, pt.y) };
      }, id);
      assert.equal(point.picked, id);
      const canvas = await q.locator("[data-map-canvas]").boundingBox();
      await q.mouse.click(canvas.x + point.pt.x, canvas.y + point.pt.y);
      await q.waitForFunction((id) => window.__indumoveisMap.lastSelectedId === id, id);
      if (code !== "45") await q.getByText("2 lotes na mesma venda", { exact: true }).waitFor();
      if (code === "43") {
        await q.getByText("2 lotes na mesma venda", { exact: true }).click();
        await shot(q, "venda-43-44");
      }
      await q.getByRole("button", { name: "Fechar ficha", exact: true }).click();
      await q.waitForTimeout(600);
      await q.evaluate(() => window.__indumoveisMap.setReferencePose([100, 39, 74], [93, 36]));
      await q.waitForTimeout(120);
    }
    await q.getByRole("button", { name: "Opções de visualização" }).click();
    await q.getByLabel("Iluminação", { exact: true }).selectOption("warm");
    await q.keyboard.press("Escape");
    await q.evaluate(() => window.__indumoveisMap.setReferencePose([97, 9, 85], [93, 36]));
    await q.waitForTimeout(400);
    await shot(q, "rasante-quente");
  }
  for (const n of [1, 3, 8, 12, 13]) {
    await q.goto(baseURL + "/mapa/pavilhoes/" + n + "/interior");
    if (n === 3) {
      const availability = q.getByRole("button", { name: "Mostrar disponibilidade", exact: true });
      await availability.waitFor();
      if ((await availability.getAttribute("aria-pressed")) !== "true") await availability.click();
      await q.locator("canvas").first().waitFor();
      await q.waitForTimeout(700);
      await shot(q, "P3-perspectiva");
      await q.getByRole("button", { name: "Planta", exact: true }).click();
    }
    await q.locator("[data-environment]").first().waitFor();
    if (phase === "after") {
      const sold = q
        .locator(n === 3 ? "[data-sold=true]" : "[data-commercial-status=vendido]")
        .first();
      await sold.waitFor();
      const colors = await sold.evaluate((el, n) => {
        const text = el.querySelector("text"),
          face = el.querySelector(
            n === 3 || n === 12
              ? "[data-part=interior]"
              : n === 13
                ? "rect"
                : n === 8
                  ? ".arq-p8-plate-face"
                  : ".arq-p1-plate-face",
          );
        return [text, face].map((node) => getComputedStyle(node).fill);
      }, n);
      const lum = (color) =>
        color
          .match(/[0-9.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((v) => v / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      const [a, b] = colors.map(lum);
      const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      (records.contrast ??= {})[n] = { colors, ratio: contrast };
      assert(contrast >= 4.5, JSON.stringify({ n, colors, contrast }));
      assert.equal(await q.locator("[data-map-canvas]").count(), 0);
      assert.equal(
        await q.evaluate(
          () => performance.getEntriesByName("indumoveis-map:renderer-start").length,
        ),
        0,
      );
    }
    await shot(q, "P" + n);
  }
  await captures.ctx.close();
  if (phase === "after") {
    const mobile = await lab({ noWebGL: true, viewport: { width: 390, height: 844 } }),
      m = mobile.p;
    await m.goto(baseURL + "/mapa?pavilhao=8");
    await m.locator(".im-map-stage[data-representation='2d']").waitFor();
    await m.getByRole("button", { name: "Acesso Interno" }).tap();
    await m.locator('[data-environment="07"] [data-part="interior"]').tap();
    await m.locator('[data-environment="07"][data-sold-group="true"]').waitFor();
    await shot(m, "P8-toque");
    await m.getByRole("button", { name: "Voltar ao parque", exact: true }).tap();
    await m.getByRole("button", { name: "Reenquadrar área Indumóveis" }).tap();
    await shot(m, "celular");
    await mobile.ctx.close();
    const mobile3d = await lab({ viewport: { width: 390, height: 844 } });
    await mobile3d.p.goto(baseURL + "/mapa");
    await mobile3d.p.locator(ready).waitFor();
    await mobile3d.p.getByLabel("Vista do mapa").selectOption("top");
    await mobile3d.p.getByRole("button", { name: "Reenquadrar área Indumóveis" }).tap();
    await mobile3d.p.getByRole("button", { name: "Mais ações do mapa" }).tap();
    await mobile3d.p.getByRole("button", { name: "Aproximar", exact: true }).tap();
    await mobile3d.ctx.close();
    const fallback = await lab({ noWebGL: true });
    await fallback.p.goto(baseURL + "/mapa?space=automobile-43");
    await fallback.p.locator("[data-sale-outline]").waitFor();
    await shot(fallback.p, "2d");
    assert(
      await fallback.p
        .locator('[data-entity$="lot:43"] polygon')
        .first()
        .evaluate((el) => el.style.fill.startsWith("url(")),
    );
    await fallback.ctx.close();
    if (process.env.MAP_TEST_DATABASE_URL)
      records.collectiveSale = await verifyCollectiveSale(
        process.env.MAP_TEST_DATABASE_URL,
        lab,
        baseURL,
      );
  }
  assert.deepEqual(report.errors, []);
} finally {
  await writeFile(
    path.join(artifactDir, phase + ".json"),
    JSON.stringify({ ...records, errors: report.errors }, null, 2),
  );
  await browser.close();
}
