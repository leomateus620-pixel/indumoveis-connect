/* eslint-disable @typescript-eslint/no-explicit-any */
// Regras de apresentação da Dashboard principal. Só leitura: tudo é derivado das
// mesmas fontes da Dashboard Comercial e da Agenda, sem valores fixos.
import type {
  CommercialDetails,
  CommercialFinancialTotals,
  CommercialOverview,
  CommercialSalesEvent,
} from "@/lib/commercial";
import { formatCommercialPercent } from "@/lib/commercial";
import { agendaMetrics, type AgendaItem } from "@/lib/agenda";
import { brl } from "@/lib/format";
import { SEGMENT_KEYS, segmentNames, spaceSegmentKey, type SegmentKey } from "@/lib/terminology";

const integer = new Intl.NumberFormat("pt-BR");
export const count = (n: number) => integer.format(n);
export const percent = formatCommercialPercent;
export const NOT_LAUNCHED = "Sem parcelas lançadas";

export const segmentShort: Record<SegmentKey, string> = {
  p1: "P1",
  p3: "P3",
  p8: "P8",
  p12: "P12",
  p13: "P13",
  p14: "P14",
  external: "Externa",
  automobile: "Automóvel",
};

export type SegmentStat = {
  key: SegmentKey;
  short: string;
  label: string;
  total: number;
  taken: number;
  available: number;
  percent: number | null;
  areaPercent: number | null;
  /** Valor ocupado no segmento (centavos); nulo sem permissão financeira. */
  valueCents: number | null;
};

export type Inventory = {
  /** "commercial": mesmas RPCs da Dashboard Comercial. "spaces": visão segura do perfil. */
  source: "commercial" | "spaces";
  total: number;
  taken: number;
  available: number;
  reserved: number;
  negotiating: number;
  blocked: number;
  percent: number | null;
  soldAreaM2: number | null;
  knownAreaM2: number | null;
  areaPercent: number | null;
  grossCents: number | null;
  availableGrossCents: number | null;
  availablePricedCount: number | null;
  /** Como `valueCents` dos segmentos foi obtido. */
  valueBasis: "contracted" | "table" | null;
  segments: SegmentStat[];
};

const ratio = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

export function inventoryFromOverview(
  overview: CommercialOverview,
  details: CommercialDetails | undefined,
  financial: boolean,
): Inventory {
  const contracted = new Map<SegmentKey, number>();
  if (financial)
    for (const lot of details?.lots ?? []) {
      const cents = lot.status === "vendido" ? lot.deal?.spacePriceCents : null;
      if (cents != null)
        contracted.set(lot.segmentKey, (contracted.get(lot.segmentKey) ?? 0) + cents);
    }
  const basis = !financial ? null : contracted.size ? "contracted" : "table";
  const o = overview.overall;
  return {
    source: "commercial",
    total: o.total,
    taken: o.sold,
    available: o.available,
    reserved: o.reserved,
    negotiating: o.negotiating,
    blocked: o.blocked,
    percent: o.soldPercent,
    soldAreaM2: o.soldAreaM2,
    knownAreaM2: o.knownAreaM2,
    areaPercent: o.soldAreaPercent,
    grossCents: financial ? (o.grossCents ?? null) : null,
    availableGrossCents: financial ? (o.availableGrossCents ?? null) : null,
    availablePricedCount: financial ? (o.availablePricedCount ?? null) : null,
    valueBasis: basis,
    segments: overview.segments
      .filter((s) => s.total > 0)
      .map((s) => ({
        key: s.key,
        short: segmentShort[s.key],
        label: s.label,
        total: s.total,
        taken: s.sold,
        available: s.available,
        percent: s.soldPercent,
        areaPercent: s.soldAreaPercent,
        valueCents:
          basis === "contracted"
            ? (contracted.get(s.key) ?? (s.sold === 0 ? 0 : null))
            : basis === "table" && s.grossCents != null && s.availableGrossCents != null
              ? s.grossCents - s.availableGrossCents
              : null,
      })),
  };
}

/** Visão segura: `space_status_v` já mascara como "indisponível" o que o perfil não pode ver. */
export function inventoryFromSpaces(rows: any[]): Inventory {
  const groups = new Map<
    SegmentKey,
    { total: number; available: number; area: number; taken: number }
  >();
  let total = 0;
  let available = 0;
  let area = 0;
  let takenArea = 0;
  for (const row of rows) {
    const free = row.commercial_status === "disponivel";
    const m2 = Number(row.area_m2) || 0;
    total += 1;
    available += free ? 1 : 0;
    area += m2;
    takenArea += free ? 0 : m2;
    const key = spaceSegmentKey(row.code, row.sector);
    if (!key) continue;
    const g = groups.get(key) ?? { total: 0, available: 0, area: 0, taken: 0 };
    g.total += 1;
    g.available += free ? 1 : 0;
    g.area += m2;
    g.taken += free ? 0 : m2;
    groups.set(key, g);
  }
  return {
    source: "spaces",
    total,
    taken: total - available,
    available,
    reserved: 0,
    negotiating: 0,
    blocked: 0,
    percent: ratio(total - available, total),
    soldAreaM2: area ? takenArea : null,
    knownAreaM2: area || null,
    areaPercent: ratio(takenArea, area),
    grossCents: null,
    availableGrossCents: null,
    availablePricedCount: null,
    valueBasis: null,
    segments: SEGMENT_KEYS.flatMap((key) => {
      const g = groups.get(key);
      return g
        ? [
            {
              key,
              short: segmentShort[key],
              label: segmentNames[key],
              total: g.total,
              taken: g.total - g.available,
              available: g.available,
              percent: ratio(g.total - g.available, g.total),
              areaPercent: ratio(g.taken, g.area),
              valueCents: null,
            },
          ]
        : [];
    }),
  };
}

// ---------- Rótulos ----------
/** "R$ 623.060,49 em espaços + R$ 35.920,00 em taxas" */
export function contractedBreakdown(totals?: CommercialFinancialTotals | null) {
  if (!totals) return null;
  const parts = [
    totals.spaceCents != null ? `${brl(totals.spaceCents)} em espaços` : null,
    totals.feesCents ? `${brl(totals.feesCents)} em taxas` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" + ") : null;
}

export const salesLine = (n: number) =>
  `${count(n)} ${n === 1 ? "venda registrada" : "vendas registradas"}`;

const contractWords: Record<string, [string, string]> = {
  elaboracao: ["contrato em elaboração", "contratos em elaboração"],
  emitido: ["emitido, sem assinatura", "emitidos, sem assinatura"],
  assinado: ["com assinatura registrada", "com assinatura registrada"],
};
/** Situação real dos contratos; nunca sugere assinatura que não existe. */
export function contractsLine(contracts: { status: string }[]) {
  const live = contracts.filter((c) => c.status !== "cancelado");
  if (!live.length) return "Nenhum contrato registrado";
  const by = (s: string) => live.filter((c) => c.status === s).length;
  const groups = ["assinado", "emitido", "elaboracao"]
    .map((s) => [s, by(s)] as const)
    .filter(([, n]) => n > 0);
  if (groups.length === 1 && groups[0]![0] === "elaboracao") {
    const n = groups[0]![1];
    return `${count(n)} ${contractWords["elaboracao"]![n === 1 ? 0 : 1]}`;
  }
  return (
    `${count(live.length)} ${live.length === 1 ? "contrato" : "contratos"}: ` +
    groups
      .map(([s, n]) =>
        s === "elaboracao"
          ? `${count(n)} em elaboração`
          : `${count(n)} ${contractWords[s]![n === 1 ? 0 : 1]}`,
      )
      .join(" · ")
  );
}

export function availablePriceLine(inv: Inventory) {
  if (inv.availablePricedCount == null || !inv.available) return null;
  return `${count(inv.availablePricedCount)} de ${count(inv.available)} com preço`;
}

// ---------- Parcelas ----------
export type InstallmentSummary = {
  count: number;
  forecastCents: number;
  receivedCents: number;
  openCents: number;
  overdueCents: number;
  overdueCount: number;
  overdue: any[];
};
const paid = (i: any) =>
  (i.payments ?? []).reduce((sum: number, p: any) => sum + Number(p.amount_cents), 0);

export function installmentSummary(installments: any[], today: string): InstallmentSummary {
  const live = installments.filter((i) => i.status !== "cancelada");
  const open = live.filter((i) => i.status === "aberta");
  const overdue = open.filter((i) => i.due_date < today);
  const balance = (rows: any[]) =>
    rows.reduce((sum, i) => sum + Math.max(0, Number(i.amount_cents) - paid(i)), 0);
  return {
    count: live.length,
    forecastCents: live.reduce((sum, i) => sum + Number(i.amount_cents), 0),
    receivedCents: installments.reduce((sum, i) => sum + paid(i), 0),
    openCents: balance(open),
    overdueCents: balance(overdue),
    overdueCount: overdue.length,
    overdue,
  };
}

// ---------- Agenda ----------
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

const done = new Set(["concluida", "cancelada", "paga"]);
const actionable = (item: AgendaItem) => !done.has(item.status);

export function agendaDigest(items: AgendaItem[], today: string) {
  const last = addDays(today, 6);
  const live = items.filter(actionable);
  const week = live.filter((i) => i.date && i.date <= last && (i.endDate ?? i.date) >= today);
  const overdue = live.filter(
    (i) => i.source === "activity" && i.date && (i.endDate ?? i.date) < today,
  );
  const perDay = Array.from({ length: 7 }, (_, n) => {
    const day = addDays(today, n);
    return week.filter((i) => i.date! <= day && (i.endDate ?? i.date!) >= day).length;
  });
  return { metrics: agendaMetrics(items, today), week, overdue, perDay };
}

// ---------- Pendências ----------
export type ActionLink =
  | { kind: "deal"; id: string }
  | { kind: "contract"; id: string }
  | { kind: "finance" }
  | { kind: "inspection"; id: string }
  | { kind: "agenda"; day?: string; activity?: string };

export type ActionRow = {
  key: string;
  tag: string;
  title: string;
  detail?: string;
  date?: string | null;
  alert: boolean;
  link: ActionLink;
};

export function pendingActions({
  deals,
  contracts,
  overdueInstallments,
  inspections,
}: {
  deals: any[];
  contracts: any[];
  overdueInstallments: any[];
  inspections: any[];
}): ActionRow[] {
  return [
    ...overdueInstallments.map((i) => ({
      key: `parcela-${i.id}`,
      tag: "Parcela vencida",
      title: i.contracts?.companies?.trade_name ?? "Contrato",
      detail: `${i.number}ª parcela`,
      date: i.due_date as string,
      alert: true,
      link: { kind: "finance" } as const,
    })),
    ...deals
      .filter(
        (d) =>
          d.status === "reservada" &&
          !contracts.some((c) => c.deal_id === d.id && c.status !== "cancelado"),
      )
      .map((d) => ({
        key: `reserva-${d.id}`,
        tag: "Reserva sem contrato",
        title: d.companies?.trade_name ?? "Negociação",
        alert: true,
        link: { kind: "deal", id: d.id } as const,
      })),
    ...contracts
      .filter((c) => c.status === "emitido")
      .map((c) => ({
        key: `contrato-${c.id}`,
        tag: "Aguardando assinatura",
        title: c.companies?.trade_name ?? "Contrato",
        detail: c.number ? `Contrato ${c.number}` : undefined,
        alert: true,
        link: { kind: "contract", id: c.id } as const,
      })),
    ...inspections
      .filter((i) => i.status !== "concluida")
      .map((i) => ({
        key: `vistoria-${i.id}`,
        tag: "Vistoria pendente",
        title: `Vistoria de ${i.kind === "entrega" ? "entrega" : "devolução"}`,
        detail: i.spaces?.code ?? undefined,
        date: (i.scheduled_for as string | null) ?? null,
        alert: false,
        link: { kind: "inspection", id: i.id } as const,
      })),
  ];
}

const sourceTag = {
  activity: "Atividade",
  inspection: "Vistoria",
  installment: "Parcela",
} as const;
export function agendaRows(items: AgendaItem[], today: string): ActionRow[] {
  return items.map((item) => ({
    key: `agenda-${item.source}-${item.key}`,
    tag: sourceTag[item.source],
    title: item.title,
    date: item.date,
    alert: item.source === "activity" && !!item.date && (item.endDate ?? item.date) < today,
    link:
      item.source === "inspection" && item.link
        ? { kind: "inspection", id: item.link.id }
        : item.source === "installment"
          ? { kind: "finance" }
          : { kind: "agenda", day: item.date ?? undefined, activity: item.key },
  }));
}

// ---------- Gráfico principal ----------
export type HeroPoint = {
  key: string;
  label: string;
  short: string;
  value: number;
  cumulative: number;
  detail?: string;
};
export type HeroMetric = "valor" | "unidades";

/** Progresso acumulado por segmento, do menor para o maior (a curva acelera até o total). */
export function segmentSeries(inv: Inventory, metric: HeroMetric) {
  const rows = inv.segments
    .map((s) => ({ s, value: metric === "valor" ? (s.valueCents ?? 0) : s.taken }))
    .sort((a, b) => a.value - b.value);
  let cumulative = 0;
  const points: HeroPoint[] = rows.map(({ s, value }) => {
    cumulative += value;
    return { key: s.key, label: s.label, short: s.short, value, cumulative };
  });
  const target = metric === "valor" ? inv.grossCents : inv.total;
  return { points, total: cumulative, target: target && target > 0 ? target : null };
}

/** Só existe com datas reais de assinatura; nunca inventa uma série. */
export function timeSeries(events: CommercialSalesEvent[] | undefined): HeroPoint[] {
  const rows = (events ?? [])
    .filter((e) => e.date && (e.signed || e.cancelled))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.some((e) => e.signed > 0)) return [];
  let cumulative = 0;
  return rows.map((e) => {
    cumulative += e.signed - e.cancelled;
    const [y, m, d] = e.date.slice(0, 10).split("-");
    return {
      key: e.date,
      label: `${d}/${m}/${y}`,
      short: `${d}/${m}`,
      value: e.signed - e.cancelled,
      cumulative,
    };
  });
}

/** Curva suave (monótona) em coordenadas 0–100, partindo da origem. */
export function curvePath(values: number[], max: number) {
  const n = values.length;
  if (!n || max <= 0) return { line: "", area: "", coords: [] as { x: number; y: number }[] };
  const pts = [
    { x: 0, y: 100 },
    ...values.map((v, i) => ({ x: ((i + 1) / n) * 100, y: 100 - (v / max) * 100 })),
  ];
  let line = `M${pts[0]!.x},${pts[0]!.y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const mid = (a.x + b.x) / 2;
    line += ` C${mid.toFixed(2)},${a.y.toFixed(2)} ${mid.toFixed(2)},${b.y.toFixed(2)} ${b.x.toFixed(2)},${b.y.toFixed(2)}`;
  }
  return { line, area: `${line} L100,100 L0,100 Z`, coords: pts.slice(1) };
}
