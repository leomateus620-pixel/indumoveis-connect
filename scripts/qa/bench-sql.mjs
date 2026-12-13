// Dois corpos do RPC, a mesma fotografia, nenhum dado de empresa no relatório.
// Executar só no clone descartável. As duas funções de ensaio somem no rollback.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { A, assertSandbox, db, report } from "./isolated.mjs";

const source = (file, alias) => {
  const sql = readFileSync("drizzle/migrations/" + file, "utf8");
  const target = "create or replace function public.get_commercial_details(";
  const start = sql.indexOf(target);
  const end = sql.indexOf("end $$;", start);
  assert.ok(start >= 0 && end > start);
  return sql.slice(start, end + 7).replace(target, "create function qa_clock." + alias + "(");
};
const elapsed = (start) => Math.round((performance.now() - start) * 10) / 10;
const percentile = (times) => [...times].sort((a, b) => a - b)[Math.ceil(times.length * 0.75) - 1];
const rollback = new Error("Reverter funções auxiliares");
const results = {
  profile: "admin",
  database: "isolado",
  phase: ["0006", "0015"],
  samples: {},
  scopes: [],
};
function same(previous, next, key = "") {
  if (previous && typeof previous === "object") {
    assert.ok(next && typeof next === "object", key);
    if (Array.isArray(previous)) assert.equal(previous.length, next.length, key);
    for (const name of Object.keys(previous)) same(previous[name], next[name], key + "." + name);
  } else {
    assert.ok(isDeepStrictEqual(previous, next), "Diferença em " + key);
  }
}
try {
  await assertSandbox();
  await db.begin("isolation level repeatable read", async (t) => {
    const [edition] =
      await t`select id,name,transaction_timestamp() at,txid_current_snapshot()::text snapshot from editions where is_active`;
    results.snapshot = edition;
    await t.unsafe(source("0006_commercial_sale_records.sql", "before_details"));
    await t.unsafe(source("0015_commercial_scope.sql", "after_details"));
    await t`grant usage on schema qa_clock to authenticated`;
    await t`select set_config('request.jwt.claim.sub',${A},true)`;
    await t`set local role authenticated`;
    const [{ o }] = await t`select public.get_commercial_overview(${edition.id}) o`;
    for (const key of [null, ...o.segments.map((s) => s.key)]) {
      const label = key ?? "overall";
      const rounds = !key || key === "p3" ? 7 : 1;
      const beforeMs = [],
        afterMs = [];
      for (let i = 0; i < rounds; i++) {
        const sample = async (before) => {
          const start = performance.now();
          const [row] = before
            ? await t`select qa_clock.before_details(${edition.id},${key}) data`
            : await t`select qa_clock.after_details(${edition.id},${key}) data`;
          if (i > 0) (before ? beforeMs : afterMs).push(elapsed(start));
          return row.data;
        };
        const [a, b] =
          i % 2 === 0
            ? [await sample(true), await sample(false)]
            : [await sample(false), await sample(true)].reverse();
        same(a, b, label);
        if (i === 0)
          results.scopes.push({
            key: label,
            lots: b.lots.length,
            sales: b.sales.length,
            changedFields: 0,
          });
      }
      if (beforeMs.length)
        results.samples[label] = {
          beforeMs,
          afterMs,
          p75Before: percentile(beforeMs),
          p75After: percentile(afterMs),
        };
      console.log(
        label,
        results.samples[label]?.p75Before ?? "—",
        results.samples[label]?.p75After ?? "—",
      );
    }
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
  const [{ gone }] =
    await db`select to_regprocedure('qa_clock.before_details(uuid,text)') is null and to_regprocedure('qa_clock.after_details(uuid,text)') is null gone`;
  assert.ok(gone);
  report("tempos-sql", results);
} finally {
  await db.end();
}
