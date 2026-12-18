import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CommercialAggregate } from "@/lib/commercial";
import { Dashboard } from "./Dashboard";
import { AppMenuContext } from "@/components/app/AppMenuContext";

const api = vi.hoisted(() => ({
  useMe: vi.fn(),
  useEdition: vi.fn(),
  useEditionId: vi.fn(() => "e1"),
  useUnitTerminology: vi.fn(() => ({ data: [] })),
  useCan: vi.fn(),
  useCommercialOverview: vi.fn(),
  useCommercialDetails: vi.fn(),
  useSpaces: vi.fn(),
  useContracts: vi.fn(),
  useDeals: vi.fn(() => ({ data: [] })),
  useInspections: vi.fn(() => ({ data: [] })),
  useInstallments: vi.fn(() => ({ data: [], isPending: false })),
  useActivities: vi.fn(() => ({ data: [], isPending: false, isError: false, refetch: vi.fn() })),
  useGoogleCalendarStatus: vi.fn(() => ({ data: null, isPending: false, isError: false })),
}));
vi.mock("@/lib/api", () => api);
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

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

function stub(roles: string[], modules: string[]) {
  const perms = Object.fromEntries(modules.map((m) => [m, { read: true, write: false }]));
  api.useMe.mockReturnValue({ data: { id: "u", roles, perms }, isPending: false, isError: false });
  api.useCan.mockImplementation((m: string) => ({ read: modules.includes(m), write: false }));
  api.useEdition.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      id: "e1",
      name: "Indumóveis 2027",
      starts_on: "2027-05-14",
      ends_on: "2027-05-23",
      timezone: "America/Sao_Paulo",
      opening_time: "15:00:00",
    },
  });
  api.useContracts.mockReturnValue({
    isPending: false,
    data: Array.from({ length: 68 }, (_, i) => ({ id: `c${i}`, status: "elaboracao" })),
  });
  api.useCommercialOverview.mockReturnValue({
    isError: false,
    data: {
      financial: true,
      activity: true,
      overall: aggregate({
        total: 566,
        sold: 398,
        available: 168,
        soldPercent: 70.3,
        knownAreaM2: 18352.32,
        soldAreaM2: 8289.55,
        soldAreaPercent: 45.2,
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
          ...aggregate({ total: 254, sold: 246, available: 8, soldPercent: 96.9 }),
        },
        {
          key: "external",
          pavilionNumber: null,
          label: "Área externa",
          description: "",
          ...aggregate({ total: 52, sold: 23, available: 29, soldPercent: 44.2 }),
        },
      ],
    },
  });
  api.useCommercialDetails.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      lots: [],
      events: [],
      totals: {
        contractedCents: 65_898_049,
        spaceCents: 62_306_049,
        feesCents: 3_592_000,
        negotiatingCents: null,
        receivedCents: null,
        openCents: null,
      },
      sales: Array.from({ length: 68 }, (_, i) => ({
        id: `s${i}`,
        companyName: `Empresa ${i}`,
        contractNumber: `${i + 1}/2027`,
        documentState: "pending_document",
        lotCount: 1,
        origin: "historical",
        contractCents: 1000,
      })),
    },
  });
  api.useSpaces.mockReturnValue({
    isError: false,
    data: [
      { code: "P3-1", sector: "Pavilhão 3", commercial_status: "disponivel", area_m2: 10 },
      { code: "EXT-1", sector: "Área externa", commercial_status: "indisponivel", area_m2: 10 },
    ],
  });
}
const text = () => (document.body.textContent ?? "").replace(/\u00a0/g, " ");

describe("Dashboard principal", () => {
  beforeEach(() => vi.clearAllMocks());

  it("abre a mesma gaveta do shell pelo cabeçalho da Dashboard", () => {
    stub(["admin"], ["mapa", "comercial", "agenda"]);
    const openMenu = vi.fn();
    render(
      <AppMenuContext.Provider value={openMenu}>
        <Dashboard />
      </AppMenuContext.Provider>,
    );
    const menu = screen.getByRole("button", { name: "Abrir menu" });
    expect(menu.closest("header")).toContainElement(screen.getByRole("heading", { level: 1 }));
    expect(menu).toHaveClass("md:hidden");
    fireEvent.click(menu);
    expect(openMenu).toHaveBeenCalledTimes(1);
  });

  it.each(["loading", "error", "empty"])("preserva o acesso ao menu no estado %s", (state) => {
    stub(["admin"], ["mapa", "comercial"]);
    if (state === "loading") api.useEdition.mockReturnValue({ isPending: true });
    if (state === "error")
      api.useEdition.mockReturnValue({
        isError: true,
        error: new Error("Falha"),
        refetch: vi.fn(),
      });
    if (state === "empty") api.useEdition.mockReturnValue({ data: null });
    const openMenu = vi.fn();
    render(
      <AppMenuContext.Provider value={openMenu}>
        <Dashboard />
      </AppMenuContext.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(openMenu).toHaveBeenCalledTimes(1);
  });

  it("mostra os números da Dashboard Comercial com os rótulos corrigidos", () => {
    stub(["admin"], ["mapa", "comercial", "financeiro", "contratos", "agenda", "vistorias"]);
    render(<Dashboard />);
    expect(screen.getByRole("heading", { level: 1, name: "INDUMÓVEIS 2027" })).toBeInTheDocument();
    expect(text()).toContain("14/05/2027 a 23/05/2027");
    const kpis = within(screen.getByRole("region", { name: "Indicadores da edição" }));
    expect(kpis.getByText("Contratado")).toBeInTheDocument();
    expect(text()).toContain("R$ 658.980,49");
    expect(text()).toContain("R$ 623.060,49 em espaços + R$ 35.920,00 em taxas");
    expect(text()).toContain("398 de 566 módulos e lotes vendidos");
    expect(text()).toContain("68 vendas registradas · 68 contratos em elaboração");
    expect(text()).toContain("153 de 168 com preço");
    expect(text()).toContain("Potencial bruto de tabela R$ 996.719,00");
    expect(text()).toContain("8.289,55 m² de 18.352,32 m²");
    expect(text()).not.toContain("contrato com assinatura registrada");
    expect(text()).not.toContain("Negociado");
    expect(api.useCommercialOverview).toHaveBeenCalledWith(true);
    expect(api.useSpaces).not.toHaveBeenCalled();
  });

  it("usa a nomenclatura de cada segmento", () => {
    stub(["admin"], ["mapa", "comercial", "financeiro", "contratos"]);
    render(<Dashboard />);
    const bars = within(screen.getByRole("region", { name: "Ocupação por pavilhão" }));
    expect(bars.getByText("módulos")).toBeInTheDocument();
    expect(bars.getByText("lotes")).toBeInTheDocument();
  });

  it("troca os blocos de R$ 0,00 por 'Sem parcelas lançadas'", () => {
    stub(["admin"], ["mapa", "comercial", "financeiro", "contratos"]);
    render(<Dashboard />);
    const finance = within(screen.getByRole("region", { name: "Financeiro" }));
    expect(finance.getByText("Sem parcelas lançadas")).toBeInTheDocument();
    expect(finance.queryByText("Recebido")).not.toBeInTheDocument();
    expect(finance.queryByText(/R\$\s0,00/)).not.toBeInTheDocument();
  });

  it("sem datas de assinatura, não oferece a evolução no tempo", () => {
    stub(["admin"], ["mapa", "comercial", "financeiro", "contratos"]);
    render(<Dashboard />);
    expect(screen.getByRole("button", { name: "Evolução no tempo" })).toBeDisabled();
    expect(text()).toContain("ainda não têm data de assinatura registrada");
  });

  it("agenda vazia leva direto à Agenda e informa a conexão com o Google", () => {
    stub(["admin"], ["mapa", "comercial", "agenda"]);
    render(<Dashboard />);
    expect(screen.getByText("Nenhum compromisso nos próximos 7 dias")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Abrir Agenda/ })).toHaveAttribute("href", "/agenda");
    expect(screen.getByText("Google Agenda não conectado")).toBeInTheDocument();
  });

  it("perfil sem acesso ao Comercial não chama as RPCs de admin nem vê valores", () => {
    stub(["operador"], ["mapa", "agenda"]);
    render(<Dashboard />);
    expect(api.useCommercialOverview).not.toHaveBeenCalled();
    expect(api.useCommercialDetails).not.toHaveBeenCalled();
    expect(text()).toContain("1 de 2 módulos e lotes indisponíveis");
    expect(text()).not.toContain("R$");
    expect(text()).not.toContain("Contratado");
    expect(screen.queryByRole("region", { name: "Financeiro" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Dashboard Comercial/ })).not.toBeInTheDocument();
  });
});
