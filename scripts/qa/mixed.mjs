// O navegador lê os retornos das RPCs da transação aberta. Nenhuma transição
// fica visível para outras conexões. A importação anterior permanece intacta.
import assert from "node:assert/strict";
import { launch, lab, stock } from "./browser.mjs";
import { db, assertSandbox, A, report } from "./isolated.mjs";
import { rollup } from "./commercial-compare.mjs";
const steps = [];
function pass(scenario, result = {}) {
  steps.push({ scenario, ...result });
  console.log(scenario);
}
const rollback = new Error("Fim do ensaio");
const loadBrowser = process.env.QA_SQL_ONLY !== "1";
async function run(t) {
  await t`select set_config('request.jwt.claim.sub',${A},true)`;
  const [{ ed }] = await t`select id ed from editions where is_active`;
  const unit = (segment, code) =>
    stock.find((row) => row.s === segment && row.code === code && !row.sale).id;
  const both = [unit("p3", "23"), unit("p13", "23")];
  const [{ company }] =
    await t`insert into companies(legal_name,trade_name) values ('Marcenaria Central','Marcenaria Central') returning id company`;
  const reserve = async (ids, prices, reserved = true) => {
    const [{ deal }] =
      await t`select save_deal(null,${ed},${company},null,null,null,${ids}::uuid[],${prices}::bigint[],null) deal`;
    await t`select transition_deal(${deal},'negociacao',null)`;
    if (reserved) await t`select transition_deal(${deal},'reservada',null)`;
    return deal;
  };
  const sell = async (deal, fees = 0) => {
    const [{ contract }] = await t`select create_contract_from_deal(${deal}) contract`;
    // Adicional explicitamente atribuído à fixture, ainda em preparação.
    if (fees) await t`update contracts set total_cents=total_cents+${fees} where id=${contract}`;
    await t`select set_contract_status(${contract},'emitido',null)`;
    await t`select set_contract_status(${contract},'assinado','Assinatura de teste')`;
    return contract;
  };
  const read = async (segment = null) => {
    const [{ details }] = await t`select get_commercial_details(${ed},${segment}) details`;
    return details;
  };
  const [whole, p3, p13] = [await read(), await read("p3"), await read("p13")];
  assert.equal(whole.events.length, 0);
  const p8 = whole.sales.filter((s) => s.collective);
  assert.equal(p8.length, 1);
  const [{ record }] = await t`select get_commercial_sale(${ed},${p8[0].id}) record`;
  assert.equal(record.occupants.length, 6);
  assert.equal(record.documentState, "pending_document");
  assert.equal(record.lots.length, 6);
  pass("P8 coletivo com seis ocupantes e documento pendente. Importações sem eventos artificiais");
  const initial = await reserve(both, [110001, 200002]);
  const contract = await sell(initial, 31003);
  const [after, local, other] = [await read(), await read("p3"), await read("p13")];
  for (const [before, now, amount, full] of [
    [whole, after, 341006, true],
    [p3, local, 110001, false],
    [p13, other, 200002, false],
  ]) {
    const sale = now.sales.find((s) => s.id === initial);
    assert.equal(now.sales.length, before.sales.length + 1);
    assert.equal(sale.completeScope, full);
    assert.equal(sale.lotCount, full ? 2 : 1);
    assert.equal(sale.attributedCents, full ? 310003 : amount);
    assert.equal(sale.contractCents, amount);
    assert.equal(now.totals.mixedDealsExcluded, full ? 0 : 1);
    assert.equal(now.totals.contractedCents - before.totals.contractedCents, amount);
    assert.equal(now.totals.feesCents - before.totals.feesCents, full ? 31003 : 0);
    assert.equal(now.events[0].signed, full ? 2 : 1);
  }
  pass("Dois códigos 23. Um contrato no consolidado e valores atribuíveis por segmento", {
    spaces: 310003,
    fees: 31003,
    contract: 341006,
    segments: [110001, 200002],
  });
  // Eventos de dias diferentes, em horário local da edição.
  await t`update deal_events set created_at=now()-interval '4 day' where deal_id=${initial}`;
  await t`select set_contract_status(${contract},'cancelado','Cancelamento de teste')`;
  const cancelled = await read();
  assert.equal(
    cancelled.lots.filter((l) => both.includes(l.id) && l.status === "disponivel").length,
    2,
  );
  assert.equal(cancelled.totals.contractedCents, whole.totals.contractedCents);
  assert.equal(cancelled.events.at(-1).cancelled, 2);
  await t`update deal_events set created_at=now()-interval '2 day' where deal_id=${initial} and to_status='cancelada'`;
  const next = await reserve(both, [110002, 200003]);
  await sell(next, 31001);
  await reserve([unit("p3", "24")], [10001], false);
  await reserve([unit("p3", "25")], [0]);
  await t`update spaces set blocked=true where id=${unit("p3", "26")}`;
  const [{ overview, map, deleted }] =
    await t`select get_commercial_overview(${ed}) overview,get_reconciled_lots(${ed},null,true) map,get_commercial_sale(${ed},${initial}) deleted`;
  assert.equal(deleted, null);
  const final = await read();
  assert.equal(final.sales.length, whole.sales.length + 1);
  assert.equal(final.totals.contractedCents, whole.totals.contractedCents + 341006);
  assert.deepEqual(
    final.events.map((e) => [e.signed, e.cancelled]),
    [
      [2, 0],
      [0, 2],
      [2, 0],
    ],
  );
  const group = map.filter((l) => both.includes(l.id));
  assert.equal(group.length, 2);
  assert.ok(group[0].saleGroupKey && group[0].saleGroupKey === group[1].saleGroupKey);
  assert.ok(group.every((l) => l.deal.id === next));
  const totals = rollup(map);
  for (const key of ["sold", "available", "reserved", "negotiating", "blocked"]) {
    assert.ok(totals[key] > 0);
    assert.equal(overview.overall[key], totals[key]);
  }
  assert.equal(final.totals.negotiationCount, 2);
  assert.equal(final.totals.negotiatingCents, 10001);
  pass(
    "Cancelamento, nova venda, cinco situações, reserva de valor zero e série de três datas",
    totals,
  );
  if (loadBrowser) {
    const browser = await launch();
    const { go, p, close, errors, snap } = await lab(browser, { compact: true });
    try {
      const functions = {
        get_commercial_overview: async () => overview,
        get_commercial_details: async (args) => read(args.p_segment ?? null),
        get_reconciled_lots: async (args) =>
          map.filter((l) => !args.p_segment || l.segmentKey === args.p_segment),
        get_reconciled_sale: async (args) =>
          (await t`select get_reconciled_sale(${ed},${args.p_deal_id}) sale`)[0].sale,
      };
      await p.route("**/rest/v1/rpc/*", async (route) => {
        const req = route.request(),
          key = new URL(req.url()).pathname.split("/").pop();
        if (req.method() !== "POST" || !Object.hasOwn(functions, key)) return route.fallback();
        const args = req.postDataJSON();
        assert.equal(args.p_edition_id, ed);
        await route.fulfill({
          json: await functions[key](args),
          headers: { "access-control-allow-origin": "*" },
        });
      });
      await go("/dashboard-comercial?segmento=p3");
      await p.getByText(/Uma venda abrange/).waitFor();
      const plot = p.getByRole("slider", { name: /Unidades por data/ });
      await plot.press("Home");
      assert.equal(await plot.getAttribute("aria-valuenow"), "1");
      await plot.press("ArrowRight");
      assert.equal(await plot.getAttribute("aria-valuenow"), "2");
      await p.getByText("Ver tabela por data").click();
      assert.equal(await p.locator(".cd-history tbody tr").count(), 3);
      await p.locator(".cd-history").scrollIntoViewIfNeeded();
      await snap("historico-misto");
      await go("/mapa/pavilhoes/3/interior?lote=23");
      await p.getByRole("button", { name: "Planta", exact: true }).click();
      const card = p.locator(".im-unit:visible").first();
      await card.getByText(/Neste pavilhão/).waitFor();
      await card.getByText("Ver todas (2)").click();
      const link = card.getByRole("link", { name: /23 em Pavilhão 13/ });
      await link.waitFor();
      assert.ok(p.url().includes("pavilhoes/3/"));
      await snap("venda-mista");
      await link.click();
      await p.waitForURL(/pavilhoes\/13\/interior/);
      await card.locator("h2").filter({ hasText: "Módulo 23" }).waitFor();
      await card.getByText(/Marcenaria Central/).waitFor();
      await p.goBack();
      await p.waitForURL(/pavilhoes\/3\/interior/);
      await card.getByText(/Marcenaria Central/).waitFor();
      pass("Navegação explícita P3 → P13 → P3, série por teclado e tabela");
      assert.deepEqual(errors, []);
    } catch (e) {
      await snap("erro-misto");
      throw e;
    } finally {
      await close();
      await browser.close();
    }
  }
  throw rollback;
}
try {
  await assertSandbox();
  await assert.rejects(db.begin(run), (e) => {
    if (e !== rollback) throw e;
    return true;
  });
  assert.equal(
    Number(
      (await db`select count(*) total from companies where trade_name='Marcenaria Central'`)[0]
        .total,
    ),
    0,
  );
  pass("Rollback confirmado");
  report("mista", steps);
} finally {
  await db.end();
}
