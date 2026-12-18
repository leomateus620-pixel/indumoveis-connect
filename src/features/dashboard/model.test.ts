import { describe, expect, it } from "vitest";
import { buildAgendaItems } from "@/lib/agenda";
import type { CommercialAggregate, CommercialOverview } from "@/lib/commercial";
import {
  agendaDigest,
  availablePriceLine,
  contractedBreakdown,
  contractsLine,
  installmentSummary,
  inventoryFromOverview,
  inventoryFromSpaces,
  NOT_LAUNCHED,
  pendingActions,
  salesLine,
  segmentSeries,
  timeSeries,
} from "./model";

const aggregate = (patch: Partial<CommercialAggregate>): CommercialAggregate => ({
  total: 0,
  sold: 0,
  reserved: 0,
  negotiating: 0,
  available: 0,
  blocked: 0,
  soldPercent: null,
  knownAreaM2: null,
  soldAreaM2: null,
  areaKnownCount: 0,
  soldAreaKnownCount: 0,
  soldAreaPercent: null,
  ...patch,
});
const overview: CommercialOverview = {
  financial: true,
  activity: true,
  overall: aggregate({
    total: 566,
    sold: 398,
    available: 168,
    soldPercent: 70.3,
    grossCents: 99_671_900,
    availableGrossCents: 35_258_500,
    availablePricedCount: 153,
  }),
  segments: [
    {
      key: "p12",
      pavilionNumber: 12,
      label: "Pavilhão 12",
      description: "",
      ...aggregate({
        total: 254,
        sold: 246,
        available: 8,
        soldPercent: 96.9,
        grossCents: 500,
        availableGrossCents: 100,
      }),
    },
    {
      key: "automobile",
      pavilionNumber: null,
      label: "Salão do Automóvel",
      description: "",
      ...aggregate({
        total: 16,
        sold: 4,
        available: 12,
        soldPercent: 25,
        grossCents: 900,
        availableGrossCents: 700,
      }),
    },
    { key: "p14", pavilionNumber: 14, label: "Pavilhão 14", description: "", ...aggregate({}) },
  ],
};

describe("rótulos corrigidos", () => {
  it("detalha o contratado em espaços e taxas", () => {
    expect(
      contractedBreakdown({
        contractedCents: 65_898_049,
        spaceCents: 62_306_049,
        feesCents: 3_592_000,
        negotiatingCents: null,
        receivedCents: null,
        openCents: null,
      })?.replace(/\u00a0/g, " "),
    ).toBe("R$ 623.060,49 em espaços + R$ 35.920,00 em taxas");
    expect(contractedBreakdown(null)).toBeNull();
  });
  it("descreve vendas e a situação real dos contratos, sem sugerir assinatura", () => {
    expect(salesLine(68)).toBe("68 vendas registradas");
    expect(salesLine(1)).toBe("1 venda registrada");
    const drafts = Array.from({ length: 68 }, () => ({ status: "elaboracao" }));
    expect(contractsLine(drafts)).toBe("68 contratos em elaboração");
    expect(contractsLine(drafts)).not.toMatch(/assinatura/);
    expect(
      contractsLine([
        { status: "assinado" },
        { status: "emitido" },
        { status: "elaboracao" },
        { status: "cancelado" },
      ]),
    ).toBe(
      "3 contratos: 1 com assinatura registrada · 1 emitido, sem assinatura · 1 em elaboração",
    );
    expect(contractsLine([])).toBe("Nenhum contrato registrado");
  });
  it("usa os totais da Dashboard Comercial e ignora segmentos sem inventário", () => {
    const inv = inventoryFromOverview(overview, undefined, true);
    expect([inv.taken, inv.total, inv.available, inv.percent]).toEqual([398, 566, 168, 70.3]);
    expect(inv.segments.map((s) => s.key)).toEqual(["p12", "automobile"]);
    expect(availablePriceLine(inv)).toBe("153 de 168 com preço");
    expect(inv.valueBasis).toBe("table");
    expect(inventoryFromOverview(overview, undefined, false).grossCents).toBeNull();
  });
  it("soma o valor contratado por segmento a partir dos lotes vendidos", () => {
    const lot = (segmentKey: "p12" | "automobile", cents: number, status = "vendido") => ({
      id: `${segmentKey}-${cents}`,
      segmentKey,
      code: "1",
      environmentId: null,
      geometryId: null,
      areaM2: null,
      areaPending: false,
      status: status as "vendido",
      pricingState: "priced",
      cornerState: null,
      deal: { id: "d", status: "contratada", spacePriceCents: cents },
    });
    const inv = inventoryFromOverview(
      overview,
      {
        lots: [
          lot("p12", 300),
          lot("p12", 200),
          lot("automobile", 50),
          lot("p12", 999, "reservado"),
        ],
        events: [],
        totals: null,
      },
      true,
    );
    expect(inv.valueBasis).toBe("contracted");
    const series = segmentSeries(inv, "valor");
    expect(series.points.map((p) => [p.key, p.value, p.cumulative])).toEqual([
      ["automobile", 50, 50],
      ["p12", 500, 550],
    ]);
    expect(series.target).toBe(99_671_900);
    expect(segmentSeries(inv, "unidades").total).toBe(250);
  });
});

describe("visão segura", () => {
  it("conta indisponíveis sem expor valores", () => {
    const inv = inventoryFromSpaces([
      {
        code: "P3-1",
        sector: "Pavilhão 3",
        commercial_status: "disponivel",
        area_m2: 10,
        list_price_cents: 500,
      },
      {
        code: "P3-2",
        sector: "Pavilhão 3",
        commercial_status: "indisponivel",
        area_m2: 30,
        list_price_cents: 900,
      },
      { code: "EXT-1", sector: "Área externa", commercial_status: "indisponivel", area_m2: null },
    ]);
    expect([inv.total, inv.taken, inv.available]).toEqual([3, 2, 1]);
    expect(inv.areaPercent).toBe(75);
    expect([inv.grossCents, inv.availableGrossCents, inv.valueBasis]).toEqual([null, null, null]);
    expect(inv.segments.map((s) => [s.key, s.taken, s.total, s.valueCents])).toEqual([
      ["p3", 1, 2, null],
      ["external", 1, 1, null],
    ]);
  });
});

describe("parcelas", () => {
  it("sem parcelas, a tela usa o estado vazio em vez de zeros", () => {
    const empty = installmentSummary([], "2026-12-18");
    expect(empty.count).toBe(0);
    expect(NOT_LAUNCHED).toBe("Sem parcelas lançadas");
    expect(
      installmentSummary(
        [{ status: "cancelada", amount_cents: 100, due_date: "2026-01-01" }],
        "2026-12-18",
      ).count,
    ).toBe(0);
  });
  it("separa previsto, recebido, em aberto e vencido", () => {
    const s = installmentSummary(
      [
        {
          status: "paga",
          amount_cents: 1000,
          due_date: "2026-11-01",
          payments: [{ amount_cents: 1000 }],
        },
        {
          status: "aberta",
          amount_cents: 1000,
          due_date: "2026-12-01",
          payments: [{ amount_cents: 400 }],
        },
        { status: "aberta", amount_cents: 500, due_date: "2027-01-10", payments: [] },
        { status: "cancelada", amount_cents: 9999, due_date: "2026-01-01" },
      ],
      "2026-12-18",
    );
    expect(s).toMatchObject({
      count: 3,
      forecastCents: 2500,
      receivedCents: 1400,
      openCents: 1100,
      overdueCents: 600,
      overdueCount: 1,
    });
  });
});

describe("agenda unificada", () => {
  const items = buildAgendaItems({
    timeZone: "America/Sao_Paulo",
    activities: [
      {
        id: "late",
        title: "Atrasada",
        status: "aberta",
        start_at: "2026-12-10T12:00:00Z",
        end_at: "2026-12-10T13:00:00Z",
        all_day: false,
      },
      {
        id: "soon",
        title: "Reunião",
        status: "aberta",
        start_at: "2026-12-20T12:00:00Z",
        end_at: "2026-12-20T13:00:00Z",
        all_day: false,
      },
      {
        id: "done",
        title: "Feita",
        status: "concluida",
        start_at: "2026-12-19T12:00:00Z",
        end_at: "2026-12-19T13:00:00Z",
        all_day: false,
      },
      {
        id: "far",
        title: "Longe",
        status: "aberta",
        start_at: "2027-02-01T12:00:00Z",
        end_at: "2027-02-01T13:00:00Z",
        all_day: false,
      },
      // 02:00 UTC ainda é o dia anterior em São Paulo.
      {
        id: "edge",
        title: "Virada",
        status: "aberta",
        start_at: "2026-12-19T02:00:00Z",
        end_at: "2026-12-19T02:30:00Z",
        all_day: false,
      },
    ],
    inspections: [
      {
        id: "i1",
        kind: "entrega",
        status: "agendada",
        scheduled_for: "2026-12-19",
        spaces: { code: "P3-1" },
      },
    ],
    installments: [{ id: "p1", number: 1, status: "aberta", due_date: "2026-12-24" }],
  });
  it("junta atividades, vistorias e vencimentos dos próximos 7 dias, por data", () => {
    const digest = agendaDigest(items, "2026-12-18");
    expect(digest.week.map((i) => i.key)).toEqual([
      "edge",
      "inspection-i1",
      "soon",
      "installment-p1",
    ]);
    expect(digest.overdue.map((i) => i.key)).toEqual(["late"]);
    expect(digest.perDay).toEqual([1, 1, 1, 0, 0, 0, 1]);
    expect(digest.metrics).toMatchObject({ open: 4, overdue: 1, completed: 1 });
  });
});

describe("pendências e evolução no tempo", () => {
  it("reaproveita as regras de pendência", () => {
    const rows = pendingActions({
      deals: [
        { id: "d1", status: "reservada", companies: { trade_name: "Alfa" } },
        { id: "d2", status: "reservada", companies: { trade_name: "Beta" } },
      ],
      contracts: [
        {
          id: "c1",
          deal_id: "d2",
          status: "emitido",
          number: "9/2027",
          companies: { trade_name: "Beta" },
        },
      ],
      overdueInstallments: [{ id: "p1", number: 2, due_date: "2026-12-01" }],
      inspections: [{ id: "i1", kind: "entrega", status: "agendada", scheduled_for: null }],
    });
    expect(rows.map((r) => r.tag)).toEqual([
      "Parcela vencida",
      "Reserva sem contrato",
      "Aguardando assinatura",
      "Vistoria pendente",
    ]);
    expect(rows.find((r) => r.tag === "Reserva sem contrato")?.title).toBe("Alfa");
  });
  it("não inventa série temporal sem datas de assinatura", () => {
    expect(timeSeries([])).toEqual([]);
    expect(timeSeries([{ date: "2027-01-05", signed: 0, cancelled: 1 }])).toEqual([]);
    expect(
      timeSeries([
        { date: "2027-02-01", signed: 1, cancelled: 0 },
        { date: "2027-01-05", signed: 2, cancelled: 0 },
      ]).map((p) => [p.label, p.cumulative]),
    ).toEqual([
      ["05/01/2027", 2],
      ["01/02/2027", 3],
    ]);
  });
});
