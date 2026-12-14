import { isDeepStrictEqual } from "node:util";
import assert from "node:assert/strict";

// Cada chamada compara uma única edição dentro do mesmo snapshot.
// Nenhum valor de campo sensível ou chave opaca vai para o relatório de falhas.
export function diffById(expected, actual) {
  const duplicates = [];
  const index = (list, side) => {
    const map = new Map();
    for (const item of list) {
      if (map.has(item.id)) duplicates.push({ side, id: item.id });
      else map.set(item.id, item);
    }
    return map;
  };
  const left = index(expected, "expected"),
    right = index(actual, "actual");
  const missing = [...left.keys()].filter((id) => !right.has(id));
  const extra = [...right.keys()].filter((id) => !left.has(id));
  const changed = [];
  for (const [id, row] of left) {
    const other = right.get(id);
    if (!other) continue;
    const fields = [...new Set([...Object.keys(row), ...Object.keys(other)])].filter(
      (key) =>
        !isDeepStrictEqual(row[key], other[key]) ||
        Object.hasOwn(row, key) !== Object.hasOwn(other, key),
    );
    if (fields.length) changed.push({ id, fields: fields.sort() });
  }
  return { missing, extra, duplicates, changed };
}

export function sumCents(inputs) {
  const cents = inputs.filter((v) => v != null);
  if (!cents.length) return null;
  assert.ok(cents.every((v) => Number.isSafeInteger(v)));
  const sum = cents.reduce((n, c) => n + BigInt(c), 0n);
  assert.ok(Number.isSafeInteger(Number(sum)));
  return Number(sum);
}
function pct(n, d) {
  if (!d) return null;
  // O RPC usa round(numeric,2) para o percentual.
  return Number((BigInt(n) * 20000n + BigInt(d)) / (2n * BigInt(d))) / 100;
}

export function rollup(lots) {
  const sold = lots.filter((l) => l.status === "vendido");
  const available = lots.filter((l) => l.status === "disponivel");
  const measured = lots.filter((l) => l.areaM2 != null);
  const measuredSold = sold.filter((l) => l.areaM2 != null);
  const priced = lots.filter((l) => l.grossCents != null);
  const pricedAvailable = available.filter((l) => l.grossCents != null);
  const scale = Math.max(0, ...measured.map((l) => String(l.areaM2).split(".")[1]?.length ?? 0));
  const asInt = (group) =>
    group.reduce((n, l) => {
      const [i, d = ""] = String(l.areaM2).split(".");
      return n + BigInt(i + d.padEnd(scale, "0"));
    }, 0n);
  const size = asInt(measured),
    occupied = asInt(measuredSold);
  return {
    total: lots.length,
    sold: sold.length,
    available: available.length,
    reserved: lots.filter((l) => l.status === "reservado").length,
    negotiating: lots.filter((l) => l.status === "em_negociacao").length,
    blocked: lots.filter((l) => l.status === "bloqueado").length,
    soldPercent: pct(sold.length, lots.length),
    areaKnownCount: measured.length,
    soldAreaKnownCount: measuredSold.length,
    knownAreaM2: measured.length ? Number(size) / 10 ** scale : null,
    soldAreaM2:
      measuredSold.length || (!sold.length && measured.length)
        ? Number(occupied) / 10 ** scale
        : null,
    soldAreaPercent: sold.length === measuredSold.length ? pct(occupied, size) : null,
    pricedCount: priced.length,
    availablePricedCount: pricedAvailable.length,
    grossCents: sumCents(priced.map((l) => l.grossCents)),
    availableGrossCents:
      !available.length && priced.length ? 0 : sumCents(pricedAvailable.map((l) => l.grossCents)),
  };
}
