import type {
  CommercialDetails,
  CommercialLot,
  CommercialLotStatus,
  CommercialSaleSummary,
  CommercialSegmentAggregate,
} from "@/lib/commercial";
import { commercialSegmentKeys } from "@/lib/commercial";
import { segmentNames } from "@/lib/terminology";

const integer = new Intl.NumberFormat("pt-BR");
export const count = (n: number) => integer.format(n);

export const statusSeries = [
  { status: "vendido", field: "sold", label: "Vendidos" },
  { status: "reservado", field: "reserved", label: "Reservados" },
  { status: "em_negociacao", field: "negotiating", label: "Em negociação" },
  { status: "disponivel", field: "available", label: "Disponíveis" },
  { status: "bloqueado", field: "blocked", label: "Bloqueados" },
] as const;

export const issueLabels = {
  metragem: "Sem metragem",
  preco: "Sem preço de tabela",
  disponivel: "Disponíveis sem preço",
  esquina: "Com esquina em validação",
} as const;
export type UnitIssue = keyof typeof issueLabels;

const matches: Record<UnitIssue, (lot: CommercialLot) => boolean> = {
  metragem: (l) => l.areaM2 == null,
  preco: (l) => l.grossCents == null,
  disponivel: (l) => l.status === "disponivel" && l.grossCents == null,
  esquina: (l) => l.cornerState === "pending",
};
export const canFilterIssue = (issue: UnitIssue, financial: boolean) =>
  financial || (issue !== "preco" && issue !== "disponivel");

export function unitIssues(lots: CommercialLot[], financial: boolean) {
  const issues: Partial<Record<UnitIssue, number>> = {};
  for (const key of Object.keys(matches) as UnitIssue[]) {
    if (canFilterIssue(key, financial)) issues[key] = lots.filter(matches[key]).length;
  }
  return issues;
}
/** O servidor filtra os dados. O índice de busca local também precisa respeitar
 * os módulos visíveis, inclusive durante uma troca de permissões. */
export function dashboardRows(
  data: CommercialDetails | undefined,
  companies: boolean,
  contracts: boolean,
) {
  if (!data || (companies && contracts)) return data;
  return {
    ...data,
    sales: data.sales?.map((sale) => ({
      ...sale,
      companyName: companies ? sale.companyName : null,
      collective: companies && sale.collective,
      contractNumber: contracts ? sale.contractNumber : null,
    })),
    lots: companies
      ? data.lots
      : data.lots.map((lot) =>
          lot.deal ? { ...lot, deal: { ...lot.deal, companyName: null } } : lot,
        ),
  };
}

const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
function normalize(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR");
}
function byNumber(a?: number | null, b?: number | null, ascending = false) {
  if (a == null) return b == null ? 0 : 1;
  if (b == null) return -1;
  return ascending ? a - b : b - a;
}

export type UnitOrder = "segmento" | "codigo" | "preco" | "area";
type LotQuery = {
  q?: string;
  status?: CommercialLotStatus;
  issue?: UnitIssue;
  financial: boolean;
  order?: UnitOrder;
};
export function selectLots(
  lots: CommercialLot[],
  { q = "", status, issue, financial, order }: LotQuery,
) {
  const key = normalize(q);
  const code = /^(?:(p\d+|ext|external|automobile)[- /])?0*(\d+)$/.exec(key);
  return lots
    .filter(
      (lot) =>
        (!status || lot.status === status) &&
        (!issue || !canFilterIssue(issue, financial) || matches[issue](lot)) &&
        (!key ||
          (code
            ? (!code[1] ||
                code[1] === lot.segmentKey ||
                (code[1] === "ext" && ["external", "automobile"].includes(lot.segmentKey))) &&
              /^\d+$/.test(lot.code) &&
              Number(lot.code) === Number(code[2])
            : [
                lot.code,
                `${lot.segmentKey}-${lot.code}`,
                segmentNames[lot.segmentKey],
                lot.deal?.companyName,
              ].some((v) => v && normalize(v).includes(key)))),
    )
    .sort((a, b) => {
      const amount =
        order === "preco" && financial
          ? byNumber(a.grossCents, b.grossCents)
          : order === "area"
            ? byNumber(a.areaM2, b.areaM2)
            : 0;
      const segment =
        commercialSegmentKeys.indexOf(a.segmentKey) - commercialSegmentKeys.indexOf(b.segmentKey);
      const code = collator.compare(a.code, b.code);
      return amount || (order === "codigo" ? code || segment : segment || code);
    });
}

type SaleIndex = { sale: CommercialSaleSummary; lots: CommercialLot[]; text: string };
export function indexSales(sales: CommercialSaleSummary[], lots: CommercialLot[]): SaleIndex[] {
  const groups = new Map<string, CommercialLot[]>();
  for (const lot of lots) {
    if (lot.status !== "vendido" || !lot.deal) continue;
    const group = groups.get(lot.deal.id) ?? [];
    group.push(lot);
    groups.set(lot.deal.id, group);
  }
  return sales.map((sale) => {
    const members = groups.get(sale.id) ?? [];
    const text = normalize(
      [
        sale.companyName,
        sale.contractNumber,
        ...members.map((l) => `${l.segmentKey}-${l.code}`),
      ].join(" "),
    );
    return { sale, lots: members, text };
  });
}

export type SaleOrder = "referencia" | "empresa" | "maior" | "menor" | "quantidade";
export function selectSales(
  index: SaleIndex[],
  { q = "", order, imported }: { q?: string; order?: SaleOrder; imported?: boolean },
) {
  const key = normalize(q);
  return index
    .filter(
      (row) => (!key || row.text.includes(key)) && (!imported || row.sale.origin === "historical"),
    )
    .sort(({ sale: a }, { sale: b }) => {
      const diff =
        order === "maior" || order === "menor"
          ? byNumber(a.contractCents, b.contractCents, order === "menor")
          : order === "empresa"
            ? collator.compare(a.companyName ?? "￿", b.companyName ?? "￿")
            : order === "quantidade"
              ? b.lotCount - a.lotCount
              : 0;
      return diff || collator.compare(a.contractNumber ?? "￿", b.contractNumber ?? "￿");
    });
}

export type SegmentOrder = "padrao" | "nome" | "disponibilidade" | "ocupacao";
export function sortSegments(segments: CommercialSegmentAggregate[], order: SegmentOrder) {
  return [...segments].sort((a, b) => {
    if (order === "nome") return collator.compare(a.label, b.label);
    if (order === "padrao")
      return commercialSegmentKeys.indexOf(a.key) - commercialSegmentKeys.indexOf(b.key);
    if (!a.total || !b.total) return Number(!!b.total) - Number(!!a.total);
    return (
      (order === "ocupacao" ? b.sold / b.total - a.sold / a.total : b.available - a.available) ||
      collator.compare(a.label, b.label)
    );
  });
}

export function moveToResults(heading: HTMLElement | null) {
  if (!heading) return;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView?.({ block: "start" });
}
