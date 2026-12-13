// Esta prova usa exclusivamente a base preparada e descartável. Os IDs das
// exceções ficam no diretório privado de evidência, fora do console e do Git.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { ENTITIES } from "../../src/features/commercial-map/data/territory.ts";
import { commercialSegmentKeys } from "../../src/lib/commercial.ts";
import { diffById, rollup, sumCents } from "./commercial-compare.mjs";
import { db, profiles, A, assertSandbox, report } from "./isolated.mjs";
const proof = {
  scope: "Edição ativa · todas as situações · banco isolado",
  profiles: [],
  segments: {},
  exceptions: {},
  differences: [],
};
function check(label, expected, actual) {
  const differences = diffById(expected, actual);
  if (Object.values(differences).some((items) => items.length))
    proof.differences.push({ label, ...differences });
}
function expectRecord(label, id, expected, actual) {
  const fields = Object.keys(expected).filter((k) => !isDeepStrictEqual(expected[k], actual?.[k]));
  if (fields.length) proof.differences.push({ label, id, fields });
}
function project(lot) {
  const { id, segmentKey, code, environmentId, geometryId, areaM2, areaPending } = lot;
  return {
    id,
    segmentKey,
    code,
    environmentId,
    geometryId,
    areaM2,
    areaPending,
    pricingState: "no_tariff",
    cornerState: null,
    deal: null,
    status: lot.status === "disponivel" ? "disponivel" : "indisponivel",
  };
}
const withoutGroup = ({ saleGroupKey: _, ...rest }) => rest;

async function validate() {
  await assertSandbox();
  await db.begin("isolation level repeatable read read only", async (t) => {
    const [snapshot] =
      await t`select id,name,year,timezone,transaction_timestamp() at_utc,txid_current_snapshot()::text snapshot,current_setting('transaction_read_only') mode from editions where is_active`;
    assert.equal(snapshot.mode, "on");
    const ed = snapshot.id;
    proof.edition = snapshot;
    await t`select set_config('request.jwt.claim.sub',${A},true)`;
    const source =
      await t`select f.space_id id,f.segment_key "segmentKey",f.lot_code code,f.environment_id "environmentId",f.geometry_id "geometryId",
 f.area_m2::text "areaM2",f.area_pending "areaPending",f.commercial_status "status",f.pricing_state "pricingState", f.corner_state "cornerState",
 f.tariff_cents::text "tariffCents",f.gross_cents::text "grossCents",r.reference_cents::text "referenceCents",f.pricing_basis "pricingBasis",f.price_source "priceSource",
 f.policy_version "policyVersion",f.policy_source "policySource",case when d.id is not null then
 jsonb_build_object('id',d.id,'status',d.status,'companyName',c.trade_name,'spacePriceCents',ds.price_cents) end deal
 from commercial_lot_facts_v f
 left join deals d on d.id=f.active_deal_id and d.edition_id=f.edition_id
 left join deal_spaces ds on ds.deal_id=d.id and ds.space_id=f.space_id
 left join companies c on c.id=d.company_id
 left join historical_external_reference_prices r on r.space_id=f.space_id and r.edition_id=f.edition_id
 where f.edition_id=${ed} order by f.space_id`;
    const canonical = source.map((row) => ({
      ...row,
      ...Object.fromEntries(
        ["areaM2", "tariffCents", "grossCents", "referenceCents"].map((k) => [
          k,
          row[k] == null ? null : Number(row[k]),
        ]),
      ),
    }));
    const states =
      await t`select id,commercial_status status,active_deal_id deal,is_demo from space_status_v where edition_id=${ed}`;
    const registered = new Set(source.map((r) => r.id));
    proof.exceptions.outside = states
      .filter((s) => !registered.has(s.id))
      .map(({ id, is_demo }) => ({ id, is_demo }));
    check(
      "space_status_v",
      canonical.map((r) => ({ id: r.id, status: r.status, deal: r.deal?.id ?? null })),
      states
        .filter((s) => registered.has(s.id))
        .map(({ id, status, deal }) => ({ id, status, deal })),
    );
    const sales =
      await t`select s.id,s.number,s.origin,s.space_cents::text space,s.contract_cents::text total,s.occupants,
   s.company_id,s.contract_id,s.closed_area_m2::text area,s.quoted_cents::text quoted,
   coalesce(nullif(c.trade_name,''),c.legal_name) as company,
   jsonb_agg(jsonb_build_object('id',ds.space_id,'segment',f.segment_key,'price',ds.price_cents,'code',f.lot_code)) as members
 from commercial_sale_records_v s join companies c on c.id=s.company_id join deal_spaces ds on ds.deal_id=s.id
 left join commercial_lot_facts_v f on f.edition_id=s.edition_id and f.space_id=ds.space_id
 where s.edition_id=${ed} group by s.id,s.number,s.origin,s.space_cents,s.contract_cents,s.occupants,s.company_id,s.contract_id,
 s.closed_area_m2,s.quoted_cents,c.trade_name,c.legal_name`;
    check(
      "venda ativa",
      canonical
        .filter((l) => l.status === "vendido")
        .map((l) => ({ id: l.id, deal: l.deal?.id, price: l.deal?.spacePriceCents })),
      sales.flatMap((s) =>
        s.members.filter((m) => m.segment).map((m) => ({ id: m.id, deal: s.id, price: m.price })),
      ),
    );
    const pending = canonical.filter(
      (l) =>
        l.areaM2 == null || l.grossCents == null || l.areaPending || l.cornerState === "pending",
    );
    proof.exceptions.unitData = pending.map((l) => ({
      id: l.id,
      segment: l.segmentKey,
      code: l.code,
      area: l.areaM2 == null,
      price: l.grossCents == null,
      corner: l.cornerState === "pending",
      available: l.status === "disponivel",
    }));
    const role = async (id) => {
      await t`select set_config('request.jwt.claim.sub',${id},true)`;
    };
    await t.unsafe("set local role authenticated");
    // Mesmo SELECT que o administrador pode repetir em uma sessão de leitura.
    const readOnly = readFileSync(new URL("./consulta-comercial.sql", import.meta.url), "utf8");
    const [{ report: audit }] = await t.unsafe(readOnly);
    assert.equal(audit.editionId, ed);
    assert.equal(audit.readOnly, "on");
    assert.equal(audit.snapshot, snapshot.snapshot);
    assert.equal(audit.list, canonical.length);
    assert.equal(audit.map, canonical.length);
    assert.equal(audit.sales, sales.length);
    assert.equal(audit.groups, sales.length);
    assert.deepEqual(audit.differences, []);
    assert.deepEqual(audit.metrics, []);
    assert.equal(audit.outside.length, proof.exceptions.outside.length);
    const ids = (rows) => rows.map((r) => r.id).sort();
    assert.deepEqual(ids(audit.review), ids(pending));
    proof.readOnly = {
      metrics: audit.metrics.length,
      differences: audit.differences.length,
      review: audit.review.length,
      denied: 0,
    };
    const [{ overview }] = await t`select get_commercial_overview(${ed}) overview`;
    const plans =
      await t`select pavilion_number n,get_pavilion_interior(edition_id,pavilion_number,revision) as plan from pavilion_plan_revisions where edition_id=${ed} and is_current`;
    const geometry = ENTITIES.filter((e) => e.kind === "lot");
    const interiors = plans.flatMap(({ n, plan }) => {
      assert.equal(plan.editionId, ed);
      return plan.environments
        .filter((e) => e.kind === "commercial")
        .map((e) => ({ id: e.id, code: e.code, segmentKey: "p" + n, parts: e.parts.length }));
    });
    const outdoor = canonical.filter((l) => l.geometryId != null);
    const indoor = canonical.filter((l) => l.environmentId != null);
    check(
      "desenho interno",
      interiors.map(({ id, code, segmentKey }) => ({ id, code, segmentKey })),
      indoor.map((l) => ({ id: l.environmentId, code: l.code, segmentKey: l.segmentKey })),
    );
    check(
      "desenho externo",
      geometry.map((e) => ({ id: e.id })),
      outdoor.map((l) => ({ id: l.geometryId })),
    );
    const unmapped = canonical
      .filter(
        (l) =>
          !!l.environmentId === !!l.geometryId ||
          !(
            interiors.some((e) => e.id === l.environmentId && e.parts > 0) ||
            geometry.some(
              (e) =>
                e.id === l.geometryId &&
                e.polygon.length >= 3 &&
                (!e.numbers || e.numbers.includes(Number(l.code))),
            )
          ),
      )
      .map((l) => l.id);
    if (unmapped.length) proof.differences.push({ label: "sem mapeamento único", unmapped });
    proof.drawing = {
      interior: indoor.length,
      external: outdoor.length,
      multipart: interiors.filter((e) => e.parts > 1).length,
      parts: interiors.reduce((n, e) => n + e.parts, 0),
      unmapped,
    };
    const [{ deals }] =
      await t`select jsonb_agg(get_commercial_sale(${ed},id)) as deals from unnest(${sales.map((s) => s.id)}::uuid[]) as x(id)`;
    for (const sale of sales) {
      const full = deals.find((r) => r?.id === sale.id);
      expectRecord(
        "contrato",
        sale.id,
        {
          contractNumber: sale.number,
          origin: sale.origin,
          spaceCents: Number(sale.space),
          contractCents: Number(sale.total),
          feesCents: Number(sale.total) - Number(sale.space),
          companyId: sale.company_id,
          companyName: sale.company,
          contractId: sale.contract_id,
          occupants: sale.occupants,
          ...(sale.area ? { areaM2: Number(sale.area) } : {}),
        },
        full,
      );
      check(
        "unidades da venda",
        sale.members.map((m) => ({ id: m.id, price: m.price, segment: m.segment, code: m.code })),
        (full?.lots ?? []).map((m) => ({
          id: m.id,
          price: m.allocatedCents,
          segment: m.segmentKey,
          code: m.code,
        })),
      );
    }
    let whole;
    for (const segment of [null, ...commercialSegmentKeys]) {
      const key = segment ?? "overall";
      const rows = canonical.filter((l) => !segment || l.segmentKey === segment);
      const totals = rollup(rows);
      const reference = segment
        ? overview.segments.find((s) => s.key === segment)
        : overview.overall;
      expectRecord("indicadores", key, totals, reference);
      const [{ details, map }] =
        await t`select get_commercial_details(${ed},${segment}) details,get_map_lots(${ed},${segment}) map`;
      check(key + " · fatos × lista", rows, details.lots);
      check(key + " · lista × mapa", details.lots, map.map(withoutGroup));
      if (!segment) whole = details;
      else
        check(
          key + " · lista × consolidado",
          rows,
          whole.lots.filter((l) => l.segmentKey === segment),
        );
      const byKey = new Map(),
        byDeal = new Map();
      for (const lot of map) {
        const sold = lot.status === "vendido";
        if (sold !== !!lot.saleGroupKey || (sold && !lot.deal))
          proof.differences.push({ label: "vínculo opaco", id: lot.id });
        if (!sold || !lot.deal) continue;
        if (
          (byKey.has(lot.saleGroupKey) && byKey.get(lot.saleGroupKey) !== lot.deal.id) ||
          (byDeal.has(lot.deal.id) && byDeal.get(lot.deal.id) !== lot.saleGroupKey)
        )
          proof.differences.push({ label: "grupo divergente", id: lot.id });
        byKey.set(lot.saleGroupKey, lot.deal.id);
        byDeal.set(lot.deal.id, lot.saleGroupKey);
      }
      const scope = sales.flatMap((s) => {
        const local = s.members.filter((m) => !segment || m.segment === segment);
        if (!local.length) return [];
        const wholeSale = local.length === s.members.length;
        const attributed = sumCents(local.map((m) => m.price));
        return [
          {
            id: s.id,
            origin: s.origin,
            companyName: s.company,
            contractNumber: s.number,
            lotCount: local.length,
            completeScope: wholeSale,
            contractCents: wholeSale ? Number(s.total) : attributed,
            attributedCents: attributed,
            collective: (s.occupants?.length ?? 0) > 1,
            space: wholeSale ? Number(s.space) : attributed,
            fees: wholeSale ? Number(s.total) - Number(s.space) : null,
          },
        ];
      });
      const summary = scope.map(({ space: _, fees: __, ...rest }) => rest);
      check(
        key + " · vendas",
        summary,
        details.sales.map(({ documentState: _, ...rest }) => rest),
      );
      const amounts = {
        contractedCents: sumCents(scope.map((s) => s.contractCents)),
        spaceCents: sumCents(scope.map((s) => s.space)),
        feesCents: sumCents(scope.map((s) => s.fees)),
        mixedDealsExcluded: scope.filter((s) => !s.completeScope).length,
      };
      expectRecord("centavos", key, amounts, details.totals);
      proof.segments[key] = {
        ...totals,
        ...details.totals,
        inventory: rows.length,
        map: map.length,
        list: details.lots.length,
        sales: scope.length,
        groups: byKey.size,
        collective: scope.filter((s) => s.collective).length,
        events: details.events.length,
        missingArea: rows.length - totals.areaKnownCount,
        missingPrice: rows.length - totals.pricedCount,
        missingAvailablePrice: totals.available - totals.availablePricedCount,
        corner: rows.filter((l) => l.cornerState === "pending").length,
      };
    }
    proof.profiles.push({
      role: "admin",
      read: canonical.length,
      sales: sales.length,
      scope: "mapa, empresas, financeiro, contratos e comercial",
    });
    for (const profile of profiles.slice(1)) {
      await role(profile.id);
      assert.equal((await t.unsafe(readOnly)).length, 0);
      proof.readOnly.denied++;
      const [grants] =
        await t`select can_read('mapa') mapa,can_read('comercial') comercial,can_read('financeiro') financeiro,can_read('empresas') empresas,can_read('contratos') contratos`;
      const denied = async (query) => {
        await assert.rejects(t.savepoint(query), (e) => e.code === "42501");
      };
      await denied((q) => q`select get_commercial_overview(${ed})`);
      await denied((q) => q`select get_commercial_details(${ed},null)`);
      await denied((q) => q`select get_commercial_sale(${ed},${sales[0].id})`);
      if (!grants.mapa) await denied((q) => q`select get_map_lots(${ed},null)`);
      else {
        const [{ map, list }] =
          await t`select get_map_lots(${ed},null) map,get_commercial_lots(${ed},null) list`;
        const masked = canonical.map(project);
        check("máscara da lista · " + profile.role, masked, list);
        const truth = new Map(canonical.map((l) => [l.id, l]));
        const expected = masked.map((l) =>
          truth.get(l.id).status === "vendido" ? { ...l, status: "vendido" } : l,
        );
        check("máscara do mapa · " + profile.role, expected, map.map(withoutGroup));
        const grouping = new Map(),
          reverse = new Map();
        for (const lot of map) {
          const deal = truth.get(lot.id).deal?.id;
          if (lot.status !== "vendido") {
            assert(!lot.saleGroupKey);
            continue;
          }
          assert.ok(lot.saleGroupKey && lot.saleGroupKey !== deal);
          assert(!grouping.has(deal) || grouping.get(deal) === lot.saleGroupKey);
          assert(!reverse.has(lot.saleGroupKey) || reverse.get(lot.saleGroupKey) === deal);
          grouping.set(deal, lot.saleGroupKey);
          reverse.set(lot.saleGroupKey, deal);
        }
      }
      proof.profiles.push({
        role: profile.role ?? "sem papel",
        grants,
        read: grants.mapa ? canonical.length : 0,
        dashboard: false,
        sale: false,
      });
    }
  });
}
try {
  await validate();
  report("conciliacao-privada", proof);
  const { exceptions, differences, ...safe } = proof;
  report("conciliacao", {
    ...safe,
    exceptions: exceptions.unitData.length,
    outside: exceptions.outside.length,
    disagreements: differences.length,
  });
  console.log(
    "Recortes",
    Object.keys(proof.segments).length,
    "Perfis",
    proof.profiles.length,
    "Divergências",
    proof.differences.length,
  );
  assert.equal(proof.differences.length, 0, "Consulte a evidência privada");
} finally {
  await db.end();
}
