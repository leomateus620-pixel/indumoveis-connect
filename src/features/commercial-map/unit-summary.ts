import {
  commercialSegmentKeys,
  formatSaleLotCodes,
  soldGroupKey,
  type CommercialLot,
  type CommercialSale,
} from "@/lib/commercial";
import { lotPricingNote } from "./lotPricingPresentation";
import { termFor, type SegmentKey, type TerminologyMap } from "@/lib/terminology";

// As notas do levantamento pertencem ao desenho original. Só a apresentação
// acompanha a nomenclatura da edição. As cotas e as áreas permanecem intactas.
export function mapUnitNote(note: string | undefined, terms: TerminologyMap, key?: SegmentKey) {
  if (!note) return note;
  if (!key) return note.replace("em lote.", "em unidade comercial.");
  const { singular, plural, article } = termFor(terms, key);
  return note
    .replace("novos lotes", "unidades adicionais")
    .replace("neste lote", () => `${article === "a" ? "nesta" : "neste"} ${singular.toLowerCase()}`)
    .replace(/\b(?:os (\w+) )?lotes( documentados)?\b/g, (_, count, documented) => {
      const prefix = count ? `${article}s ${count} ` : "";
      const suffix = documented ? ` documentad${article}s` : "";
      return prefix + plural.toLowerCase() + suffix;
    });
}

export type SaleMember = CommercialSale["lots"][number];
const collator = new Intl.Collator("pt-BR", { numeric: true });
export function orderUnits<T extends SaleMember>(items: Iterable<T>): T[] {
  const unique = new Map<string, T>();
  for (const member of items) {
    const key = `${member.segmentKey ?? member.id}-${member.code}`;
    if (!unique.has(key)) unique.set(key, member);
  }
  const rank = (item: T) =>
    item.segmentKey ? commercialSegmentKeys.indexOf(item.segmentKey) : commercialSegmentKeys.length;
  return [...unique.values()].sort((a, b) => rank(a) - rank(b) || collator.compare(a.code, b.code));
}

export function groupCodes(members: SaleMember[]) {
  return formatSaleLotCodes(orderUnits(members).map((m) => m.code)).replaceAll(" / ", " · ");
}

export function unitArea(value: number | null | undefined) {
  return value == null
    ? "A confirmar"
    : `${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
}

/** Projeção autorizada. Só uma venda que contém a própria unidade pode completar a ficha. */
export function presentUnit(
  lot: CommercialLot,
  inventory: Iterable<CommercialLot>,
  detail?: CommercialSale | null,
) {
  const price = lot.grossCents;
  const note =
    lot.areaPending || lot.areaM2 == null
      ? "Área em validação"
      : lot.cornerState === "pending"
        ? "Classificação de esquina em validação"
        : price !== undefined
          ? lotPricingNote(lot)
          : undefined;
  const base = { lot, price, note };
  if (lot.status === "disponivel") return { ...base, kind: "available" as const };
  if (lot.status !== "vendido") return { ...base, kind: "operational" as const };
  const key = soldGroupKey(lot);
  const peers = key
    ? [...inventory].filter(
        (m) => soldGroupKey(m) === key && (!lot.deal || !m.deal || m.deal.id === lot.deal.id),
      )
    : [];
  const local = orderUnits([lot, ...peers]);
  const sale =
    lot.deal &&
    detail?.id === lot.deal.id &&
    detail.lots.some(
      (member) =>
        member.id === lot.id && member.segmentKey === lot.segmentKey && member.code === lot.code,
    )
      ? detail
      : undefined;
  const members = sale ? orderUnits(sale.lots) : local;
  const localIds = new Set(local.map((m) => m.id));
  const mixed = members.some((m) => !localIds.has(m.id));
  const measured = local.every((m) => m.areaM2 != null && !m.areaPending);
  const unresolvedArea = local.some(
    (m) =>
      m.physical &&
      [41, 42].includes(m.physical.number) &&
      !m.physical.measurements?.some((d) => d.axis === "area" && d.status === "confirmed"),
  );
  const groupArea =
    sale?.areaM2 ??
    (!mixed && measured && !unresolvedArea
      ? local.reduce((sum, l) => sum + (l.areaM2 ?? 0), 0)
      : null);
  return {
    ...base,
    kind: "sold" as const,
    company: sale?.companyName ?? lot.deal?.companyName,
    sale,
    members,
    local,
    mixed,
    groupArea,
    contractCents: sale?.contractCents,
  };
}

export type UnitView = ReturnType<typeof presentUnit>;
export type SoldView = Extract<UnitView, { kind: "sold" }>;
