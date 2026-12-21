import {
  hasOfficialSpacePrice,
  type CommercialLot,
  type ControlQuote,
  type UnlinkedReference,
} from "./commercial";
import { isOutdoorSegment, segmentNames } from "./terminology";

type Line = Exclude<ControlQuote, { conflict: true }>;
export function quoteFor(lot: CommercialLot) {
  const q = lot.control;
  if (lot.grossCents === undefined || !isOutdoorSegment(lot.segmentKey) || !q || q.conflict) return;
  if (!lot.physical || !q.codes.includes(lot.physical.number)) return;
  if (
    q.members &&
    (!q.members.some((m) => m.id === lot.id && m.code === lot.code) ||
      new Set(q.members.map((m) => m.id)).size !== q.codes.length ||
      q.members.length !== q.codes.length)
  )
    return;
  return q;
}
export const groupLabel = (q: Line) => q.codes.map((n) => String(n).padStart(2, "0")).join(" + ");
export function priceReason(l: CommercialLot) {
  if (l.grossCents === undefined) return;
  if (l.pendingArea)
    return l.pendingScope ? "Área e tarifa de esquina em revisão" : "Área conjunta em revisão";
  if (l.pendingScope || l.saleBlock === "charge_pending")
    return "Alcance da tarifa de esquina em revisão";
  if (l.areaPending) return "Metragem individual em revisão";
  // Com preço e área oficiais, a classe de esquina só escolheria a tarifa por m²: não bloqueia.
  if (hasOfficialSpacePrice(l) && !l.saleBlock) return undefined;
  if (l.cornerState === "pending") return "Classificação de esquina pendente";
  if (l.grossCents === null) return "Tabela pendente de tarifa";
  if (l.saleBlock === "review_pending") return "Esquina sem revisão formal";
  return undefined;
}
export function tableForLine(q: Line) {
  if (
    !q.members?.length ||
    q.members.length !== q.codes.length ||
    q.members.some((m) => m.grossCents == null)
  )
    return null;
  return q.members.reduce((total, m) => total + Number(m.grossCents), 0);
}

// Use the full selection before pagination. One row of the source can fund many units.
export function controlTotals(lots: CommercialLot[], financial: boolean) {
  if (!financial || lots.some((l) => l.grossCents === undefined)) return null;
  const selected = new Map(lots.map((l) => [l.id, l]));
  const lines = new Map<string, { quote: Line; partial: boolean }>();
  let missing = 0,
    conflicts = 0,
    pending = 0,
    covered = 0;
  for (const lot of selected.values()) {
    if (!isOutdoorSegment(lot.segmentKey)) continue;
    covered++;
    if (lot.grossCents === null) pending++;
    const q = quoteFor(lot);
    if (!q || !q.edition || !q.members) {
      if (lot.control) conflicts++;
      else missing++;
      continue;
    }
    const key = JSON.stringify([q.edition, q.sha256, q.sheet, q.row]);
    const partial = q.members.some((m) => !selected.has(m.id));
    lines.set(key, { quote: q, partial });
  }
  const rows = [...lines.values()].sort((a, b) => a.quote.row - b.quote.row);
  const sum = (partial: boolean) => {
    const included = rows.filter((r) => r.partial === partial);
    return included.length ? included.reduce((s, r) => s + r.quote.quotedCents, 0) : null;
  };
  return { rows, covered, missing, conflicts, pending, total: sum(false), partial: sum(true) };
}

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  const escaped = typeof v === "string" && /^\s*[=+@-]/.test(s) ? "'" + s : s;
  return '"' + escaped.replaceAll('"', '""') + '"';
};
export function reconciliationCsv(
  lots: CommercialLot[],
  financial: boolean,
  unlinked: UnlinkedReference[] = [],
) {
  const report = controlTotals(lots, financial);
  if (!report) return null;
  const data: unknown[][] = [
    [
      "Setor",
      "Código",
      "ID",
      "Área m²",
      "Classe",
      "Situação",
      "Tabela (centavos)",
      "Tarifa (centavos/m²)",
      "Versão",
      "Pendência",
      "Linha do controle",
      "Origem da tabela",
    ],
    ...lots.map((l) => [
      segmentNames[l.segmentKey],
      l.code,
      l.id,
      l.areaM2,
      l.cornerState,
      l.status,
      l.grossCents,
      l.tariffCents,
      l.policyVersion,
      priceReason(l),
      quoteFor(l)?.row,
      l.policySource,
    ]),
    [],
    [
      "Escopo",
      "Aba",
      "Linha",
      "Unidades",
      "F m²",
      "G m²",
      "H centavos/m²",
      "I centavos",
      "J centavos",
      "N centavos",
      "Tabela completa centavos",
      "Tabela menos I",
      "Arquivo",
      "SHA-256",
      "Simulação F × H centavos",
    ],
  ];
  for (const { quote: q, partial } of report.rows) {
    const price = partial ? null : tableForLine(q);
    data.push([
      partial ? "Orçamento conjunto · filtro parcial" : "Linha completa",
      q.sheet,
      q.row,
      groupLabel(q),
      q.area,
      q.closed,
      q.rateCents,
      q.quotedCents,
      q.spaceCents,
      q.contractCents,
      price,
      price == null ? null : price - q.quotedCents,
      q.source,
      q.sha256,
    ]);
  }
  const overlaps = new Map(
    lots.flatMap((l) =>
      l.areaReference
        ? [
            [
              JSON.stringify([l.areaReference.sha256, l.areaReference.sheet, l.areaReference.row]),
              l.areaReference,
            ] as const,
          ]
        : [],
    ),
  );
  for (const r of overlaps.values())
    data.push([
      "Sobreposição · fora da soma",
      r.sheet,
      r.row,
      r.literal,
      r.area,
      null,
      r.rateCents,
      r.quotedCents,
      null,
      null,
      null,
      null,
      r.source,
      r.sha256,
    ]);
  for (const r of unlinked)
    data.push([
      "Sem vínculo · fora da soma",
      r.sheet,
      r.row,
      r.code,
      r.area,
      null,
      r.rateCents,
      null,
      null,
      null,
      null,
      null,
      r.source,
      r.sha256,
      r.calculatedCents,
    ]);
  return "\ufeff" + data.map((r) => r.map(csvCell).join(";")).join("\r\n");
}
