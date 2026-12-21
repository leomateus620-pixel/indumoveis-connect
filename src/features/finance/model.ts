import { isSegmentKey, segmentNames, type SegmentKey } from "@/lib/terminology";
import { splitInstallments } from "@/lib/journey";

export type FinancePayment = {
  id: string;
  paidOn: string;
  amountCents: number;
  method: string | null;
  note: string | null;
  createdAt: string;
  createdBy: string | null;
};
export type FinanceInstallment = {
  id: string;
  number: number;
  dueOn: string;
  amountCents: number;
  status: "aberta" | "paga" | "cancelada";
  payments: FinancePayment[];
  discountCents: number;
  discountedOn: string | null;
  rule: string | null;
};
export type FinanceUnit = {
  id: string;
  code: string;
  segment: SegmentKey | null;
  sector: string | null;
  allocatedCents: number;
};
export type FinanceContract = {
  id: string;
  number: string | null;
  company: string | null;
  kind: "sale" | "other" | "cancelled";
  source: "historical" | "guided" | null;
  rule: "full_installment_2027_v1" | "applied" | "other" | "outside";
  grossCents: number;
  spaceCents: number | null;
  fees: Record<string, number | null> | null;
  agreedFees: { fee_key: string; amount_cents: number }[] | null;
  condition: string | null;
  scheduleEvidence: string | null;
  units: FinanceUnit[] | null;
  installments: FinanceInstallment[];
  limits: { max: number; start: string | null; end: string | null } | null;
};
export type FinanceLedger = { today: string; contracts: FinanceContract[] };
export type ScheduleLine = { dueOn: string; amountCents: number };
export type ScheduleCommand = {
  requestId: string;
  contractId: string;
  schedule: ScheduleLine[];
  evidence: string;
};
export type ReceiptCommand = {
  requestId: string;
  installmentId: string;
  paidOn: string;
  expectedPaid: number;
  received: number;
  discount: number;
  method: string;
  note: string;
};

export function paid(item: FinanceInstallment) {
  return item.payments.reduce((sum, p) => sum + p.amountCents, 0);
}
export function balance(item: FinanceInstallment) {
  return item.status === "aberta"
    ? Math.max(0, item.amountCents - paid(item) - item.discountCents)
    : 0;
}
export function dateOfLastPayment(item: FinanceInstallment) {
  return item.payments.reduce((last, p) => (p.paidOn > last ? p.paidOn : last), "");
}
export function amountInput(cents: number) {
  return `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, "0")}`;
}
export function parseCents(input: string): number | null {
  const valid = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(input.trim());
  if (!valid) return null;
  const value = Number(valid[1].replaceAll(".", "") + (valid[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(value) && value < 1_000_000_000_000_000 ? value : null;
}

// Display preview only. The RPC locks the current schedule and independently calculates the discount.
export function receiptPreview(
  c: FinanceContract,
  i: FinanceInstallment,
  today: string,
  paidOn: string,
  partial?: string,
) {
  const previous = paid(i);
  const last = dateOfLastPayment(i);
  const onTime = !!paidOn && paidOn <= i.dueOn && last <= i.dueOn;
  const allowed =
    onTime && c.rule === "full_installment_2027_v1"
      ? Number((BigInt(i.amountCents) + 5n) / 10n)
      : 0;
  const due = i.amountCents - previous - allowed;
  const received = partial === undefined ? due : parseCents(partial);
  const discount = partial === undefined ? allowed : 0;
  let issue: string | undefined;
  if (c.kind === "cancelled" || i.status !== "aberta" || i.discountCents)
    issue = "Esta parcela não está em aberto.";
  else if (!paidOn || paidOn > today || paidOn < last)
    issue = "Confira a data efetiva do recebimento.";
  else if (due < 0) issue = "O valor recebido já excede o líquido. Concilie o pagamento anterior.";
  else if (partial !== undefined && (received === null || received <= 0 || received >= due))
    issue = "Informe um valor positivo abaixo da quitação ou selecione a baixa integral.";
  return { previous, onTime, discount, received, issue };
}

export function firstPlan(c: FinanceContract, count: number, due: string): ScheduleLine[] {
  if (!c.limits || count > c.limits.max || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return [];
  return splitInstallments(c.grossCents, count, due, 1).map((line) => ({
    dueOn: line.due_date,
    amountCents: line.amount_cents,
  }));
}

export function scheduleIssue(c: FinanceContract, lines: ScheduleLine[], today: string) {
  if (!c.limits || !lines.length || lines.length > c.limits.max)
    return "Preencha a quantidade e a primeira data.";
  const { start, end } = c.limits;
  if (
    lines.some(
      (l, n) =>
        !l.dueOn ||
        (n > 0 && l.dueOn <= lines[n - 1].dueOn) ||
        (start && l.dueOn < start) ||
        (end && l.dueOn > end) ||
        (c.source !== "historical" && l.dueOn < today),
    )
  )
    return "Mantenha os vencimentos em ordem, dentro do período permitido.";
  if (
    lines.some((l) => !Number.isSafeInteger(l.amountCents) || l.amountCents <= 0) ||
    lines.reduce((sum, l) => sum + l.amountCents, 0) !== c.grossCents
  )
    return "A soma das parcelas deve fechar com o valor bruto do contrato.";
  return undefined;
}

export const areaNames = {
  ...segmentNames,
  other: "Fora do mapa",
  mixed: "Várias áreas",
  restricted: "Área restrita",
};
export type AreaKey = keyof typeof areaNames;

export function areaKey(c: FinanceContract): AreaKey {
  if (!c.units) return "restricted";
  const keys = new Set(c.units.map((u) => (isSegmentKey(u.segment) ? u.segment : "other")));
  return keys.size > 1 ? "mixed" : (keys.values().next().value ?? "other");
}
const clean = (s: string) =>
  s
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
export function line(c: FinanceContract, today: string) {
  const live = c.installments.filter((i) => i.status !== "cancelada");
  const open = live.filter((i) => i.status === "aberta");
  const next = open.map((i) => i.dueOn).sort()[0];
  const received = c.installments.reduce((s, i) => s + paid(i), 0);
  const discount = live.reduce((s, i) => s + i.discountCents, 0);
  const scheduled = live.reduce((s, i) => s + i.amountCents, 0);
  const net = c.grossCents - discount;
  const remaining = c.kind === "cancelled" ? 0 : Math.max(0, net - received);
  const overdue =
    c.kind === "cancelled"
      ? 0
      : open.filter((i) => i.dueOn < today).reduce((s, i) => s + balance(i), 0);
  const paidCount = live.filter((i) => i.status === "paga").length;
  const segment = areaKey(c);
  const haystack = clean(
    [
      c.company,
      c.number,
      areaNames[segment],
      ...(c.units ?? []).flatMap((u) => [
        u.code,
        u.sector,
        isSegmentKey(u.segment) ? segmentNames[u.segment] : null,
      ]),
    ].join(" "),
  );
  return {
    c,
    received,
    discount,
    scheduled,
    net,
    remaining,
    overdue,
    next,
    paidCount,
    segment,
    haystack,
  };
}
export type Line = ReturnType<typeof line>;
export function summarize(rows: Line[]) {
  const totals = {
    gross: 0,
    discount: 0,
    received: 0,
    scheduled: 0,
    net: 0,
    open: 0,
    overdue: 0,
    unscheduled: 0,
    count: 0,
  };
  const areas = new Map<AreaKey, { key: AreaKey; gross: number; count: number }>();
  for (const row of rows) {
    if (row.c.kind !== "sale") continue;
    totals.count++;
    totals.gross += row.c.grossCents;
    totals.discount += row.discount;
    totals.received += row.received;
    totals.scheduled += row.scheduled;
    totals.net += row.net;
    totals.open += row.remaining;
    totals.overdue += row.overdue;
    if (!row.c.installments.length) totals.unscheduled += row.c.grossCents;
    const area = areas.get(row.segment) ?? { key: row.segment, count: 0, gross: 0 };
    area.count++;
    area.gross += row.c.grossCents;
    areas.set(row.segment, area);
  }
  return { ...totals, areas: [...areas.values()].sort((a, b) => b.gross - a.gross) };
}
export const filters = {
  todas: "Vendas",
  sem: "Sem parcelas",
  abertas: "Em aberto",
  vencidas: "Vencidas",
  pagas: "Com baixas",
  outros: "Outros contratos",
} as const;
export type Filter = keyof typeof filters;

export function matches(row: Line, filter: Filter) {
  if (filter === "outros") return row.c.kind !== "sale";
  if (row.c.kind !== "sale") return false;
  switch (filter) {
    case "todas":
      return true;
    case "sem":
      return !row.c.installments.length;
    case "abertas":
      return row.remaining > 0;
    case "vencidas":
      return row.overdue > 0;
    case "pagas":
      return row.paidCount > 0;
  }
}
const sorter = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
export function searchRows(rows: Line[], q: string, segment?: AreaKey) {
  const term = clean(q);
  return rows
    .filter((r) => (!segment || r.segment === segment) && (!term || r.haystack.includes(term)))
    .sort(
      (a, b) =>
        sorter.compare(a.next ?? "9999", b.next ?? "9999") ||
        sorter.compare(a.c.company ?? "", b.c.company ?? "") ||
        sorter.compare(a.c.number ?? "", b.c.number ?? ""),
    );
}
