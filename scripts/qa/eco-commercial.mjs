// Run only on a clean, migrated, disposable cluster via the existing loopback guard.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { db } from "./isolated.mjs";
import { identity, classify } from "../eco-review.mjs";

const row = {
  ref: "L04",
  name: "Lúcia Teste",
  email: "Conta+Org@example.invalid",
  hash: "a",
  key: "1",
};
const candidate = { domain: "pessoa", id: "local", name: row.name, email: row.email.toLowerCase() };
assert.equal(identity(row, null, [candidate], [row]).action, "reutilizar");
assert.equal(
  identity(row, null, [], [row, { ...row, name: "Outra Pessoa" }]).action,
  "revisar identidade",
);
assert.equal(
  identity(row, { source_key: "1", source_hash: "a", source_ref: "L05" }, [candidate], [row])
    .action,
  "revisar origem",
);
for (const person of [
  { ...candidate, name: "Outro Nome" },
  { ...candidate, email: "outro@example.invalid" },
  { ...candidate, domain: "perfil", active: false },
  { ...candidate, domain: "perfil", name: "Lúcia", email: null },
  { ...candidate, domain: "contato" },
  { ...candidate, domain: "empresa" },
])
  assert.equal(identity(row, null, [person], [row]).action, "revisar identidade");
const alias = { kind: "comissao", title: "Comissão A", match: "revisar", candidate: "Comissão B" };
const current = { id: "a", name: "Comissão B", is_active: true };
assert.equal(classify(alias, [current]).action, "equivalência");
assert.equal(classify(alias, [{ ...current, is_active: false }]).action, "revisar catálogo");
assert.equal(classify(alias, [current, { ...current, id: "b", name: "Comissão A" }]).id, "b");
try {
  for (const path of [
    "ecosystem",
    "reconciliation",
    "reconciliation-pricing",
    "central",
    "organization",
  ]) {
    const body = await readFile(new URL(path + ".sql", import.meta.url), "utf8");
    const rollback = new Error("Final do ensaio");
    try {
      await db.begin(async (t) => {
        await t.unsafe("set local plpgsql.check_asserts=on");
        await t.unsafe(body);
        throw rollback;
      });
    } catch (err) {
      if (err !== rollback) throw err;
    }
    console.log(path, "OK");
  }
} finally {
  await db.end();
}
