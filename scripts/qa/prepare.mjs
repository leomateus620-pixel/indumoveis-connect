// Usar uma cópia descartável, já migrada e sem usuários ou movimentos.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { db, profiles, A } from "./isolated.mjs";

try {
  await db.begin(async (t) => {
    const [base] =
      await t`select (select count(*) from auth.users)+(select count(*) from deals)+(select count(*) from activities) as rows, to_regclass('_test_migrations') as lab`;
    assert.equal(Number(base.rows), 0);
    assert(base.lab, "Ambiente de laboratório não identificado");
    await t.unsafe(`create or replace function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
 create or replace function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role',current_role)$$;
 create schema qa_clock;
 create table qa_clock.test_clock(at timestamptz not null);
 insert into qa_clock.test_clock values('2026-12-13 16:00:00-03');
 create function qa_clock.now() returns timestamptz language sql stable as $$select at from qa_clock.test_clock$$;
 -- Somente o clone de teste resolve now() no relógio controlado. Não há parâmetro
 -- de relógio ou alteração de search_path nas funções em produção.
 do $clock$
 declare fn regprocedure;
 begin
  for fn in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in (
    'claim_due_reminders','claim_notification_events','prepare_agenda_event','claim_agenda_push_batch',
    'start_agenda_push','finish_agenda_push','claim_google_sync_batch','register_push_device','revoke_push_device'
  ) loop execute format('alter function %s set search_path=qa_clock,pg_catalog,public',fn); end loop;
 end $clock$;
 alter table agenda_push_deliveries alter column next_attempt_at set default qa_clock.now();
 alter table push_devices alter column last_seen_at set default qa_clock.now();
 alter table google_sync_outbox alter column next_attempt_at set default qa_clock.now();
 alter table notification_events alter column created_at set default qa_clock.now();
 notify pgrst, 'reload schema';`);
    const [{ id: ed }] = await t`select id from editions where is_active`;
    for (const { id, full_name, email, role } of profiles) {
      await t`insert into auth.users(id,email,raw_user_meta_data) values(${id},${email},${t.json({ full_name })})`;
      await t`insert into profiles(id,full_name,email) values(${id},${full_name},${email})`;
      if (role) await t`insert into user_roles(user_id,role) values(${id},${role})`;
    }
    await t`select set_config('request.jwt.claim.sub',${A},true)`;
    const stock = JSON.parse(
      readFileSync("docs/validation/mapa-vendas/estoque-teste.json", "utf8"),
    );
    // Massa fictícia para a revisão pública. As referências 9xx são exclusivas do ensaio.
    const prices = {
      p3: [9720000, 534000],
      external: [8320524, 1753400],
      p1: [9920000, 275000],
      automobile: [2012000, 52000],
      p8: [6750000, 0],
      p13: [5231000, 300000],
    };
    prices.p12 = [63172632, 3375000].map(
      (v, i) => v - Object.values(prices).reduce((s, p) => s + p[i], 0),
    );
    const rows = [];
    let index = 5;
    const buyerNames = [
      "Lumina Design",
      "Madeiras do Sul",
      "Casa Modelo",
      "Norte Ambientes",
      "Ateliê Horizonte",
      "Oficina Serra",
      "Estúdio Carvalho",
      "Vértice Arquitetura",
      "Horizonte Mobiliário",
      "Casa Clara",
      "Estofados Linha Nova",
      "Plural Interiores",
      "Vale das Araucárias",
      "Nativa Decoração",
      "Grupo Entrelinhas",
      "Ponto & Plano",
      "Casa Formas",
    ];
    for (const [s, groups] of Object.entries(stock)) {
      const sales = Object.entries(groups).filter(([g]) => g !== "disponivel");
      const rest = [...prices[s]];
      if (s === "p3") {
        rest[0] -= 484000;
        rest[1] -= 57000;
      }
      if (s === "external") {
        rest[0] -= 610528;
        rest[1] -= 121000;
      }
      let units = sales.reduce((n, [g, c]) => n + (["34", "24"].includes(g) ? 0 : c.length), 0);
      for (const [g, codes] of sales) {
        const focus = g === "34" || g === "24";
        const [sum, fees] =
          g === "34"
            ? [484000, 57000]
            : g === "24"
              ? [610528, 121000]
              : rest.map((v) => Math.round((v * codes.length) / units));
        if (!focus) {
          rest[0] -= sum;
          rest[1] -= fees;
          units -= codes.length;
        }
        const ref = String(900 + Number(g)) + "/2027";
        const area = s === "external" || s === "automobile" ? "exterior" : s;
        const name =
          g === "34"
            ? "Horizonte Indústria e Comércio"
            : g === "24"
              ? "Estrada Veículos"
              : s === "p8"
                ? "Coletivo Construir"
                : buyerNames[Number(g) % buyerNames.length] + " " + g;
        const item = {
          area,
          sheet: area,
          row: index++,
          kind: "sale",
          buyer: name,
          contract_key: ref,
          reference: ref,
          lots: codes.map(Number),
          lot_text: codes.join(" / "),
          sold_cents: sum,
          quoted_cents: sum,
          total_cents: sum + fees,
          fees: fees ? { ppci: fees } : {},
          issues: [],
        };
        if (g === "24")
          Object.assign(item, { area_closed: "454", unit_cents: 1800, quoted_cents: 817200 });
        if (g === "34") Object.assign(item, { area_closed: "20", quoted_cents: 530000 });
        if (s === "p8") {
          const areas =
            await t`select area_m2::text area,lot_code code from commercial_lot_facts_v where segment_key='p8' and area_m2 is not null`;
          Object.assign(item, {
            kind: "collective",
            sheet: "Resumo",
            occupancies: areas.map((r) => r.code),
          });
          rows.push(
            ...areas.map(({ area, code }) => ({
              ...item,
              kind: "occupancy",
              area_closed: area,
              contract_key: null,
              reference: null,
              row: index++,
              lot_text: code,
              buyer: "Participante " + code,
              lots: [Number(code)],
              quoted_cents: item.total_cents / areas.length,
            })),
          );
        }
        rows.push(item);
      }
    }
    const hash = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
    const [{ id }] =
      await t`select stage_historical_sales(${ed},${hash},null,${rows.length},${t.json(rows)},true) id`;
    const [{ report }] = await t`select report_historical_sales(${id}) report`;
    for (const row of report.rows) {
      if (row.status !== "apta") {
        if (row.status !== "pendente") console.log(row.status, row.reason);
        continue;
      }
      const [{ result }] = await t`select apply_historical_sale(${row.id}) result`;
      assert.equal(result.status, "importada", result.reason);
    }
    const [{ ov, details }] =
      await t`select get_commercial_overview(${ed}) ov,get_commercial_details(${ed}) details`;
    console.log([
      ov.overall,
      details.sales.length,
      details.totals,
      ov.segments.map((x) => [x.key, x.total, x.sold]),
    ]);
    assert.equal(details.sales.length, 68);
    assert.equal(ov.overall.sold, 398);
    assert.equal(details.totals.contractedCents, 66547632);
  });
} finally {
  await db.end();
}
