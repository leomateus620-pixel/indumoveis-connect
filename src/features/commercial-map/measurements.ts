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

/** The map RPC already joins the active edition, space UUID and geometry. Keep
 * those keys together. A quote, deal total or label is never a physical area. */
export function mapArea(lot: CommercialLot) {
  const p = lot.physical;
  if (
    !lot.id ||
    !lot.geometryId ||
    p?.sha256 !== v1 ||
    p.page !== 1 ||
    lot.areaPending ||
    lot.areaM2 == null ||
    !(lot.areaM2 > 0)
  )
    return null;
  const parts = (p.measurements ?? []).filter((m) => m.axis === "area");
  if (
    parts.length &&
    (parts.length !== 1 || parts[0].status !== "confirmed" || parts[0].value !== lot.areaM2)
  )
    return null;
  return {
    spaceId: lot.id,
    geometryId: lot.geometryId,
    number: p.number,
    areaM2: lot.areaM2,
    area: number.format(lot.areaM2) + " m²",
  };
}

/** Both axes must have a single confirmed record. The V1 block alone is
 * never a substitute for either one. */
export function edgeMeasure(lot: CommercialLot) {
  const area = mapArea(lot);
  const p = lot.physical;
  if (!area || !p?.street) return null;
  const one = (axis: PhysicalMeasure["axis"]) => {
    const parts = (p.measurements ?? []).filter((m) => m.axis === axis);
    const m = parts[0];
    return parts.length === 1 &&
      m.status === "confirmed" &&
      m.part === 1 &&
      m.value != null &&
      Number.isFinite(m.value) &&
      m.value > 0
      ? { text: number.format(m.value) + " m", locator: m.locator }
      : null;
  };
  const front = one("frontage"),
    lateral = one("side");
  if (!front || !lateral) return null;
  return {
    ...area,
    street: p.street,
    frontage: front.text,
    side: lateral.text,
    locators: [front.locator, lateral.locator],
  };
}
