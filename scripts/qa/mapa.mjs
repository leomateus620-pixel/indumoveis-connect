import assert from "node:assert/strict";
import { lab, launch, stock, external } from "./browser.mjs";
import { db, report } from "./isolated.mjs";

const b = await launch();
const steps = [];
function pass(scenario, checks = {}) {
  console.log(scenario, checks);
  steps.push({ scenario, ...checks });
  report("mapa-fluxos", steps);
}
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const find = (segment, code) => stock.find((m) => m.s === segment && m.code === code);
const group = stock.filter(
  (l) => l.s === "p12" && l.sale && stock.filter((other) => other.sale === l.sale).length === 34,
);
const panel = (p) => p.locator(".im-unit:visible").first();
async function checkSummary(p, expected) {
  const card = panel(p);
  await card.waitFor();
  await card.locator("h2").first().waitFor();
  await card.getByText("Carregando venda…").waitFor({ state: "hidden" });
  const text = (await card.innerText()).replaceAll(/\s+/g, " ");
  expected.forEach((t) => assert.ok(text.includes(t), "Falta " + t + " em " + text));
  await p.evaluate(() => document.fonts.ready);
  const result = await card.evaluate((el) => {
    const box = el.closest("aside").getBoundingClientRect();
    const key =
      el.querySelector(".im-unit-note") ??
      el.querySelector(".im-unit-document") ??
      el.querySelector(".im-unit-start") ??
      el.querySelector(".im-unit-values,.im-group-ranges,.im-group-list");
    const rect = key?.getBoundingClientRect();
    return {
      space: Math.round(Math.min(innerHeight, box.bottom) - (rect?.bottom ?? box.bottom)),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  assert.equal(result.overflow, 0);
  assert.ok(result.space >= -1, "Resumo ultrapassou a dobra em " + result.space + " px");
  return result;
}
const url = (p, key) => new URL(p.url()).searchParams.get(key)?.replaceAll('"', "");
async function testBrowser(options, fn) {
  const context = await lab(b, options);
  try {
    await fn(context);
    assert.deepEqual(context.errors, []);
  } catch (e) {
    await context.snap("erro-mapa");
    console.error(
      context.p.url(),
      (
        await panel(context.p)
          .innerText({ timeout: 300 })
          .catch(() => "")
      ).slice(0, 260),
    );
    throw e;
  } finally {
    await context.close();
  }
}
const interior = (n, code) =>
  `/mapa/pavilhoes/${n}/interior?${n === 1 ? "espaco" : "lote"}=${code}`;
function watchFallback(p) {
  let calls = 0;
  p.on("request", (req) => {
    if (new URL(req.url()).pathname.endsWith("/get_pavilion_interior_commercial")) calls++;
  });
  return () => assert.equal(calls, 0, "Consulta redundante em uma planta completa");
}
try {
  if (!process.env.QA_MAP_ONLY || process.env.QA_MAP_ONLY === "termos")
    await testBrowser({}, async ({ p, go }) => {
      // Exercitar uma edição com outro nome e artigo sem gravar no cadastro.
      await p.route("**/rest/v1/unit_terminology?**", (route) =>
        route.request().method() === "GET"
          ? route.fulfill({
              headers: { "access-control-allow-origin": "*" },
              json: [{ segment_key: "p3", singular: "Sala", plural: "Salas", article: "a" }],
            })
          : route.fallback(),
      );
      await go(interior(3, "90"));
      await p.getByRole("heading", { name: "Sala 90", exact: true }).waitFor();
      await p.getByRole("button", { name: "Próxima sala" }).waitFor();
      await p.getByRole("group", { name: "Salas da mesma venda" }).waitFor();
      await p.locator('[aria-label*="Explore salas pela busca"]').waitFor();
      await checkSummary(p, ["Sala 90", "Vendida", "4 salas", "5.410,00"]);
      await panel(p)
        .getByRole("button", { name: /Sala 89,/ })
        .click();
      await p.getByRole("heading", { name: "Sala 89", exact: true }).waitFor();
      pass("P3 · termo configurado, artigo feminino e leitura da cena, da ficha e do conjunto");
    });
  if (!process.env.QA_MAP_ONLY || process.env.QA_MAP_ONLY === "parque")
    await testBrowser(
      { compact: true, delay: 400, reduce: false },
      async ({ p, go, snap, calls }) => {
        const noFallback = watchFallback(p);
        await go("/mapa?pavilhao=3");
        await p
          .locator('.im-map-stage[data-representation="ready"] canvas')
          .first()
          .waitFor({ timeout: 24000 });
        const canvas = await p.locator(".im-map-stage canvas").first().elementHandle();
        await click(p, "Acesso Interno");
        await click(p, "Planta");
        const field = p.locator("#p3-search");
        const send = async (code, enter = false) => {
          await field.focus();
          await field.press("ControlOrMeta+a");
          await field.pressSequentially(code, { delay: 30 });
          if (enter) await field.press("Enter");
          else await p.locator(".p3-search button[type=submit]").click();
          await panel(p)
            .locator("h2")
            .filter({ hasText: "Módulo " + code })
            .waitFor();
          assert.equal(url(p, "lote"), code);
          assert.equal(
            await p
              .locator('.p3-plan-view [data-selected="true"]')
              .getAttribute("data-environment"),
            code,
          );
        };
        await send("90", true);
        const first = await checkSummary(p, [
          "Módulo 90",
          "Vendido",
          "20 m² no conjunto",
          "934/2027",
          "5.410,00",
          "documento pendente",
        ]);
        await snap("parque-p3-90");
        await panel(p).locator(".im-unit-more > summary").click();
        for (const expected of ["4.840,00", "570,00", "5.300,00", "1.325,00", "5,00 m²"])
          await panel(p).getByText(expected).first().waitFor();
        await p.keyboard.press("Escape");
        assert.equal(await panel(p).count(), 1);
        const drawing = await p.locator(".p3-plan-view>g").first().getAttribute("transform");
        await panel(p)
          .getByRole("button", { name: /Módulo 88,/ })
          .press("Enter");
        await panel(p).locator("h2").filter({ hasText: "Módulo 88" }).waitFor();
        assert.equal(drawing, await p.locator(".p3-plan-view>g").first().getAttribute("transform"));
        assert.equal(calls.filter((c) => c.key === "get_reconciled_sale").length, 1);
        await p.goBack();
        await panel(p).locator("h2").filter({ hasText: "Módulo 90" }).waitFor();
        await field.fill("23");
        await p.locator("#p3-draft").waitFor();
        assert.equal(url(p, "lote"), "90");
        await send("23");
        await checkSummary(p, ["Módulo 23", "Disponível", "Lateral oeste", "5,00 m²", "1.325,00"]);
        await snap("parque-p3-23");
        await send("90");
        await send("23", true);
        await p.waitForTimeout(550);
        assert.equal(await field.inputValue(), "23");
        assert.doesNotMatch(await panel(p).innerText(), /5\.410|Horizonte|934\/2027/);
        pass(
          "P3 pelo parque · Enter e clique, composição, cache, contorno, histórico e troca rápida",
          first,
        );
        await click(p, "Tela cheia");
        await p.waitForFunction(() => !!document.fullscreenElement);
        await click(p, "Sair da tela cheia");
        await p.waitForFunction(() => !document.fullscreenElement);
        await click(p, "Perspectiva");
        await p.locator(".p3-scene canvas").first().waitFor({ timeout: 15000 });
        await click(p, "Planta");
        await click(p, "Voltar ao parque");
        await p.locator(".im-map-stage:visible").waitFor();
        assert.equal(url(p, "pavilhao"), "3");
        assert.equal(
          await canvas.evaluate((el) => el === document.querySelector(".im-map-stage canvas")),
          true,
        );
        await click(p, "Acesso Interno");
        await click(p, "Planta");
        await send("23");
        await p.reload({ waitUntil: "domcontentloaded" });
        await panel(p).locator("h2").filter({ hasText: "Módulo 23" }).waitFor();
        await click(p, "Voltar ao parque");
        await p.locator(".im-map-stage:visible").waitFor();
        assert.equal(url(p, "pavilhao"), "3");
        noFallback();
        pass("Tela cheia, perspectiva, planta, mesmo canvas ao voltar e recarga no interior");
      },
    );
  if (!process.env.QA_MAP_ONLY || process.env.QA_MAP_ONLY === "externo")
    await testBrowser({ compact: true }, async ({ p, go, snap, calls }) => {
      await go("/mapa?space=" + external.id);
      const first = await checkSummary(p, [
        "Lote 36",
        "Rua Uruguai",
        "454 m²",
        "924/2027",
        "7.315,28",
        "documento pendente",
        "Classificação de esquina",
      ]);
      assert.equal((await panel(p).innerText()).match(/Estrada Veículos/g)?.length, 1);
      await panel(p).locator(".im-unit-more > summary").click();
      for (const expected of ["6.105,28", "1.210,00", "227 m²", "Espaço menos orçamento"])
        await panel(p).getByText(expected).first().waitFor();
      await snap("externo-composicao");
      await p.keyboard.press("Escape");
      await panel(p)
        .getByRole("button", { name: /Lote 35,/ })
        .click();
      await panel(p).locator("h2").filter({ hasText: "Lote 35" }).waitFor();
      await p.waitForURL((u) => u.searchParams.get("space") === find("external", "35").id);
      await p.goBack();
      await panel(p).locator("h2").filter({ hasText: "Lote 36" }).waitFor();
      assert.equal(calls.filter((c) => c.key === "get_reconciled_sale").length, 1);
      pass("Área externa · contrato, referência, validação, empresa única, grupo e Voltar", first);
      await go("/mapa?space=" + find("automobile", "45").id);
      const car = await checkSummary(p, ["Lote 45", "Disponível", "A confirmar"]);
      await snap("salao-livre");
      await go("/mapa?space=" + find("automobile", "43").id);
      await checkSummary(p, ["Lote 43", "Vendido", "Total do contrato"]);
      await snap("salao-vendido");
      pass("Salão do Automóvel · preço ausente, livre e vendido", car);
    });
  if (!process.env.QA_MAP_ONLY || process.env.QA_MAP_ONLY === "interiores")
    await testBrowser({ width: 390, height: 844 }, async ({ p, go, snap }) => {
      const noFallback = watchFallback(p);
      for (const [n, code, expected] of [
        [1, "04", ["Preço por espaço", "10.200,00"]],
        [1, "01", ["Vendido", "Total do contrato"]],
        [8, "03", ["6 módulos", "Total do contrato"]],
        [8, "08", ["Disponível", "Área em validação"]],
        [13, "36", ["Disponível", "Área em validação"]],
        [13, "01", ["Vendido", "Total do contrato"]],
        [12, group[0].code, ["Ver todas (34)", "Total do contrato"]],
      ]) {
        await go(interior(n, code));
        const space = await checkSummary(p, ["Módulo " + code, ...expected]);
        const hit = await p
          .locator('.arq-plan [data-environment="' + code + '"] .arq-plan-label')
          .first()
          .evaluate((el) => {
            const r = el.getBoundingClientRect(),
              canvas = el.closest("svg.arq-plan").getBoundingClientRect();
            const x = r.left + r.width / 2,
              y = r.top + r.height / 2;
            return (
              x >= canvas.left &&
              x <= canvas.right &&
              y >= canvas.top &&
              y <= canvas.bottom &&
              !document.elementFromPoint(x, y)?.closest("aside,.arq-view-controls")
            );
          });
        assert.ok(hit, "Seleção encoberta no P" + n + " · " + code);
        if (n === 8 || n === 13) {
          const height = await p.locator(".arq-plan").evaluate((plan) => {
            const bounds = Array.from(plan.querySelectorAll("[data-environment]"), (el) =>
              el.getBoundingClientRect(),
            );
            const bottom = Math.max(...bounds.map((r) => r.bottom));
            const top = Math.min(...bounds.map((r) => r.top));
            return (bottom - top) / plan.getBoundingClientRect().height;
          });
          assert.ok(height > 0.65 && height <= 1, "Planta sem ajuste inicial no P" + n);
        }
        if (n === 8 && code === "03") {
          assert.deepEqual(await panel(p).locator(".im-group-code").allTextContents(), [
            "01",
            "03",
            "04",
            "05",
            "06",
            "07",
          ]);
          await panel(p)
            .getByRole("button", { name: /Módulo 04,/ })
            .tap();
          await panel(p).locator("h2").filter({ hasText: "Módulo 04" }).waitFor();
        }
        if (n === 12) {
          await panel(p).getByText("Ver todas (34)").tap();
          const search = panel(p).getByLabel("Buscar na venda");
          await search.fill(group[1].code);
          await panel(p)
            .getByRole("button", { name: new RegExp("Módulo " + group[1].code + ",") })
            .tap();
          await panel(p)
            .locator("h2")
            .filter({ hasText: "Módulo " + group[1].code })
            .waitFor();
        }
        pass(`P${n} · ${code}, seleção visível`, space);
      }
      noFallback();
    });
  if (!process.env.QA_MAP_ONLY || process.env.QA_MAP_ONLY === "consulta")
    await testBrowser({ agent: 3, noWebGL: true }, async ({ p, go, calls, snap }) => {
      await go("/mapa?space=" + external.id);
      await p.locator(".im-map-svg:visible").waitFor({ timeout: 20000 });
      await checkSummary(p, ["Lote 36", "Vendido", "454 m²"]);
      await snap("externo-2d-consulta");
      await go(interior(3, "90"));
      await click(p, "Planta");
      await checkSummary(p, ["Vendido", "4 módulos", "20 m²"]);
      assert.doesNotMatch(
        await panel(p).innerHTML(),
        /R\$|Horizonte|934\/2027|saleGroupKey|Adicionar à venda|documento pendente/,
      );
      assert.equal(calls.filter((c) => c.key === "get_reconciled_sale").length, 0);
      pass("Consulta · 2D, grupo opaco, sem empresa, preço ou consulta de venda");
    });
  if (!process.env.QA_MAP_ONLY || process.env.QA_MAP_ONLY === "carrinho")
    await testBrowser({}, async ({ p, go, calls, snap }) => {
      await go(interior(3, "23"));
      await click(p, "Planta");
      await click(p, "Adicionar à venda");
      await p.getByRole("button", { name: "Remover módulo 23" }).first().waitFor();
      await snap("p3-carrinho");
      await p.getByRole("button", { name: "Remover módulo 23" }).first().click();
      assert.equal(calls.filter((c) => /save_guided_sale|create_deal/.test(c.key)).length, 0);
      pass("Carrinho da venda guiada · inclusão e remoção sem gravar negócio");
    });
} finally {
  await b.close();
  await db.end();
}
