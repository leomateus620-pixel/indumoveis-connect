// Falhas recuperáveis na UI. Requisições reais para PostgREST no loopback,
// uma resposta 503 injetada por vez e uma razão social longa de teste.
import assert from "node:assert/strict";
import { lab, launch } from "./browser.mjs";
import { db, checkRest, report } from "./isolated.mjs";
const cases = [];
const browser = await launch();
const rest = await checkRest();
const rpc = (name) => "**/rest/v1/rpc/" + name + "*";
const button = (p, name) => p.getByRole("button", { name, exact: true }).first();
const visible = async (p, pattern) => p.getByText(pattern).first().waitFor();
const ensureWidth = async (p) =>
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
async function scenario(name, options, fn) {
  const app = await lab(browser, options);
  try {
    await fn(app);
    await ensureWidth(app.p);
    assert.deepEqual(app.errors, []);
    console.log(name);
    cases.push(name);
    report("recuperacao", cases);
  } catch (e) {
    await app.snap("falha-recuperacao");
    throw e;
  } finally {
    await app.close();
  }
}
async function fail(p, key) {
  const pattern = rpc(key);
  const handler = async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    return route.fulfill({
      status: 503,
      json: { message: "Consulta temporariamente indisponível" },
      headers: { "access-control-allow-origin": "*" },
    });
  };
  await p.route(pattern, handler);
  return () => p.unroute(pattern, handler);
}
const sold = "/mapa/pavilhoes/3/interior?lote=90";
const mobile = { width: 390, height: 844 };
try {
  await scenario(
    "Indicadores preservados durante falha nos detalhes. Recuperação no próprio recorte",
    {},
    async ({ p, go, snap }) => {
      const recover = await fail(p, "get_commercial_details");
      await go("/dashboard-comercial?segmento=p3");
      const retry = button(p, "Tentar novamente");
      await retry.waitFor();
      await visible(p, /78 vendidos de 142/);
      assert.equal(
        await p
          .locator(".cd-contract")
          .getByText(/102\.540,00/)
          .count(),
        0,
      );
      await snap("falha-detalhes");
      await recover();
      await retry.click();
      await visible(p, /102\.540,00/);
      await visible(p, /14 vendas/);
    },
  );
  await scenario(
    "Sem referência inventada enquanto a venda está indisponível. Repetição por toque",
    mobile,
    async ({ p, go, snap }) => {
      const recover = await fail(p, "get_reconciled_sale");
      await go(sold);
      await button(p, "Planta").tap();
      const retry = button(p, "Tentar carregar a venda");
      await retry.waitFor();
      await visible(p, /4 módulos/);
      assert.equal(await p.locator(".im-unit-total").count(), 0);
      await snap("falha-venda");
      await recover();
      await retry.tap();
      await visible(p, /5\.410,00/);
    },
  );
  await scenario(
    "Falha no inventário, sem oferta obsoleta. A planta volta a usar a fonte principal",
    {},
    async ({ p, go, snap }) => {
      const recover = await fail(p, "get_reconciled_lots");
      await go("/mapa/pavilhoes/3/interior?lote=23");
      await button(p, "Planta").click();
      const retry = button(p, "Tentar novamente");
      await retry.waitFor();
      assert.equal(await p.locator(".im-unit-start").count(), 0);
      await snap("falha-inventario");
      await recover();
      await retry.click();
      await visible(p, /1\.325,00/);
      await button(p, "Adicionar à venda").waitFor();
      await retry.waitFor({ state: "hidden" });
    },
  );
  await scenario(
    "Nome extenso por toque e teclado, com o total dentro da folha",
    mobile,
    async ({ p, go, snap }) => {
      const name =
        "Associação Regional de Fabricantes de Móveis, Acessórios e Equipamentos para Ambientes de Trabalho e Convivência do Noroeste";
      await p.route(rpc("get_reconciled_sale"), async (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        const response = await route.fetch({
          url: rest + "/rpc/get_reconciled_sale",
          maxRedirects: 0,
        });
        assert.equal(response.status(), 200);
        const data = await response.json();
        return route.fulfill({
          json: { ...data, companyName: name },
          headers: { "access-control-allow-origin": "*" },
        });
      });
      await go(sold);
      await button(p, "Planta").tap();
      const buyer = button(p, name);
      await buyer.waitFor();
      const total = p.locator(".im-unit-total strong");
      await total.waitFor();
      assert.ok(
        await total.evaluate(
          (el) =>
            el.getBoundingClientRect().bottom <= el.closest("aside").getBoundingClientRect().bottom,
        ),
      );
      await snap("empresa-longa");
      const compact = (await buyer.boundingBox()).height;
      await buyer.tap();
      assert.equal(await buyer.getAttribute("aria-expanded"), "true");
      assert.ok((await buyer.boundingBox()).height > compact);
      await ensureWidth(p);
      await buyer.press("Enter");
      assert.equal(await buyer.getAttribute("aria-expanded"), "false");
    },
  );
} finally {
  await browser.close();
  await db.end();
}
