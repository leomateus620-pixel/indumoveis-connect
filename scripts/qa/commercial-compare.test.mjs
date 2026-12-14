import assert from "node:assert/strict";
import test from "node:test";
import { diffById, rollup } from "./commercial-compare.mjs";
const units = [
  { id: "a", status: "vendido", areaM2: 0.1, grossCents: 0 },
  { id: "b", status: "disponivel", areaM2: 0.1, grossCents: 0 },
];
test("duas trocas que se compensam ainda retornam os dois IDs", () => {
  const swapped = units.map((u, i) => ({ ...u, status: units[1 - i].status }));
  assert.deepEqual(rollup(swapped), rollup(units));
  assert.deepEqual(diffById(units, swapped).changed, [
    { id: "a", fields: ["status"] },
    { id: "b", fields: ["status"] },
  ]);
  assert.deepEqual(diffById(units, units.toReversed()), {
    missing: [],
    extra: [],
    duplicates: [],
    changed: [],
  });
});
test("faltas, extras, repetição e campo protegido acrescentado são erros distintos", () => {
  const diff = diffById(units, [
    { ...units[0], deal: { id: "private" } },
    units[0],
    { id: "other" },
  ]);
  assert.deepEqual(diff.missing, ["b"]);
  assert.deepEqual(diff.extra, ["other"]);
  assert.deepEqual(diff.duplicates, [{ side: "actual", id: "a" }]);
  assert.deepEqual(diff.changed, [{ id: "a", fields: ["deal"] }]);
  assert.ok(!JSON.stringify(diff).includes("private"));
});
test("denominadores nulos, zero conhecido e frações decimais na origem", () => {
  assert.equal(rollup([]).soldPercent, null);
  assert.equal(rollup([]).grossCents, null);
  assert.equal(rollup(units).grossCents, 0);
  assert.equal(rollup([...units, { areaM2: 0.2 }]).knownAreaM2, 0.4);
  assert.equal(rollup([...units, { status: "vendido", areaM2: null }]).soldAreaPercent, null);
});
