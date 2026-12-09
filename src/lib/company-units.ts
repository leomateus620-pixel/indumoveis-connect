import { spaceSegmentKey, isSegmentKey, segmentName, type SegmentKey } from "./terminology";

export type CompanyUnit = {
  company_id: string;
  deal_id: string;
  space_id: string;
  code: string;
  segment_key: string | null;
  sector: string | null;
  area_m2: number | string | null;
  price_cents: number | null;
  deal_status: string;
  contract_id: string | null;
  contract_number: string | null;
  contract_status: string | null;
  role: "titular" | "ocupante";
  collective: boolean;
  occupant_name: string | null;
  holder_name: string | null;
};
export type CompanyUnitTotals = {
  company_id: string;
  unit_count: number;
  area_m2: number | string | null;
  price_cents: number | null;
  segment_keys: string[] | null;
  segment_counts: Record<string, number> | null;
  contract_number: string | null;
  contract_status: string | null;
};

export function unitSegment(unit: Pick<CompanyUnit, "segment_key" | "code" | "sector">) {
  return isSegmentKey(unit.segment_key) ? unit.segment_key : spaceSegmentKey(unit.code, unit.sector);
}

export type UnitGroup = {
  key: SegmentKey | null;
  name: string;
  units: CompanyUnit[];
  area: number;
  priceCents: number | null;
};

const ORDER: (SegmentKey | null)[] = ["p1", "p3", "p8", "p12", "p13", "p14", "external", "automobile", null];

/** Agrupa por pavilhão/área, em ordem fixa e códigos em ordem natural. */
export function groupUnitsBySegment(units: CompanyUnit[]): UnitGroup[] {
  const groups = new Map<SegmentKey | null, CompanyUnit[]>();
  for (const unit of units) {
    const key = unitSegment(unit);
    groups.set(key, [...(groups.get(key) ?? []), unit]);
  }
  return [...groups]
    .sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b))
    .map(([key, members]) => {
      members.sort((a, b) => a.code.localeCompare(b.code, "pt-BR", { numeric: true }));
      const priced = members.filter((m) => m.price_cents != null);
      return {
        key,
        name: segmentName(key),
        units: members,
        area: members.reduce((sum, m) => sum + (Number(m.area_m2) || 0), 0),
        priceCents: priced.length ? priced.reduce((s, m) => s + Number(m.price_cents), 0) : null,
      };
    });
}

export function unitTotals(units: CompanyUnit[]) {
  const counts = new Map<SegmentKey | null, number>();
  let area = 0;
  let price: number | null = null;
  for (const u of units) {
    const key = unitSegment(u);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    area += Number(u.area_m2) || 0;
    if (u.price_cents != null) price = (price ?? 0) + Number(u.price_cents);
  }
  return { count: units.length, area, priceCents: price, counts };
}

/**
 * Venda coletiva (Pavilhão 8): a titular vê cada módulo com o ocupante indicado;
 * cada ocupante vê só o próprio módulo, sem valor (o preço pertence à venda coletiva).
 */
export function collectiveLabel(unit: CompanyUnit) {
  if (!unit.collective) return null;
  if (unit.role === "ocupante")
    return `Venda coletiva${unit.holder_name ? ` de ${unit.holder_name}` : ""}`;
  return unit.occupant_name ? `Ocupante: ${unit.occupant_name}` : "Venda coletiva";
}
