// Somente em cluster descartável e migrado (guarda de loopback em isolated.mjs). Tudo é revertido.
import { readFile } from "node:fs/promises";
import { db } from "./isolated.mjs";

const migration = await readFile(
  new URL(
    "../../drizzle/migrations/" +
      (process.env.QA_MIGRATION ?? "0028_external_fixed_prices_fees_p8_retirement.sql"),
    import.meta.url,
  ),
  "utf8",
);
const records = migration.match(/do \$data\$[\s\S]*?\$data\$;/)?.[0];
if (!records) throw new Error("Bloco de registros não encontrado na migração");
const [fixture, checks] = (
  await readFile(new URL("external-regularization.sql", import.meta.url), "utf8")
).split("-- @@REGULARIZATION@@");
const rollback = new Error("Final do ensaio");
try {
  await db.begin(async (t) => {
    await t.unsafe("set local plpgsql.check_asserts=on");
    await t.unsafe(fixture);
    await t.unsafe(records);
    const count = async () =>
      (
        await t`select (select count(*) from commercial_fixed_prices)::int prices,
          (select count(*) from audit_log)::int audit, (select count(*) from pavilion_plan_revisions)::int revisions,
          (select count(*) from commercial_space_retirements)::int retired`
      )[0];
    const first = await count();
    await t.unsafe(records); // idempotência: a segunda execução só confere
    const second = await count();
    if (JSON.stringify(first) !== JSON.stringify(second))
      throw new Error("Reexecução gravou registros");
    await t.unsafe(checks);
    throw rollback;
  });
} catch (err) {
  if (err !== rollback) throw err;
  console.log("external-regularization OK");
} finally {
  await db.end();
}
