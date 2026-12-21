import type { CommercialLot, PhysicalMeasure } from "@/lib/commercial";
// A block dimension is a check on the drawing, never an oriented survey or a price basis.
const v1 = "5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0";
export const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 8 });
export const states = {
  confirmed: "Confirmado",
  pending: "A confirmar",
  block_reference: "Referência do bloco",
  conflicting: "Divergente",
};
export function dimensions(lot: CommercialLot) {
  const p = lot.physical;
  const n = p?.sha256 === v1 ? p.number : undefined;
  const disputed = n === 41 || n === 42;
  const standard = n != null && n >= 1 && n <= 68 && ![14, 28, 57].includes(n);
  const pair = standard ? (n <= 28 ? [113, 180] : [113, 201]) : null;
  const block = pair && pair.map((v) => number.format(v / 10) + " m").join(" × ");
  const product = pair && (pair[0] * pair[1]) / 100;
  const measures = p?.measurements ?? [];
  const show = (axis: PhysicalMeasure["axis"]) => {
    const parts = measures.filter((m) => m.axis === axis);
    if (parts.length)
      return parts
        .map((m) =>
          m.status === "confirmed" && m.value != null
            ? number.format(m.value) + (axis === "area" ? " m²" : " m")
            : states[m.status],
        )
        .join(" / ");
    return axis === "area" &&
      (!disputed || lot.areaM2 === 227) &&
      !lot.areaPending &&
      lot.areaM2 != null
      ? number.format(lot.areaM2) + " m²"
      : "A confirmar";
  };
  return {
    frontage: show("frontage"),
    side: show("side"),
    area: show("area"),
    block,
    product,
    measures,
    disputed,
    oriented: ["frontage", "side"].every((axis) =>
      measures.some((m) => m.axis === axis && m.status === "confirmed" && m.value != null),
    ),
  };
}

/** One confirmed frontage and one confirmed side, with the documented street.
 * Anything else stays in the record only and is never drawn on an edge. */
export function edgeMeasure(lot: CommercialLot) {
  const street = lot.physical?.street;
  const one = (axis: PhysicalMeasure["axis"]) => {
    const parts = (lot.physical?.measurements ?? []).filter((m) => m.axis === axis);
    const m = parts[0];
    return parts.length === 1 && m.status === "confirmed" && m.value != null
      ? number.format(m.value) + " m"
      : null;
  };
  const frontage = one("frontage"),
    side = one("side");
  return street && frontage && side ? { street, frontage, side } : null;
}
