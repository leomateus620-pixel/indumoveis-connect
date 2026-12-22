// Use MAP_REALISM_PHASE=before and MAP_BASE_URL for the frozen original build.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { artifactDir, baseURL, browser, report } from "./commercial-map-browser-fixtures.mjs";
import { lab } from "./mapa-vendas-fixtures.mjs";

const before = process.env.MAP_REALISM_PHASE === "before";
const checkArrival = process.env.MAP_ARRIVAL_CHECKS === "1";
const stage = ".im-map-stage";
const header = ".im-map-header";
const dock = ".im-map-dock";
const pose = { position: [260, 85, 116], target: [115, 53] };
const promenade = { position: [178.8, 29, 119], target: [167.4, 85.6] };
const benches = { position: [174.2, 2.9, 88], target: [168, 81.5] };
const positions = [];
const measurements = [];
const checks = [];
const overview = {
  segments: [
    {
      key: "p8",
      pavilionNumber: 8,
      label: "Pavilhão 8",
      description: "Estoque de teste",
      total: 10,
      sold: 4,
      reserved: 1,
      negotiating: 1,
      available: 4,
      blocked: 0,
      soldPercent: 40,
      knownAreaM2: null,
      soldAreaM2: null,
      soldAreaPercent: null,
      areaKnownCount: 0,
      soldAreaKnownCount: 0,
    },
  ],
};
const button = (page, name) => page.getByRole("button", { name, exact: true });
const searchName = "Buscar lote, pavilhão, via ou estrutura";
const displayName = "Visualização e camadas";
const helpName = "Ajuda de navegação";

async function open(options, quality = "detailed") {
  const { p, ctx } = await lab({ ...options, commercialOverview: overview, reducedMotion: true });
  await ctx.addInitScript(
    ({ origin, quality }) => {
      if (location.origin !== origin) return;
      localStorage.setItem("indumoveis:map-quality", quality);
      localStorage.setItem("indumoveis:map-lighting", "warm");
    },
    { origin: new URL(baseURL).origin, quality },
  );
  await p.goto(baseURL + "/mapa?mapDiagnostics=1", { waitUntil: "domcontentloaded" });
  await p.waitForFunction(
    () => window.__indumoveisMap?.readyAt && window.__indumoveisMap?.realism.ready,
    undefined,
    { timeout: 30_000 },
  );
  return { p, ctx };
}

async function setPose(page, reference) {
  await page.evaluate(async ({ position, target }) => {
    window.__indumoveisMap.setReferencePose(position, target);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, reference);
}

async function shot(page, name, cropHeader = false) {
  const clip =
    page.viewportSize().width >= 900
      ? await page
          .locator(header)
          .evaluate((node) => {
            const bounds = node.getBoundingClientRect();
            return { x: Math.ceil(bounds.left), y: 0, width: Math.floor(bounds.width) };
          })
          .then((bounds) => ({ ...bounds, height: cropHeader ? 335 : page.viewportSize().height }))
      : undefined;
  await page.screenshot({ path: path.join(artifactDir, name + ".png"), clip });
}

async function layout(page) {
  const result = await page.evaluate(
    ({ stage, header, dock }) => {
      const h = document.querySelector(header);
      const s = document.querySelector(stage).getBoundingClientRect();
      const d = document.querySelector(dock).getBoundingClientRect();
      return {
        width: window.innerWidth,
        headerWidth: h.clientWidth,
        headerScrollWidth: h.scrollWidth,
        pageScrollWidth: document.documentElement.scrollWidth,
        dockWidth: d.width,
        offset: d.left + d.width / 2 - s.left - s.width / 2,
        dockStyle: getComputedStyle(document.querySelector(dock)).backdropFilter,
        actionWidths: [...h.querySelectorAll(".im-map-header-actions button")].map(
          (b) => b.offsetWidth,
        ),
      };
    },
    { stage, header, dock },
  );
  assert(result.headerScrollWidth <= result.headerWidth + 1, JSON.stringify(result));
  assert(result.pageScrollWidth <= result.width, JSON.stringify(result));
  assert(Math.abs(result.offset) < 1, JSON.stringify(result));
  assert(
    result.actionWidths.every((width) => width >= 44),
    JSON.stringify(result),
  );
  return result;
}

async function inspectLot(page) {
  await button(page, searchName).click();
  const field = page.getByRole("textbox", { name: "Lote, pavilhão, via ou estrutura" });
  assert(await field.evaluate((node) => document.activeElement === node));
  await field.fill("42");
  await page.getByRole("button", { name: /^Lote 42 / }).click();
  const panel = page.getByRole("complementary", { name: "Detalhes da área" });
  await panel.getByRole("heading", { name: "Lote 42" }).waitFor();
  return panel;
}

async function helpAndLotFit(page) {
  const help = page.getByRole("region", { name: helpName });
  const sheet = page.getByRole("complementary", { name: "Detalhes da área" });
  const a = await help.boundingBox();
  const b = await sheet.boundingBox();
  assert(a.x + a.width <= b.x || a.y + a.height <= b.y, JSON.stringify({ help: a, sheet: b }));
}

async function desktop() {
  const { p, ctx } = await open({ viewport: { width: 1440, height: 900 } });
  try {
    await p.waitForFunction(() => window.__indumoveisMap?.landscape.finalAt);
    await setPose(p, pose);
    await shot(p, "barra", true);
    if (before) {
      await button(p, "Tela cheia").click();
      await p.waitForFunction(() => !!document.fullscreenElement);
      await setPose(p, promenade);
      await p.locator(stage).screenshot({ path: path.join(artifactDir, "promenade.png") });
      await setPose(p, benches);
      await p.locator(stage).screenshot({ path: path.join(artifactDir, "bancos.png") });
      return;
    }
    positions.push({ scenario: "desktop-menu-recolhido", ...(await layout(p)) });
    await button(p, "Expandir menu").click();
    await button(p, "Recolher menu").waitFor();
    positions.push({ scenario: "desktop-menu-aberto", ...(await layout(p)) });
    await button(p, "Recolher menu").click();

    const canvas = await p.locator("canvas[data-map-canvas]").elementHandle();
    const instance = await p.evaluate(() => window.__indumoveisMap.instance);
    const sale = button(p, "Modo Comercialização");
    const actionWidth = (await sale.boundingBox()).width;
    await sale.click();
    assert.equal(await sale.getAttribute("aria-pressed"), "true");
    if (checkArrival) assert.equal(await button(p, "Chegar à Indumóveis").count(), 0);
    assert.equal((await sale.boundingBox()).width, actionWidth);
    await p.getByRole("button", { name: "Explicar seleção para venda" }).click();
    await p.getByText(/verde-petróleo indica os lotes/).waitFor();
    await p.keyboard.press("Escape");
    await sale.click();
    assert.equal(await sale.getAttribute("aria-pressed"), "false");

    const walk = p.locator(header).getByRole("button", { name: "Navegar pelo parque" });
    await walk.click();
    const walking = p.getByRole("region", { name: "Navegar pelo parque" });
    assert.equal(await walk.getAttribute("aria-expanded"), "true");
    assert(await walking.getByRole("heading").evaluate((node) => node === document.activeElement));
    await walking.getByRole("button", { name: "Sair da navegação" }).click();
    await p.waitForFunction(
      () => document.activeElement?.getAttribute("aria-label") === "Navegar pelo parque",
    );
    await walk.click();
    await walk.click();
    assert.equal(await walk.getAttribute("aria-expanded"), "false");
    checks.push("Modo de venda, largura do carrinho, explicação, caminhada e foco");

    await button(p, "Superior").click();
    assert.equal(await button(p, "Superior").getAttribute("aria-pressed"), "true");
    await button(p, "Oblíqua").click();
    assert.equal(await button(p, "Oblíqua").getAttribute("aria-pressed"), "true");
    await button(p, "3D").click();
    for (const name of ["Aproximar", "Afastar", "Girar à esquerda", "Girar à direita"]) {
      await button(p, name).click();
    }
    await button(p, "Reenquadrar área Indumóveis").click();
    await setPose(p, pose);
    await button(p, displayName).click();
    const panel = p.getByRole("region", { name: displayName });
    const layers = panel.getByRole("region", { name: "Camadas" });
    await layers.getByText("Contorno de lote").waitFor();
    await shot(p, "visualizacao-e-camadas");
    const position = await p.evaluate(() => [...window.__indumoveisMap.position]);
    await layers.getByLabel("Números dos lotes").uncheck();
    await layers.getByLabel("Ocupação dos pavilhões").uncheck();
    await panel.getByRole("combobox", { name: "Iluminação", exact: true }).selectOption("natural");
    await panel.getByRole("combobox", { name: "Qualidade gráfica" }).selectOption("balanced");
    assert.deepEqual(await p.evaluate(() => [...window.__indumoveisMap.position]), position);
    await panel.getByRole("combobox", { name: "Qualidade gráfica" }).selectOption("detailed");
    await panel.getByRole("combobox", { name: "Iluminação", exact: true }).selectOption("warm");
    await p.keyboard.press("Escape");
    assert(await button(p, displayName).evaluate((node) => node === document.activeElement));
    checks.push("Vistas, câmera, seção de camadas, opções e posição preservada");

    await inspectLot(p);
    if (checkArrival) {
      const poseAndLight = () =>
        p.evaluate(() => {
          const map = window.__indumoveisMap;
          return {
            pose: [...map.position, ...map.target].map((v) => Number(v.toFixed(6))),
            light: map.daylight.mode,
            tier: map.tier,
          };
        });
      const title = p.getByRole("heading", { name: "Lote 42" });
      await p.waitForTimeout(700);
      const initial = await poseAndLight();
      const car = button(p, "Chegar à Indumóveis");
      await car.click();
      await button(p, "Dirigir até o Portão 3").click();
      await button(p, "Pausar").waitFor();
      assert(!(await title.isVisible()));
      await p.keyboard.press("Escape");
      await button(p, "Voltar ao mapa").click();
      await title.waitFor();
      await p.waitForFunction(
        () => document.activeElement?.getAttribute("aria-label") === "Chegar à Indumóveis",
      );
      await p.waitForTimeout(500);
      assert.deepEqual(await poseAndLight(), initial);
      checks.push("Venda protegida e retorno à ficha 42 com posição, luz, qualidade e foco");
    }
    positions.push({ scenario: "desktop-ficha", ...(await layout(p)) });
    await button(p, helpName).click();
    await helpAndLotFit(p);
    await shot(p, "ajuda-com-ficha");
    const target = await p.evaluate(() => [...window.__indumoveisMap.target]);
    await button(p, "Mover para direita").press("Enter");
    await p.waitForFunction(
      (start) => window.__indumoveisMap.target.some((v, i) => Math.abs(v - start[i]) > 0.001),
      target,
    );
    await p.keyboard.press("Escape");
    await p.getByRole("complementary", { name: "Detalhes da área" }).waitFor();
    assert(await button(p, helpName).evaluate((node) => node === document.activeElement));
    await p.keyboard.press("Escape");
    await p.getByRole("complementary", { name: "Detalhes da área" }).waitFor({ state: "hidden" });

    await button(p, "Tela cheia").click();
    await p.waitForFunction(() => !!document.fullscreenElement);
    positions.push({ scenario: "tela-cheia", ...(await layout(p)) });
    assert.equal(await p.evaluate(() => window.__indumoveisMap.instance), instance);
    assert(
      await canvas.evaluate(
        (element) => element === document.querySelector("canvas[data-map-canvas]"),
      ),
    );
    assert.deepEqual(await p.evaluate(() => window.__MAP_LAB__.contexts()), {
      created: 1,
      active: 1,
    });
    await setPose(p, promenade);
    await p.locator(stage).screenshot({ path: path.join(artifactDir, "promenade.png") });
    await setPose(p, benches);
    await p.locator(stage).screenshot({ path: path.join(artifactDir, "bancos.png") });
    await button(p, "Sair da tela cheia").click();
    await p.waitForFunction(() => !document.fullscreenElement);
    checks.push("Ajuda com ficha, setas, Escape, tela cheia e canvas preservado");
  } finally {
    await ctx.close();
  }
}

async function touchGesture(cdp, initial, final) {
  const points = (coords) => coords.map(([x, y], id) => ({ x, y, id }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(initial) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(final) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function mobile() {
  const { p, ctx } = await open({ viewport: { width: 390, height: 844 } });
  try {
    assert(await p.evaluate(() => matchMedia("(pointer: coarse)").matches));
    await p.waitForFunction(() => window.__indumoveisMap?.landscape.finalAt);
    await setPose(p, pose);
    positions.push({ scenario: "toque-390", ...(await layout(p)) });
    await shot(p, "cabecalho-celular");
    const more = button(p, "Mais ações do mapa");
    await more.tap();
    const camera = p.getByRole("region", { name: "Mais ações do mapa" });
    for (const name of [
      "Aproximar",
      "Afastar",
      "Girar à esquerda",
      "Girar à direita",
      "Tela cheia",
    ]) {
      assert(await camera.getByRole("button", { name }).isVisible());
    }
    await button(p, helpName).tap();
    const help = p.getByRole("region", { name: helpName });
    await help.getByText("Arraste com um dedo.").waitFor();
    await help.getByText("Junte ou afaste dois dedos.").waitFor();
    const cdp = await ctx.newCDPSession(p);
    const target = await p.evaluate(() => [...window.__indumoveisMap.target]);
    await touchGesture(cdp, [[194, 661]], [[225, 695]]);
    await p.waitForFunction(
      (start) => window.__indumoveisMap.target.some((v, i) => Math.abs(v - start[i]) > 0.001),
      target,
    );
    const distance = await p.evaluate(() => window.__indumoveisMap.distance);
    await touchGesture(
      cdp,
      [
        [138, 651],
        [215, 651],
      ],
      [
        [120, 635],
        [247, 645],
      ],
    );
    await p.waitForFunction(
      (start) => Math.abs(window.__indumoveisMap.distance - start) > 0.01,
      distance,
    );
    await button(p, "Fechar ajuda").tap();
    const detail = await inspectLot(p);
    const unitDetails = detail.locator("details.im-unit-more");
    await unitDetails.locator(":scope > summary").tap();
    assert(await unitDetails.evaluate((node) => node.open));
    await button(p, helpName).tap();
    await p.waitForFunction(
      () => document.querySelector(".im-map-popover-help")?.clientHeight >= 300,
    );
    await helpAndLotFit(p);
    positions.push({ scenario: "toque-390-com-ficha", ...(await layout(p)) });
    await shot(p, "ajuda-toque");
    await button(p, "Fechar ajuda").tap();
    await button(p, "Fechar ficha").tap();
    await button(p, displayName).tap();
    await button(p, "Usar planta leve 2D").tap();
    assert(!(await p.getByRole("combobox", { name: "Vista do mapa" }).isEnabled()));
    await button(p, helpName).tap();
    await help.getByText("Disponível na visualização 3D.").waitFor();
    assert.equal(
      await p.locator(dock).evaluate((node) => getComputedStyle(node).backdropFilter),
      "none",
    );
    const svg = p.locator(".im-map-svg");
    const viewBox = await svg.getAttribute("viewBox");
    await touchGesture(cdp, [[190, 666]], [[223, 692]]);
    assert.notEqual(await svg.getAttribute("viewBox"), viewBox);
    await shot(p, "ajuda-planta");
    await p.setViewportSize({ width: 320, height: 680 });
    positions.push({ scenario: "toque-320", ...(await layout(p)) });
    checks.push("Toque emulado, pinça, ficha expandida, 320 px e planta 2D");
  } finally {
    await ctx.close();
  }
}

function measure(page, mode) {
  return page.evaluate(
    async ({ mode, pose }) => {
      const d = window.__indumoveisMap;
      const times = [];
      const calls = [];
      let last;
      let start;
      let frame = d.frames;
      const [x, height, z] = pose.position;
      const [tx, tz] = pose.target;
      const angle = Math.atan2(x - tx, z - tz);
      const radius = Math.hypot(x - tx, z - tz);
      await new Promise((resolve) => {
        function tick(now) {
          start ??= now;
          if (frame !== d.frames) {
            if (last !== undefined) times.push(now - last);
            calls.push(d.drawCalls);
            frame = d.frames;
            last = now;
          }
          const progress = Math.min((now - start) / 2400, 1);
          const cycle = Math.sin(progress * Math.PI);
          const turn = angle + (mode === "orbit" ? 0.5 * cycle : 0);
          const scale = mode === "zoom" ? 1 - 0.49 * cycle : 1;
          d.setReferencePose(
            [
              tx + Math.sin(turn) * radius * scale,
              height * scale,
              tz + Math.cos(turn) * radius * scale,
            ],
            [tx, tz],
          );
          requestAnimationFrame(progress < 1 ? tick : resolve);
        }
        requestAnimationFrame(tick);
      });
      const pct = (data, p) => data.sort((a, b) => a - b)[Math.ceil(data.length * p) - 1];
      return {
        frames: times.length,
        p50Ms: pct(times, 0.5),
        p95Ms: pct(times, 0.95),
        drawCalls: pct(calls, 0.5),
      };
    },
    { mode, pose },
  );
}

async function performance() {
  const { p, ctx } = await open({ viewport: { width: 960, height: 720 } }, "balanced");
  try {
    await p.waitForFunction(() => window.__indumoveisMap?.landscape.finalAt);
    await setPose(p, pose);
    report.conditions.gpu = await p.evaluate(() => window.__MAP_LAB__.rendererInfo());
    const cdp = await ctx.newCDPSession(p);
    report.conditions.cpuThrottling = 4;
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: report.conditions.cpuThrottling });
    for (const [index, opaque] of [false, true, true, false, false, true].entries()) {
      await cdp.send("Emulation.setEmulatedMedia", {
        features: [
          { name: "prefers-reduced-transparency", value: opaque ? "reduce" : "no-preference" },
          { name: "prefers-reduced-motion", value: "reduce" },
        ],
      });
      const actual = await p
        .locator(dock)
        .evaluate((node) => getComputedStyle(node).backdropFilter);
      assert(opaque ? actual === "none" : actual.includes("blur("), actual);
      if (index === 0 || index === 5) {
        await setPose(p, pose);
        await shot(p, opaque ? "acabamento-opaco" : "acabamento-translucido", true);
      }
      const orbit = await measure(p, "orbit");
      const zoom = await measure(p, "zoom");
      assert(orbit.frames > 5 && zoom.frames > 5);
      measurements.push({ run: index + 1, finish: opaque ? "opaque" : "glass", orbit, zoom });
    }
  } finally {
    await ctx.close();
  }
}

try {
  await desktop();
  if (!before) {
    await mobile();
    if (process.env.MAP_CONTROLS_SKIP_PERF !== "1") await performance();
  }
  assert.deepEqual(report.errors, []);
  await writeFile(
    path.join(artifactDir, "controles.json"),
    JSON.stringify(
      { conditions: report.conditions, checks, layouts: positions, measurements },
      null,
      2,
    ) + "\n",
  );
  console.log(checks);
} finally {
  await browser.close();
}
