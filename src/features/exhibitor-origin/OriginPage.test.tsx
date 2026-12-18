import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OriginPage } from "./OriginPage";
import { HOST_IBGE, type OriginOverview } from "./model";

const api = vi.hoisted(() => ({
  useCan: vi.fn(),
  useCompanyEditions: vi.fn(),
}));
const queries = vi.hoisted(() => ({
  useOriginOverview: vi.fn(),
  useOriginCompanies: vi.fn(),
  useOriginRoutes: vi.fn(),
}));
vi.mock("@/lib/api", () => api);
vi.mock("./queries", () => queries);
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
    className,
  }: {
    to: string;
    search?: Record<string, string>;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={`${to}?${new URLSearchParams(search ?? {}).toString()}`} className={className}>
      {children}
    </a>
  ),
}));

const overview = (patch: Partial<OriginOverview> = {}): OriginOverview => ({
  edition: { id: "e-2027", year: 2027, historical: false },
  signedOnly: false,
  evidence: "ok",
  registered: 68,
  signed: 0,
  draft: 68,
  eligible: 68,
  resolved: 45,
  uniqueCnpjs: 45,
  hostSales: 32,
  outsideSales: 13,
  states: ["RS"],
  points: [
    {
      ibge: HOST_IBGE,
      name: "Santa Rosa",
      state: "RS",
      lat: -27.87,
      lon: -54.48,
      sales: 32,
      cnpjs: 32,
      signed: 0,
      isHost: true,
      geodesicKm: null,
    },
    {
      ibge: "4317905",
      name: "Santo Cristo",
      state: "RS",
      lat: -27.83,
      lon: -54.66,
      sales: 5,
      cnpjs: 5,
      signed: 0,
      isHost: false,
      geodesicKm: 19,
    },
  ],
  host: { lat: -27.87, lon: -54.48 },
  queue: [
    { status: "candidato", count: 20 },
    { status: "sem_documento", count: 3 },
  ],
  restricted: 0,
  canSeeCandidates: true,
  municipalSource: "IBGE teste",
  ...patch,
});
const idle = {
  data: undefined,
  isPending: false,
  isError: false,
  isFetching: false,
  refetch: vi.fn(),
};

beforeEach(() => {
  api.useCan.mockReturnValue({ read: true, write: false });
  api.useCompanyEditions.mockReturnValue({
    data: [
      { id: "e-2027", name: "Indumóveis 2027", year: 2027, is_active: true },
      { id: "e-2025", name: "Indumóveis 2025", year: 2025, is_active: false },
    ],
  });
  queries.useOriginOverview.mockReturnValue({ ...idle, data: overview() });
  queries.useOriginCompanies.mockReturnValue(idle);
  queries.useOriginRoutes.mockReturnValue(idle);
});

describe("Origem dos expositores", () => {
  it("mostra cobertura com denominador e a fila fora dos indicadores", () => {
    render(<OriginPage search={{ edition: "e-2027" }} onSearch={vi.fn()} />);
    const kpis = screen.getByText("Cobertura").closest("div")!;
    expect(within(kpis).getByText("66,2%")).toBeInTheDocument();
    expect(within(kpis).getByText("45 de 68 vendas elegíveis")).toBeInTheDocument();
    expect(screen.getByText("68 vendas registradas").closest("p")).toHaveTextContent(
      "68 em elaboração (importação histórica) · 0 assinadas",
    );
    expect(screen.getByRole("button", { name: /Sem origem confirmada/ })).toHaveTextContent("23");
    // A lista de empresas só é pedida depois de escolher município ou fila.
    expect(queries.useOriginCompanies).toHaveBeenLastCalledWith("e-2027", false, null);
  });

  it("nega o acesso a quem não lê o Comercial e não consulta nada", () => {
    api.useCan.mockImplementation((module: string) => ({
      read: module === "empresas",
      write: false,
    }));
    queries.useOriginOverview.mockReturnValue(idle);
    render(<OriginPage search={{ edition: "e-2027" }} onSearch={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Acesso restrito");
    expect(queries.useOriginOverview).toHaveBeenLastCalledWith(undefined, false);
    expect(queries.useOriginRoutes).toHaveBeenLastCalledWith(undefined, false, false);
  });

  it("troca para edição sem vendas e mostra ausência de evidência, nunca zero", () => {
    queries.useOriginOverview.mockReturnValue({
      ...idle,
      data: overview({
        edition: { id: "e-2025", year: 2025, historical: true },
        evidence: "none",
        registered: 0,
        draft: 0,
        eligible: 0,
        resolved: 0,
        uniqueCnpjs: 0,
        hostSales: 0,
        outsideSales: 0,
        states: [],
        points: [],
        host: null,
        queue: [],
      }),
    });
    render(<OriginPage search={{ edition: "e-2025" }} onSearch={vi.fn()} />);
    expect(screen.getByText("Ausência de evidência comercial.")).toBeInTheDocument();
    const kpis = screen.getByText("Municípios", { selector: "dt" }).closest("div")!;
    expect(within(kpis).getByText("—")).toBeInTheDocument();
    expect(within(kpis).queryByText("0")).not.toBeInTheDocument();
  });

  it("volta para Empresas com os filtros e sem o município na URL", () => {
    render(
      <OriginPage
        search={{ edition: "e-2027", q: "atena", area: "Pavilhão 12", expanded: "a", m: HOST_IBGE }}
        onSearch={vi.fn()}
      />,
    );
    const href = screen.getByRole("link", { name: "Empresas" }).getAttribute("href")!;
    const params = new URLSearchParams(href.split("?")[1]);
    expect(Object.fromEntries(params)).toEqual({
      edition: "e-2027",
      q: "atena",
      area: "Pavilhão 12",
      expanded: "a",
    });
  });

  it("dá preferência ao nome fantasia, depois CNPJ, e separa ocupantes de venda coletiva", () => {
    queries.useOriginCompanies.mockReturnValue({
      ...idle,
      data: [
        {
          dealId: "d1",
          companyId: "c1",
          tradeName: "AP Automóveis",
          cnpj: "01841935000163",
          legalName: "FELTRACO & FELTRACO LTDA",
          contractNumbers: ["66/2027"],
          saleState: "em_elaboracao",
          unitCount: 3,
          status: "localizado",
          reason: "",
          registryCity: "SANTA ROSA/RS",
          rfbCity: "SANTA ROSA/RS",
          rfbLegalName: null,
          sourceVersion: "v",
          candidate: null,
          collective: false,
          occupants: [],
        },
        {
          dealId: "d2",
          companyId: "c2",
          tradeName: "Grupo Coletivo",
          cnpj: null,
          legalName: null,
          contractNumbers: [],
          saleState: "em_elaboracao",
          unitCount: 6,
          status: "sem_documento",
          reason: "Titular sem CNPJ registrado.",
          registryCity: null,
          rfbCity: null,
          rfbLegalName: null,
          sourceVersion: null,
          candidate: null,
          collective: true,
          occupants: ["Ocupante A Ltda"],
        },
      ],
    });
    render(<OriginPage search={{ edition: "e-2027", fila: true }} onSearch={vi.fn()} />);
    const item = screen.getByRole("link", { name: "AP Automóveis" }).closest("li")!;
    expect(item.textContent!.indexOf("AP Automóveis")).toBeLessThan(
      item.textContent!.indexOf("01.841.935/0001-63"),
    );
    expect(item.textContent!.indexOf("01.841.935/0001-63")).toBeLessThan(
      item.textContent!.indexOf("FELTRACO"),
    );
    expect(
      screen.getByText("Ocupante na origem — não titular da venda coletiva"),
    ).toBeInTheDocument();
    expect(screen.getByText("Ocupante A Ltda")).toBeInTheDocument();
  });

  it("informa rota indisponível sem inventar distância rodoviária", () => {
    queries.useOriginRoutes.mockReturnValue({
      ...idle,
      data: {
        provider: "osrm",
        attribution: "",
        unavailable: true,
        routes: [
          {
            ibge: "4317905",
            status: "indisponivel",
            distanceKm: null,
            durationMin: null,
            line: [],
            fetchedAt: null,
            expiresAt: null,
          },
        ],
      },
    });
    queries.useOriginCompanies.mockReturnValue({ ...idle, data: [] });
    render(<OriginPage search={{ edition: "e-2027", m: "4317905" }} onSearch={vi.fn()} />);
    fireEvent.click(screen.getByRole("switch", { name: "Rotas rodoviárias" }));
    expect(screen.getByText(/serviço de rotas indisponível no momento/)).toBeInTheDocument();
    const road = screen.getByText("Rota rodoviária estimada").closest("div")!;
    expect(within(road).getByText("—")).toBeInTheDocument();
    expect(within(road).getByText("serviço de rotas indisponível")).toBeInTheDocument();
    // A distância geodésica segue declarada como linha reta.
    expect(screen.getByText("19 km")).toBeInTheDocument();
  });
});
