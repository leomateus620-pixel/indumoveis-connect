import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  armCompaniesScroll,
  buildOverview,
  classifySale,
  clusterPoints,
  companiesReturnSearch,
  HOST_IBGE,
  isValidCnpj,
  listCompanies,
  PARK_ACCESS,
  peekCompaniesScroll,
  registeredSales,
  rememberCompaniesScroll,
  takeCompaniesScroll,
  type Municipality,
  type OriginPayload,
  type SaleFact,
} from "./model";
import { parseOsrm, resolveRoutes, routeUrl, type CachedRoute } from "./routes";
import { loadOriginFacts, ORIGIN_DENIED } from "@/lib/exhibitor-origin.server";
import {
  projectReferenceCoordinate,
  projectReferenceNode,
} from "@/features/commercial-map/urbanReference";

/** CNPJ válido a partir de raiz (8) + estabelecimento (4). */
function cnpj(root: string, branch = "0001") {
  const base = `${root}${branch}`;
  const digit = (value: string) => {
    let sum = 0;
    for (let i = 0; i < value.length; i += 1)
      sum += Number(value[i]) * (((value.length - i - 1) % 8) + 2);
    const rest = 11 - (sum % 11);
    return rest >= 10 ? 0 : rest;
  };
  const first = digit(base);
  return `${base}${first}${digit(`${base}${first}`)}`;
}
const SANTA_ROSA: Municipality = {
  ibge: HOST_IBGE,
  name: "Santa Rosa",
  state: "RS",
  lat: -27.8702,
  lon: -54.4796,
  sourceVersion: "IBGE teste",
};
const SANTO_CRISTO: Municipality = {
  ibge: "4317905",
  name: "Santo Cristo",
  state: "RS",
  lat: -27.8263,
  lon: -54.662,
};
const PORTO_ALEGRE: Municipality = {
  ibge: "4314902",
  name: "Porto Alegre",
  state: "RS",
  lat: -30.0318,
  lon: -51.2065,
};

let seq = 0;
function sale(patch: Partial<SaleFact> = {}): SaleFact {
  seq += 1;
  const doc = cnpj(String(10_000_000 + seq));
  return {
    dealId: `deal-${seq}`,
    contractNumber: `${seq}/2027`,
    dealStatus: "contratada",
    contractStatus: "elaboracao",
    signed: false,
    historical: true,
    collective: false,
    occupants: null,
    unitCount: 1,
    companyId: `company-${seq}`,
    tradeName: `Fantasia ${seq}`,
    legalName: `Razão ${seq} LTDA`,
    registryDoc: { kind: "cnpj", cnpj: doc },
    snapshotDoc: { kind: "none", cnpj: null },
    registryCity: "SANTA ROSA",
    registryState: "RS",
    registryMunicipality: SANTA_ROSA,
    link: null,
    ...patch,
  };
}
const payload = (sales: SaleFact[], patch: Partial<OriginPayload> = {}): OriginPayload => ({
  edition: { id: "e-2027", year: 2027, historical: false },
  canSeeCandidates: false,
  restricted: 0,
  sales,
  ...patch,
});
const noDoc = { kind: "none", cnpj: null } as const;

beforeEach(() => {
  seq = 0;
});

describe("recorte comercial", () => {
  it("separa venda em elaboração de venda assinada e nunca promove a contratada", () => {
    const data = payload([
      sale(),
      sale({ signed: true, contractStatus: "assinado", historical: false }),
    ]);
    const all = buildOverview(data, false);
    expect(all).toMatchObject({ registered: 2, draft: 1, signed: 1, eligible: 2, evidence: "ok" });
    const signed = buildOverview(data, true);
    expect(signed).toMatchObject({ eligible: 1, resolved: 1 });
    expect(
      listCompanies(data, { signedOnly: false, ibge: HOST_IBGE }).map((row) => row.saleState),
    ).toEqual(["em_elaboracao", "assinada"]);
    // Só há vendas em elaboração: o filtro mostra ausência, não zero.
    expect(buildOverview(payload([sale()]), true).evidence).toBe("unsigned");
  });

  it("exclui cancelamento, reversão e venda sem assinatura fora da importação histórica", () => {
    const data = payload([
      sale({ contractStatus: "cancelado" }),
      sale({ dealStatus: "cancelada" }),
      sale({ dealStatus: "negociacao" }),
      sale({ historical: false, signed: false }),
    ]);
    expect(registeredSales(data.sales)).toHaveLength(0);
    expect(buildOverview(data, false).evidence).toBe("none");
  });

  it("deduplica pela venda, nunca pelo número do contrato", () => {
    const first = sale({ contractNumber: "10/2027" });
    const second = sale({ contractNumber: "10/2027" });
    const repeated = { ...first, contractNumber: "10-B/2027" };
    const sales = registeredSales([first, second, repeated]);
    expect(sales).toHaveLength(2);
    expect(sales[0]?.contractNumbers).toEqual(["10/2027", "10-B/2027"]);
    expect(buildOverview(payload([first, second, repeated]), false)).toMatchObject({
      eligible: 2,
      uniqueCnpjs: 2,
    });
  });

  it("vários lotes ou vendas do mesmo CNPJ não criam novos CNPJs", () => {
    const first = sale({ unitCount: 7 });
    const second = sale({ registryDoc: first.registryDoc, companyId: first.companyId });
    const overview = buildOverview(payload([first, second]), false);
    expect(overview.points).toEqual([
      expect.objectContaining({ ibge: HOST_IBGE, sales: 2, cnpjs: 1 }),
    ]);
    expect(overview.uniqueCnpjs).toBe(1);
    expect(
      listCompanies(payload([first]), { signedOnly: false, ibge: HOST_IBGE })[0]?.unitCount,
    ).toBe(7);
  });

  it("edição sem vendas comparáveis mostra ausência de evidência, não zero", () => {
    const overview = buildOverview(
      payload([], { edition: { id: "e-2025", year: 2025, historical: true } }),
      false,
    );
    expect(overview).toMatchObject({ evidence: "none", points: [], host: null, queue: [] });
  });
});

describe("resolução de origem", () => {
  it("preserva zeros à esquerda e valida dígitos verificadores", () => {
    expect(isValidCnpj("01841935000163")).toBe(true);
    expect(isValidCnpj("1841935000163")).toBe(false);
    expect(isValidCnpj("01841935000164")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(classifySale(sale({ registryDoc: { kind: "invalid", cnpj: null } })).status).toBe(
      "documento_invalido",
    );
    expect(
      classifySale(sale({ registryDoc: { kind: "cnpj", cnpj: "01841935000164" } })).status,
    ).toBe("documento_invalido");
  });

  it("nunca desenha CPF no mapa", () => {
    const person = sale({ registryDoc: { kind: "cpf", cnpj: null } });
    expect(classifySale(person)).toMatchObject({ status: "sem_documento", cnpj: null });
    expect(buildOverview(payload([person]), false).points).toEqual([]);
  });

  it("prefere o documento do retrato e acusa divergência com o cadastro", () => {
    const snapshot = cnpj("22333444");
    expect(
      classifySale(sale({ snapshotDoc: { kind: "cnpj", cnpj: snapshot }, registryDoc: noDoc }))
        .cnpj,
    ).toBe(snapshot);
    const conflict = classifySale(sale({ snapshotDoc: { kind: "cnpj", cnpj: snapshot } }));
    expect(conflict.status).toBe("divergencia");
    expect(conflict.municipality).toBeNull();
  });

  it("não troca filial por matriz", () => {
    const matriz = cnpj("55666777", "0001");
    const filial = cnpj("55666777", "0002");
    const data = payload([
      sale({ registryDoc: { kind: "cnpj", cnpj: matriz }, registryMunicipality: PORTO_ALEGRE }),
      sale({ registryDoc: { kind: "cnpj", cnpj: filial } }),
    ]);
    const overview = buildOverview(data, false);
    expect(overview.uniqueCnpjs).toBe(2);
    expect(overview.points.map((point) => point.ibge).sort()).toEqual(
      [PORTO_ALEGRE.ibge, HOST_IBGE].sort(),
    );
    const mismatch = classifySale(
      sale({
        registryDoc: { kind: "cnpj", cnpj: filial },
        link: {
          status: "confirmado",
          cnpj: matriz,
          legalName: null,
          city: "PORTO ALEGRE",
          state: "RS",
          municipality: PORTO_ALEGRE,
          conflict: false,
          note: null,
          sourceVersion: "teste",
          version: 1,
        },
      }),
    );
    expect(mismatch.status).toBe("divergencia");
    expect(mismatch.reason).toContain("matriz × filial");
  });

  it("acusa divergência entre a cidade do cadastro e a da Receita", () => {
    const base = sale();
    const result = classifySale({
      ...base,
      registryMunicipality: SANTO_CRISTO,
      link: {
        status: "confirmado",
        cnpj: base.registryDoc.cnpj,
        legalName: "RAZAO RFB",
        city: "SANTA ROSA",
        state: "RS",
        municipality: SANTA_ROSA,
        conflict: false,
        note: null,
        sourceVersion: "teste",
        version: 1,
      },
    });
    expect(result).toMatchObject({ status: "divergencia", rfbCity: "SANTA ROSA/RS" });
  });

  it("mantém candidato e cadastro sem município fora dos pontos e dos indicadores", () => {
    const candidate = sale({
      registryDoc: noDoc,
      registryCity: null,
      registryState: null,
      registryMunicipality: null,
      link: {
        status: "candidato",
        cnpj: null,
        legalName: null,
        city: "SANTO CRISTO",
        state: "RS",
        municipality: SANTO_CRISTO,
        conflict: true,
        note: "pendente",
        sourceVersion: "teste",
        version: 1,
      },
    });
    const unknown = sale({ registryCity: "Cidade Inexistente", registryMunicipality: null });
    const data = payload([sale(), candidate, unknown]);
    const overview = buildOverview(data, false);
    expect(overview).toMatchObject({ eligible: 3, resolved: 1, uniqueCnpjs: 1 });
    expect(overview.points.map((point) => point.ibge)).toEqual([HOST_IBGE]);
    expect(overview.queue).toEqual([
      { status: "candidato", count: 1 },
      { status: "sem_correspondencia", count: 1 },
    ]);
    const queue = listCompanies(data, { signedOnly: false });
    expect(queue.map((row) => row.status)).toEqual(["candidato", "sem_correspondencia"]);
    // Sem permissão de edição, o CNPJ candidato não sai do servidor.
    expect(queue[0]?.candidate).toMatchObject({
      cnpj: null,
      conflict: true,
      city: "Santo Cristo/RS",
    });
  });

  it("venda coletiva não recebe CNPJ de ocupante nem repete a venda nos indicadores", () => {
    const group = sale({
      tradeName: "Grupo Coletivo",
      collective: true,
      occupants: ["Ocupante A Ltda", "Ocupante B Ltda"],
      registryDoc: noDoc,
      registryCity: null,
      registryMunicipality: null,
    });
    const data = payload([sale(), group]);
    const overview = buildOverview(data, false);
    expect(overview).toMatchObject({ eligible: 2, resolved: 1, uniqueCnpjs: 1 });
    const [row] = listCompanies(data, { signedOnly: false });
    expect(row).toMatchObject({ status: "sem_documento", cnpj: null, collective: true });
    expect(row?.occupants).toEqual(["Ocupante A Ltda", "Ocupante B Ltda"]);
    expect(row?.reason).toContain("ocupante não substitui");
  });

  it("nunca liga Santa Rosa a Santa Rosa e declara só distância geodésica", () => {
    const overview = buildOverview(
      payload([sale(), sale({ registryMunicipality: SANTO_CRISTO })]),
      false,
    );
    expect(overview.points.find((point) => point.isHost)?.geodesicKm).toBeNull();
    const other = overview.points.find((point) => !point.isHost);
    expect(other?.geodesicKm).toBeGreaterThan(10);
    expect(other?.geodesicKm).toBeLessThan(30);
  });
});

describe("permissão", () => {
  it("nega a leitura sem Empresas e Comercial e não registra documentos", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const denied = { rpc: async () => ({ data: null, error: { code: "42501", message: "x" } }) };
    await expect(loadOriginFacts(denied as never, "e-2027")).rejects.toThrow(ORIGIN_DENIED);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("mapa", () => {
  it("agrupa colisões na posição real do maior município", () => {
    const clusters = clusterPoints(
      [
        { id: "a", x: 100, y: 100, weight: 2 },
        { id: "b", x: 110, y: 104, weight: 30 },
        { id: "c", x: 400, y: 100, weight: 1 },
      ],
      34,
    );
    expect(clusters).toEqual([
      { anchor: "b", members: ["b", "a"], x: 110, y: 104 },
      { anchor: "c", members: ["c"], x: 400, y: 100 },
    ]);
  });

  it("usa como destino o nó do portão já registrado na referência do entorno", () => {
    const expected = projectReferenceNode(PARK_ACCESS.osmNode);
    const actual = projectReferenceCoordinate([PARK_ACCESS.lon, PARK_ACCESS.lat]);
    expect(actual[0]).toBeCloseTo(expected[0], 6);
    expect(actual[1]).toBeCloseTo(expected[1], 6);
  });
});

describe("retorno para Empresas", () => {
  it("preserva edição, busca, área, tipo, contrato e cartões abertos", () => {
    expect(
      companiesReturnSearch({
        edition: "e-2027",
        q: "atena",
        area: "Pavilhão 12",
        unit: "modulo",
        contract: "elaboracao",
        expanded: "a,b",
        m: HOST_IBGE,
        fila: true,
        assinadas: true,
      }),
    ).toEqual({
      edition: "e-2027",
      q: "atena",
      area: "Pavilhão 12",
      unit: "modulo",
      contract: "elaboracao",
      expanded: "a,b",
    });
  });

  it("devolve a posição de rolagem uma única vez", () => {
    rememberCompaniesScroll(1234.6);
    // Sem passar pelo botão de voltar do mapa, a lista abre no topo.
    expect(peekCompaniesScroll()).toBeNull();
    armCompaniesScroll();
    expect(peekCompaniesScroll()).toBe(1235);
    expect(takeCompaniesScroll()).toBe(1235);
    expect(takeCompaniesScroll()).toBeNull();
  });
});

describe("rotas rodoviárias", () => {
  const targets = [
    { ibge: "4317905", lat: -27.8263, lon: -54.662 },
    { ibge: "4318002", lat: -28.6578, lon: -56.0036 },
  ];
  const now = new Date("2026-12-18T12:00:00Z");

  it("envia só coordenadas públicas ao provedor", () => {
    const url = routeUrl(targets[0]!);
    expect(url).toContain("-54.66200,-27.82630;-54.47771,-27.84344");
    expect(url).not.toMatch(/\d{14}/);
  });

  it("falha do provedor vira indisponível, sem distância e sem gravar no cache", async () => {
    const { routes, store } = await resolveRoutes({
      targets,
      cached: [],
      now,
      fetchRoute: async () => {
        throw new Error("timeout");
      },
    });
    expect(routes).toEqual([
      expect.objectContaining({ status: "indisponivel", distanceKm: null, line: [] }),
      expect.objectContaining({ status: "indisponivel", distanceKm: null, line: [] }),
    ]);
    expect(store).toEqual([]);
  });

  it("usa o cache válido, consulta o que falta e registra município sem rota", async () => {
    const cached: CachedRoute[] = [
      {
        ibge_code: "4317905",
        status: "ok",
        distance_m: 24_310,
        duration_s: 1_500,
        geometry: [
          [-54.66, -27.82],
          [-54.47, -27.84],
        ],
        fetched_at: "2026-12-01T00:00:00Z",
        expires_at: "2027-03-01T00:00:00Z",
      },
    ];
    const fetchRoute = vi.fn(async () => parseOsrm({ code: "NoRoute" }));
    const { routes, store } = await resolveRoutes({ targets, cached, now, fetchRoute });
    expect(fetchRoute).toHaveBeenCalledTimes(1);
    expect(routes[0]).toMatchObject({ status: "ok", distanceKm: 24.3, durationMin: 25 });
    expect(routes[1]).toMatchObject({ status: "sem_rota", distanceKm: null });
    expect(store).toHaveLength(1);
    // Cache vencido volta a consultar.
    const expired = await resolveRoutes({
      targets: [targets[0]!],
      cached,
      now: new Date("2027-04-01T00:00:00Z"),
      fetchRoute,
    });
    expect(expired.routes[0]?.status).toBe("sem_rota");
  });

  it("lê distância e geometria da resposta e rejeita resposta inesperada", () => {
    const parsed = parseOsrm({
      code: "Ok",
      routes: [
        {
          distance: 10371.2,
          duration: 1198.3,
          geometry: {
            coordinates: [
              [-54.43, -27.79],
              [-54.44, -27.81],
              [-54.4777, -27.8434],
            ],
          },
        },
      ],
    });
    expect(parsed).toMatchObject({ status: "ok", distanceM: 10371, durationS: 1198 });
    expect(() => parseOsrm({ code: "Ok", routes: [] })).toThrow();
    expect(() => parseOsrm({ message: "Too Many Requests" })).toThrow();
  });
});
