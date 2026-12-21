import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CommercialAggregate, CommercialLot, CommercialOverview } from "@/lib/commercial";
import { CommercialDashboard } from "./CommercialDashboard";

const api = vi.hoisted(() => ({
  useMe: vi.fn(),
  useEdition: vi.fn(),
  useCommercialOverview: vi.fn(),
  useHistoricalSalePending: vi.fn(() => ({ data: [] })),
  useCommercialDetails: vi.fn(),
}));
vi.mock("@/lib/api", () => api);

const populated: CommercialAggregate = {
  total: 2,
  sold: 1,
  available: 1,
  reserved: 0,
  blocked: 0,
  negotiating: 0,
  soldPercent: 50,
  knownAreaM2: 4,
  areaKnownCount: 1,
  soldAreaM2: 4,
  soldAreaKnownCount: 1,
  soldAreaPercent: 100,
  grossCents: 108000,
  pricedCount: 1,
  availableGrossCents: null,
  availablePricedCount: 0,
};
const empty: CommercialAggregate = {
  total: 0,
  sold: 0,
  available: 0,
  reserved: 0,
  blocked: 0,
  negotiating: 0,
  soldPercent: null,
  knownAreaM2: null,
  areaKnownCount: 0,
  soldAreaM2: null,
  soldAreaKnownCount: 0,
  soldAreaPercent: null,
};

const lot: CommercialLot = {
  id: "11111111-1111-4111-8111-111111111111",
  segmentKey: "p12",
  code: "1",
  environmentId: null,
  geometryId: null,
  status: "vendido",
  areaM2: 4,
  areaPending: false,
  pricingState: "priced",
  cornerState: null,
  tariffCents: 27000,
  grossCents: 108000,
};

function stub(financial: boolean, admin = true) {
  const overview: CommercialOverview = {
    financial,
    activity: true,
    overall: populated,
    segments: [
      { key: "p3", pavilionNumber: 3, label: "Pavilhão 3", description: "Fornecedores", ...empty },
      { key: "p12", pavilionNumber: 12, label: "Pavilhão 12", description: "Móveis", ...populated },
    ],
  };
  api.useMe.mockReturnValue({
    data: {
      roles: admin ? ["admin"] : ["comercial", "financeiro"],
      perms: {
        empresas: { read: true },
        contratos: { read: true },
        mapa: { read: true },
        comercial: { read: true },
        financeiro: { read: financial },
      },
    },
    isSuccess: true,
  });
  api.useEdition.mockReturnValue({ data: { name: "Indumóveis 2027" }, isSuccess: true });
  api.useCommercialOverview.mockReturnValue({ data: overview });
  api.useCommercialDetails.mockReturnValue({
    data: {
      lots: [lot],
      events: [],
      totals: financial
        ? { contractedCents: null, negotiatingCents: null, openCents: null, receivedCents: null }
        : null,
    },
  });
}

describe("commercial dashboard", () => {
  it("mostra as cinco contagens por toque sem trocar o segmento ou inventar dados para linhas vazias", () => {
    stub(true);
    const onSearch = vi.fn();
    render(<CommercialDashboard search={{ segmento: "p12" }} onSearch={onSearch} />);
    const toggle = screen.getByRole("button", { name: "Contagens" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    const matrix = within(screen.getByRole("region", { name: "Ocupação por segmento" }));
    const full = matrix.getByRole("button", { name: /Pavilhão 12/ });
    expect(full).toHaveAccessibleDescription(/Reservados 0 de 2/);
    expect(full).toHaveTextContent("Em negociação 0 de 2");
    expect(full).toHaveTextContent("Disponíveis 1 de 2");
    expect(matrix.getByRole("button", { name: /Pavilhão 3/ })).not.toHaveTextContent(/de 0/);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(onSearch).not.toHaveBeenCalled();
  });
  it("shows P1's complete fixed-price potential and documentary lot prices", () => {
    stub(true);
    const p1 = {
      ...populated,
      total: 15,
      sold: 0,
      available: 15,
      pricedCount: 15,
      availablePricedCount: 15,
      grossCents: 13200000,
      availableGrossCents: 13200000,
      knownAreaM2: 1203.62,
      areaKnownCount: 15,
    };
    api.useCommercialOverview.mockReturnValue({
      data: {
        financial: true,
        activity: true,
        overall: p1,
        segments: [
          { ...p1, key: "p1", pavilionNumber: 1, label: "Pavilhão 1", description: "ARQ & DESIGN" },
        ],
      },
    });
    api.useCommercialDetails.mockReturnValue({
      data: {
        events: [],
        totals: null,
        lots: [
          {
            ...lot,
            segmentKey: "p1",
            code: "15",
            areaM2: 32.33,
            pricingBasis: "fixed",
            tariffCents: null,
            grossCents: 450000,
          },
        ],
      },
    });
    render(<CommercialDashboard search={{ segmento: "p1" }} onSearch={vi.fn()} />);
    expect(screen.getAllByText(/132\.000,00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("15 de 15 com preço de tabela").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Preço por espaço").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/4\.500,00/).length).toBeGreaterThan(0);
  });
  it("does not show cached dashboard data to a non-admin with both module grants", () => {
    stub(true, false);
    render(<CommercialDashboard search={{}} onSearch={vi.fn()} />);
    expect(screen.queryByText("50%")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Potencial de tabela" })).toBeNull();
    expect(api.useCommercialOverview).toHaveBeenLastCalledWith(false);
  });
  it("shows partial prices and no percentage for a segment without inventory", () => {
    stub(true);
    const onSearch = vi.fn();
    const { rerender } = render(<CommercialDashboard search={{}} onSearch={onSearch} />);
    expect(screen.getByText("1 de 2 com preço de tabela")).toBeVisible();
    expect(screen.getByText("50%", { selector: ".cd-sold strong" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Pavilhão 3.*sem inventário/i }));
    expect(onSearch).toHaveBeenCalledWith({ segmento: "p3", lote: undefined, venda: undefined });
    rerender(<CommercialDashboard search={{ segmento: "p3" }} onSearch={onSearch} />);
    expect(screen.getAllByText("Sem inventário comercial confirmado").length).toBeGreaterThan(0);
    expect(screen.queryByRole("region", { name: "Indicadores do recorte" })).toBeNull();
  });

  it("shows status counts and removes price columns without financial access", () => {
    stub(false);
    render(<CommercialDashboard search={{}} onSearch={vi.fn()} />);
    const status = screen.getByRole("combobox", { name: "Situação das unidades" });
    expect(within(status).getByRole("option", { name: "Vendidos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /1 vendido de 2/ })).toBeVisible();
    expect(screen.queryByRole("columnheader", { name: "Preço de tabela" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Potencial de tabela" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Movimentação comercial" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Área cadastrada" })).toBeVisible();
    expect(screen.queryByRole("columnheader", { name: "Preço de referência" })).toBeNull();
    expect(screen.queryByText(/1\.080,00/)).toBeNull();
  });

  it("não indexa empresas ou referências de módulos ocultos em uma projeção mais ampla", () => {
    stub(false);
    const { data: me } = api.useMe();
    me.perms.empresas.read = false;
    me.perms.contratos.read = false;
    api.useCommercialDetails.mockReturnValue({
      data: {
        lots: [
          {
            ...lot,
            deal: {
              id: "X",
              companyName: "Oficina privada",
              spacePriceCents: 43117,
              status: "contratada",
            },
          },
        ],
        sales: [
          {
            id: "X",
            lotCount: 1,
            companyName: "Oficina privada",
            contractNumber: "XYZ/2027",
            contractCents: 43117,
            documentState: "signed",
          },
        ],
        events: [],
        totals: null,
      },
    });
    const { rerender } = render(<CommercialDashboard search={{}} onSearch={vi.fn()} />);
    expect(document.body).not.toHaveTextContent(/Oficina privada|XYZ|431,17|Assinatura registrada/);
    expect(screen.queryByRole("tab", { name: "Conciliação" })).toBeNull();
    const query = screen.getByPlaceholderText("Buscar por código");
    for (const value of ["Oficina", "XYZ"]) {
      fireEvent.change(query, { target: { value } });
      expect(screen.getByText(/Nenhuma venda corresponde/)).toBeVisible();
    }
    rerender(<CommercialDashboard search={{ aba: "unidades" }} onSearch={vi.fn()} />);
    expect(document.body).not.toHaveTextContent(/Oficina privada|XYZ|431,17/);
    fireEvent.change(screen.getByPlaceholderText(/Código, segmento/), {
      target: { value: "Oficina" },
    });
    expect(screen.getByText("Nenhuma unidade encontrada")).toBeVisible();
  });
  it("mantém o denominador e deixa a situação restrita ao explorador", () => {
    stub(true);
    const onSearch = vi.fn();
    const lots = [
      lot,
      { ...lot, id: "other", status: "disponivel", code: "02", grossCents: null, areaM2: null },
    ];
    api.useCommercialDetails.mockReturnValue({ data: { lots, events: [], totals: null } });
    render(<CommercialDashboard search={{ situacao: "disponivel" }} onSearch={onSearch} />);
    expect(screen.getByText("1 vendido de 2")).toBeVisible();
    expect(screen.getByText("1 disponível de 2")).toBeVisible();
    expect(screen.getAllByRole("button", { name: /Módulo 02/ })[0]).toBeInTheDocument();
    const region = screen.getByRole("region", { name: "Indicadores do recorte" });
    fireEvent.click(within(region).getByRole("button", { name: /Disponíveis/ }));
    expect(onSearch).toHaveBeenCalledWith(
      expect.objectContaining({ aba: "unidades", situacao: "disponivel" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /disponível sem preço/i }));
    expect(onSearch).toHaveBeenCalledWith(
      expect.objectContaining({ aba: "unidades", pendencia: "disponivel", situacao: "disponivel" }),
    );
  });
  it("explica uma venda mista sem inferir recebimento e sem atribuir taxas ao segmento", () => {
    stub(true);
    const data = {
      lots: [lot],
      events: [],
      sales: [
        {
          id: "one",
          lotCount: 1,
          companyName: "A",
          origin: "historical",
          completeScope: false,
          contractNumber: null,
          contractCents: 0,
          documentState: "pending_document",
        },
      ],
      totals: {
        contractedCents: 0,
        spaceCents: 0,
        feesCents: null,
        receivedCents: null,
        openCents: null,
        negotiatingCents: null,
        mixedDealsExcluded: 1,
        paymentCount: 0,
        installmentCount: 0,
        negotiationCount: 0,
      },
    };
    api.useCommercialDetails.mockReturnValue({ data });
    render(<CommercialDashboard search={{ segmento: "p12" }} onSearch={vi.fn()} />);
    expect(screen.getByText("Valor atribuível")).toBeVisible();
    expect(screen.getByText(/Taxas e pagamentos dessas vendas/)).toBeVisible();
    expect(screen.getByText("Sem pagamentos")).toBeVisible();
    expect(screen.getByText("Sem parcelas")).toBeVisible();
    expect(screen.getByText("Sem negociações")).toBeVisible();
    expect(screen.getAllByText(/R\$\s*0,00/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Ver vendas importadas" })).toBeVisible();
  });
});
