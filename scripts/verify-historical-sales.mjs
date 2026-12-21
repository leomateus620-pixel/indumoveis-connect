// Use a disposable, migrated PostgreSQL with the 2027 stock and no deals.
// HISTORICAL_SALES_TEST_DB=postgres://postgres@127.0.0.1:55483/indumoveis_verify node scripts/verify-historical-sales.mjs
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import postgres from "postgres";

const target = new URL(process.env.HISTORICAL_SALES_TEST_DB ?? "http://invalid");
assert(["localhost", "127.0.0.1", "[::1]"].includes(target.hostname), "Use PostgreSQL local.");
assert(["postgres:", "postgresql:"].includes(target.protocol));
const sql = postgres(target.href, { max: 3, onnotice() {} });

function source(area, row, reference, lots, sold, total, extra = {}) {
  return {
    sheet: area,
    row,
    area,
    kind: "sale",
    contract_key: reference,
    reference,
    lot_text: lots.join(" / "),
    buyer: `Expositor de teste ${row}`,
    lots,
    quoted_cents: sold,
    sold_cents: sold,
    total_cents: total,
    fees: {},
    issues: [],
    ...extra,
  };
}

async function stage(t, ed, rows) {
  const hash = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  const [{ id }] = await t`select public.stage_historical_sales(
    ${ed}, ${hash}, null, ${rows.length}, ${t.json(rows)}) as id`;
  const [{ report }] = await t`select public.report_historical_sales(${id}) report`;
  return { id, report };
}

const [edition] = await sql`select id from public.editions where year=2027 and is_active`;
const ed = edition.id;
const [{ count: initialDeals }] =
  await sql`select count(*)::int as count from public.deals where edition_id=${ed}`;
assert.equal(initialDeals, 0, "Use um banco de teste sem vendas");

try {
  const rollback = new Error("rollback fixtures");
  try {
    await sql.begin(async (t) => {
      const admin = randomUUID();
      const reader = randomUUID();
      await t`insert into auth.users(id) values (${admin}),(${reader})`;
      await t`insert into public.user_roles(user_id,role) values (${admin},'admin'),(${reader},'consulta')`;
      await t`insert into storage.buckets(id,name,public) values('documents','documents',false) on conflict do nothing`;
      await t`select set_config('request.jwt.claim.sub',${admin},true)`;
      const p12 = [
        ...Array.from({ length: 15 }, (_, i) => i + 37),
        ...Array.from({ length: 15 }, (_, i) => i + 106),
      ];
      const records = [
        source("p12", 7, "81/2027", p12, 2124001, 2129001, { area_closed: "90" }),
        source("exterior", 8, "82/2027", [9, 10], 812000, 922000, {
          area_closed: "406",
          quoted_cents: 771400,
          unit_cents: 1900,
          fees: { ppci: 110000 },
        }),
        source("exterior", 9, "83/2027", [3], 0, 91000, {
          tax_review: "11222333000181",
          fees: { ppci: 91000 },
          payment_text: "Condição da origem",
        }),
        source("p1", 10, "84/2027", [1], 10000, 10000),
        source("p1", 11, "84/2027", [2], 10000, 10000),
      ];
      const batch = await stage(t, ed, records);
      assert.equal((await stage(t, ed, records)).id, batch.id);
      assert.deepEqual(batch.report.rows.map(({ status }) => status).sort(), [
        "apta",
        "apta",
        "apta",
        "conflitante",
        "conflitante",
      ]);
      assert.equal((await t`select count(*)::int as count from public.deals`)[0].count, 0);
      for (const row of batch.report.rows.filter((row) => row.status === "apta")) {
        const [{ result }] = await t`select public.apply_historical_sale(${row.id}) result`;
        assert.equal(result.status, "importada");
        assert.equal(
          (await t`select public.apply_historical_sale(${row.id})->>'status' status`)[0].status,
          "existente",
        );
      }
      const reordered = await stage(
        t,
        ed,
        records.toReversed().map((row, i) => ({
          ...row,
          row: i + 17,
          tax_candidate: row.contract_key === "83/2027" ? "11222333000181" : null,
        })),
      );
      assert.equal(reordered.report.rows.filter((row) => row.status === "existente").length, 3);
      assert(reordered.report.rows.some((row) => row.reason === "revisao_cadastral"));

      const [{ lots, details }] = await t`select public.get_commercial_lots(${ed},'p12') lots,
        public.get_commercial_details(${ed},null) details`;
      const record = lots.find((lot) => lot.code === "40").deal.id;
      assert.equal(lots.find((lot) => lot.code === "112").deal.id, record);
      const [{ sale, expenses, outside }] =
        await t`select public.get_commercial_sale(${ed},${record}) sale,
        (select public.get_commercial_sale(${ed},deal_id) from public.contracts where number='83/2027') expenses,
        public.get_commercial_details(${ed},'external') outside`;
      assert.equal(sale.lots.length, 30);
      assert.equal(sale.areaM2, 90);
      assert.equal(
        sale.lots.reduce((n, lot) => n + lot.allocatedCents, 0),
        2124001,
      );
      assert.equal(sale.documentState, "pending_document");
      assert.equal(expenses.spaceCents, 0);
      assert.equal(expenses.feesCents, 91000);
      assert.equal(outside.sales.length, 2);
      assert.equal(outside.totals.contractedCents, 1013000);
      assert.equal(details.totals.contractedCents, 3142001);
      assert.equal(details.events.length, 0);
      assert.equal(
        (await t`select count(*)::int as count from public.historical_external_reference_prices`)[0]
          .count,
        2,
      );
      assert.equal((await t`select count(*)::int as count from public.installments`)[0].count, 0);
      const [savedParty] =
        await t`select c.tax_id from public.companies c join public.contracts ct on ct.company_id=c.id where ct.number='83/2027'`;
      assert.equal(savedParty.tax_id, null);

      await assert.rejects(
        t.savepoint(
          (s) => s`select public.attest_historical_sale(
        ${record},null,'2026-12-01','Evidência de teste')`,
        ),
        /Anexe o PDF/,
      );
      const [{ attachment }] = await t`select public.begin_guided_sale_attachment(
        ${ed},'Evidência privada de teste.pdf','application/pdf',256,${randomUUID()}) attachment`;
      await t`insert into storage.objects(bucket_id,name) values ('documents',${attachment.storage_path})`;
      await t`select public.attest_historical_sale(${record},${attachment.id},'2026-12-01','Evidência de teste')`;
      const [{ historical }] = await t`select public.get_guided_sale(${record}) historical`;
      assert.equal(historical.signature.documentId, attachment.id);
      assert.equal(historical.actualSignedOn, "2026-12-01");

      const [{ id: nextLot }] = await t`select space_id id from public.commercial_lot_facts_v
        where edition_id=${ed} and segment_key='p12' and lot_code='73'`;
      const payment = {
        method: "pix",
        mode: "a_vista",
        installmentCount: 1,
        firstDueOn: "2027-03-30",
      };
      const [{ quote }] = await t`select public.preview_guided_sale(
        ${ed},array[${nextLot}]::uuid[],'{}',${t.json(payment)}) quote`;
      const [{ next }] = await t`select public.save_guided_sale(${ed},array[${nextLot}]::uuid[],
        '{}',${t.json(payment)},${quote.quoteFingerprint},${sale.companyId},null,${randomUUID()}) next`;
      const [{ pdf }] = await t`select public.begin_guided_sale_attachment(
        ${ed},'Contrato da nova venda.pdf','application/pdf',256,${randomUUID()}) pdf`;
      await t`insert into storage.objects(bucket_id,name) values ('documents',${pdf.storage_path})`;
      await t`select public.complete_guided_sale(${next.dealId},'PDF conferido',${pdf.id})`;
      const [{ dashboard, overview, linked }] =
        await t`select public.get_commercial_details(${ed},null) dashboard,
        public.get_commercial_overview(${ed}) overview, public.get_commercial_sale(${ed},${next.dealId}) linked`;
      assert.equal(dashboard.sales.length, 4);
      assert.equal(
        dashboard.totals.contractedCents,
        details.totals.contractedCents + quote.totalCents,
      );
      assert.equal(overview.overall.sold, 34);
      assert.equal(linked.companyId, sale.companyId);
      assert.equal(linked.contractId, next.contractId);
      assert.equal(linked.documentState, "attested");

      await t`select public.set_contract_status(${sale.contractId},'cancelado','Teste de cancelamento')`;
      const [{ reduced, previous }] =
        await t`select public.get_commercial_details(${ed},null) reduced,
        public.get_commercial_sale(${ed},${record}) previous`;
      assert.equal(previous, null);
      assert.equal(reduced.sales.length, 3);
      assert.equal(
        reduced.lots.find((lot) => lot.code === "40" && lot.segmentKey === "p12").status,
        "disponivel",
      );
      assert.equal(reduced.totals.contractedCents, 1013000 + quote.totalCents);

      await t`set local role authenticated`;
      await t`select set_config('request.jwt.claim.sub',${reader},true)`;
      const [{ limited }] = await t`select public.get_commercial_lots(${ed},'external') limited`;
      const masked = limited.find((lot) => lot.code === "03");
      assert.equal(masked.status, "indisponivel");
      assert.equal(masked.deal, null);
      assert.equal(masked.grossCents, undefined);
      await assert.rejects(
        t.savepoint((s) => s`select public.get_commercial_sale(${ed},${next.dealId})`),
        /administradores/,
      );
      await assert.rejects(
        t.savepoint((s) => s`select public.get_historical_sale_pending(${ed})`),
        /administradores/,
      );
      await assert.rejects(
        t.savepoint((s) => s`select * from public.historical_sale_rows`),
        /permission denied/,
      );
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
  console.log(
    "Verified reconciliation, cent allocation, identical/reordered retries, PDF, new sale, cancellation and reader access.",
  );

  const first = await stage(sql, ed, [source("p12", 6, "91/2027", [37], 10000, 10000)]);
  const second = await stage(sql, ed, [source("p12", 6, "92/2027", [37, 38], 20000, 20000)]);
  let announce;
  let release;
  const locked = new Promise((resolve) => {
    announce = resolve;
  });
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  const firstSale = sql.begin(async (t) => {
    const [{ result }] =
      await t`select public.apply_historical_sale(${first.report.rows[0].id}) result`;
    announce(result.status);
    await wait;
  });
  assert.equal(await Promise.race([firstSale, locked]), "importada");
  const secondSale = sql.begin(async (t) => {
    await t`set local application_name='historical-sale-competitor'`;
    await t`set local lock_timeout='5s'`;
    const [{ result }] =
      await t`select public.apply_historical_sale(${second.report.rows[0].id}) result`;
    return result;
  });
  try {
    let blocked = false;
    for (let attempt = 0; attempt < 50 && !blocked; attempt++) {
      const [waiting] = await sql`select exists(select from pg_stat_activity
        where application_name='historical-sale-competitor' and wait_event_type='Lock') as blocked`;
      blocked = waiting.blocked;
      if (!blocked) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert(blocked, "A segunda transação deve aguardar o estoque");
  } finally {
    release();
    await firstSale;
  }
  assert.equal((await secondSale).status, "conflitante");
  const [{ claims }] =
    await sql`select count(*)::int as claims from public.active_commercial_lot_claims where edition_id=${ed}`;
  assert.equal(claims, 1);
  console.log("Verified two concurrent sales and rollback of the entire conflicting group.");
} finally {
  await sql.end();
}
