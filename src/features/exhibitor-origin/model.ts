// Regras puras da Origem dos expositores: recorte comercial, deduplicação,
// classificação da origem e agregação por município. O servidor aplica estas
// regras sobre os fatos autorizados pelo banco; o cliente só recebe o resultado.
import { z } from "zod";

/** Sede do evento: Santa Rosa/RS no código IBGE. */
export const HOST_IBGE = "4317202";
/** Acesso veicular do parque usado como destino das rotas (nó do portão principal no OpenStreetMap). */
export const PARK_ACCESS = {
  lon: -54.4777125,
  lat: -27.8434439,
  osmNode: "2470629442",
  label: "Portão 3 do Parque de Exposições",
} as const;

export type OriginStatus =
  | "localizado"
  | "sem_documento"
  | "documento_invalido"
  | "candidato"
  | "sem_correspondencia"
  | "divergencia";

export const ORIGIN_STATUS_LABEL: Record<OriginStatus, string> = {
  localizado: "Localizado",
  sem_documento: "Sem documento",
  documento_invalido: "Documento inválido",
  candidato: "Candidato a conferir",
  sem_correspondencia: "Sem correspondência",
  divergencia: "Divergência",
};
export const QUEUE_ORDER: OriginStatus[] = [
  "candidato",
  "divergencia",
  "documento_invalido",
  "sem_correspondencia",
  "sem_documento",
];

const municipality = z.object({
  ibge: z.string().regex(/^\d{7}$/),
  name: z.string(),
  state: z.string().length(2),
  lat: z.coerce.number(),
  lon: z.coerce.number(),
  sourceVersion: z.string().optional(),
});
const doc = z.object({
  kind: z.enum(["none", "cnpj", "cpf", "invalid"]),
  cnpj: z.string().nullable(),
});
const saleFact = z.object({
  dealId: z.string(),
  contractId: z.string().nullable().optional(),
  contractNumber: z.string().nullable(),
  dealStatus: z.string(),
  contractStatus: z.string(),
  signed: z.boolean(),
  historical: z.boolean(),
  collective: z.boolean(),
  occupants: z.array(z.string()).nullable().optional(),
  unitCount: z.coerce.number(),
  companyId: z.string(),
  tradeName: z.string().nullable(),
  legalName: z.string().nullable(),
  registryDoc: doc,
  snapshotDoc: doc,
  registryCity: z.string().nullable(),
  registryState: z.string().nullable(),
  registryMunicipality: municipality.nullable(),
  link: z
    .object({
      status: z.enum(["confirmado", "candidato"]),
      cnpj: z.string().nullable(),
      legalName: z.string().nullable(),
      city: z.string(),
      state: z.string(),
      municipality: municipality.nullable(),
      conflict: z.boolean(),
      note: z.string().nullable(),
      sourceVersion: z.string(),
      version: z.coerce.number(),
    })
    .nullable(),
});
export const originPayloadSchema = z.object({
  edition: z.object({ id: z.string(), year: z.coerce.number(), historical: z.boolean() }),
  canSeeCandidates: z.boolean(),
  restricted: z.coerce.number(),
  sales: z.array(saleFact),
});
export type Municipality = z.infer<typeof municipality>;
export type SaleFact = z.infer<typeof saleFact>;
export type OriginPayload = z.infer<typeof originPayloadSchema>;

// ---------- Documento ----------
/** Valida os dois dígitos verificadores de um CNPJ com 14 dígitos (zeros à esquerda preservados). */
export function isValidCnpj(value: string | null | undefined): value is string {
  if (!value || !/^\d{14}$/.test(value) || /^(\d)\1{13}$/.test(value)) return false;
  const digit = (size: number) => {
    let sum = 0;
    for (let i = 0; i < size; i += 1) sum += Number(value[i]) * (((size - i - 1) % 8) + 2);
    const rest = 11 - (sum % 11);
    return rest >= 10 ? 0 : rest;
  };
  return digit(12) === Number(value[12]) && digit(13) === Number(value[13]);
}
export function formatCnpj(value: string) {
  return value.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

// ---------- Recorte e deduplicação ----------
export type Sale = SaleFact & { contractNumbers: string[] };

/** Regra canônica de venda: contratada, sem demo/cancelamento, histórica ou assinada. */
function isRegisteredSale(fact: SaleFact) {
  return (
    fact.dealStatus === "contratada" &&
    fact.contractStatus !== "cancelado" &&
    (fact.historical || fact.signed)
  );
}

/** Uma venda por `dealId`. Contratos repetidos nunca criam nem fundem vendas. */
export function registeredSales(facts: SaleFact[], signedOnly = false): Sale[] {
  const byDeal = new Map<string, Sale>();
  for (const fact of facts) {
    if (!isRegisteredSale(fact)) continue;
    const current = byDeal.get(fact.dealId);
    const numbers = fact.contractNumber ? [fact.contractNumber] : [];
    if (!current) byDeal.set(fact.dealId, { ...fact, contractNumbers: numbers });
    else {
      current.signed = current.signed || fact.signed;
      for (const number of numbers)
        if (!current.contractNumbers.includes(number)) current.contractNumbers.push(number);
    }
  }
  const sales = [...byDeal.values()];
  return signedOnly ? sales.filter((sale) => sale.signed) : sales;
}

// ---------- Classificação ----------
export type Classified = {
  status: OriginStatus;
  reason: string;
  /** CNPJ do estabelecimento titular; nunca CPF e nunca documento de ocupante. */
  cnpj: string | null;
  municipality: Municipality | null;
  registryCity: string | null;
  rfbCity: string | null;
};

const place = (city?: string | null, state?: string | null) =>
  city ? `${city}${state ? `/${state}` : ""}` : null;

export function classifySale(sale: SaleFact): Classified {
  const registryCity = place(sale.registryCity, sale.registryState);
  const confirmed = sale.link?.status === "confirmado" ? sale.link : null;
  const rfbCity = confirmed ? place(confirmed.city, confirmed.state) : null;
  const base = { cnpj: null, municipality: null, registryCity, rfbCity };
  const collective = sale.collective
    ? " Venda coletiva: o documento de um ocupante não substitui o do titular."
    : "";
  const docs = [sale.snapshotDoc, sale.registryDoc];
  const valid = docs
    .filter((item) => item.kind === "cnpj")
    .map((item) => item.cnpj)
    .filter(isValidCnpj);
  const snapshot = isValidCnpj(sale.snapshotDoc.cnpj) ? sale.snapshotDoc.cnpj : null;
  const registry = isValidCnpj(sale.registryDoc.cnpj) ? sale.registryDoc.cnpj : null;
  if (snapshot && registry && snapshot !== registry)
    return {
      ...base,
      status: "divergencia",
      reason: "O documento do retrato da participação difere do cadastro da empresa.",
    };
  const cnpj = snapshot ?? registry;
  if (!cnpj) {
    if (docs.some((item) => item.kind === "invalid" || (item.kind === "cnpj" && !valid.length)))
      return {
        ...base,
        status: "documento_invalido",
        reason: "O documento cadastrado não passa nos dígitos verificadores.",
      };
    if (docs.some((item) => item.kind === "cpf"))
      return {
        ...base,
        status: "sem_documento",
        reason: "Titular com CPF: pessoa física não é desenhada no mapa.",
      };
    if (sale.link?.status === "candidato")
      return {
        ...base,
        status: "candidato",
        reason: sale.link.conflict
          ? "CNPJ candidato já existe em outro cadastro; aguarda conferência."
          : "CNPJ candidato aguarda confirmação documental ou da equipe.",
      };
    return {
      ...base,
      status: "sem_documento",
      reason: `Titular sem CNPJ registrado.${collective}`,
    };
  }
  if (confirmed?.cnpj && confirmed.cnpj !== cnpj)
    return {
      ...base,
      cnpj,
      status: "divergencia",
      reason:
        confirmed.cnpj.slice(0, 8) === cnpj.slice(0, 8)
          ? "O estabelecimento do cadastro não é o mesmo do vínculo confirmado (matriz × filial)."
          : "O CNPJ do cadastro difere do vínculo confirmado.",
    };
  const linked = confirmed?.municipality ?? null;
  const registered = sale.registryMunicipality;
  if (linked && registered && linked.ibge !== registered.ibge)
    return {
      ...base,
      cnpj,
      status: "divergencia",
      reason: "A cidade do cadastro difere da cidade informada pela Receita.",
    };
  const found = linked ?? registered;
  if (!found)
    return {
      ...base,
      cnpj,
      status: "sem_correspondencia",
      reason: registryCity
        ? "Município/UF do cadastro não encontrado na referência do IBGE."
        : "Cadastro sem município/UF para localizar na referência do IBGE.",
    };
  return { ...base, cnpj, municipality: found, status: "localizado", reason: "" };
}

// ---------- Geografia ----------
const RAD = Math.PI / 180;
/** Distância geodésica (círculo máximo) em km entre duas coordenadas. */
export function geodesicKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Projeção de Mercator em graus: x = longitude, y cresce para o sul. */
export function project(lon: number, lat: number): [number, number] {
  return [lon, (-Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) * 180) / Math.PI];
}
/** Raio com área proporcional à quantidade, com mínimo visível. */
export function markerRadius(count: number) {
  return Math.max(5, Math.min(26, 3.6 * Math.sqrt(Math.max(count, 0))));
}

export type ScreenPoint = { id: string; x: number; y: number; weight: number };
export type Cluster = { anchor: string; members: string[]; x: number; y: number };
/**
 * Agrupa marcadores que colidem na tela. O grupo fica na posição real do maior
 * município (nenhum ponto é deslocado) e guarda os demais para expandir.
 */
export function clusterPoints(points: ScreenPoint[], minDistance: number): Cluster[] {
  const clusters: Cluster[] = [];
  for (const point of [...points].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))) {
    const host = clusters.find(
      (cluster) => Math.hypot(cluster.x - point.x, cluster.y - point.y) < minDistance,
    );
    if (host) host.members.push(point.id);
    else clusters.push({ anchor: point.id, members: [point.id], x: point.x, y: point.y });
  }
  return clusters;
}

// ---------- Visão compacta ----------
export type OriginPoint = {
  ibge: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  sales: number;
  cnpjs: number;
  signed: number;
  isHost: boolean;
  /** Linha reta até a sede de Santa Rosa; nunca é distância de estrada. */
  geodesicKm: number | null;
};
export type OriginOverview = {
  edition: OriginPayload["edition"];
  signedOnly: boolean;
  /** `none`: edição sem vendas comparáveis; `unsigned`: filtro de assinadas sem nenhuma assinatura. */
  evidence: "ok" | "none" | "unsigned";
  registered: number;
  signed: number;
  draft: number;
  eligible: number;
  resolved: number;
  uniqueCnpjs: number;
  hostSales: number;
  outsideSales: number;
  states: string[];
  points: OriginPoint[];
  host: { lat: number; lon: number } | null;
  queue: { status: OriginStatus; count: number }[];
  restricted: number;
  canSeeCandidates: boolean;
  municipalSource: string | null;
};

export function buildOverview(payload: OriginPayload, signedOnly: boolean): OriginOverview {
  const all = registeredSales(payload.sales);
  const sales = signedOnly ? all.filter((sale) => sale.signed) : all;
  const byCity = new Map<
    string,
    { place: Municipality; sales: number; signed: number; cnpjs: Set<string> }
  >();
  const queue = new Map<OriginStatus, number>();
  const unique = new Set<string>();
  let resolved = 0;
  for (const sale of sales) {
    const result = classifySale(sale);
    if (result.status !== "localizado" || !result.municipality || !result.cnpj) {
      queue.set(result.status, (queue.get(result.status) ?? 0) + 1);
      continue;
    }
    resolved += 1;
    unique.add(result.cnpj);
    const entry = byCity.get(result.municipality.ibge) ?? {
      place: result.municipality,
      sales: 0,
      signed: 0,
      cnpjs: new Set<string>(),
    };
    entry.sales += 1;
    entry.signed += sale.signed ? 1 : 0;
    entry.cnpjs.add(result.cnpj);
    byCity.set(result.municipality.ibge, entry);
  }
  const hostPlace = byCity.get(HOST_IBGE)?.place ?? null;
  const points = [...byCity.values()]
    .map(({ place: city, sales: count, signed, cnpjs }): OriginPoint => ({
      ibge: city.ibge,
      name: city.name,
      state: city.state,
      lat: city.lat,
      lon: city.lon,
      sales: count,
      cnpjs: cnpjs.size,
      signed,
      isHost: city.ibge === HOST_IBGE,
      geodesicKm:
        city.ibge === HOST_IBGE || !hostPlace ? null : Math.round(geodesicKm(city, hostPlace)),
    }))
    .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name, "pt-BR"));
  const hostSales = byCity.get(HOST_IBGE)?.sales ?? 0;
  return {
    edition: payload.edition,
    signedOnly,
    evidence: !all.length ? "none" : !sales.length ? "unsigned" : "ok",
    registered: all.length,
    signed: all.filter((sale) => sale.signed).length,
    draft: all.filter((sale) => !sale.signed).length,
    eligible: sales.length,
    resolved,
    uniqueCnpjs: unique.size,
    hostSales,
    outsideSales: resolved - hostSales,
    states: [...new Set(points.map((point) => point.state))].sort(),
    points,
    host: hostPlace ? { lat: hostPlace.lat, lon: hostPlace.lon } : null,
    queue: QUEUE_ORDER.filter((status) => queue.has(status)).map((status) => ({
      status,
      count: queue.get(status) ?? 0,
    })),
    restricted: payload.restricted,
    canSeeCandidates: payload.canSeeCandidates,
    municipalSource: points.length
      ? (byCity.values().next().value?.place.sourceVersion ?? null)
      : null,
  };
}

export type OriginCompany = {
  dealId: string;
  companyId: string;
  /** Dado principal da interface. */
  tradeName: string;
  cnpj: string | null;
  legalName: string | null;
  contractNumbers: string[];
  saleState: "assinada" | "em_elaboracao";
  unitCount: number;
  status: OriginStatus;
  reason: string;
  registryCity: string | null;
  rfbCity: string | null;
  rfbLegalName: string | null;
  sourceVersion: string | null;
  candidate: {
    cnpj: string | null;
    city: string;
    conflict: boolean;
    note: string | null;
  } | null;
  collective: boolean;
  /** Ocupantes de venda coletiva: nunca titulares e nunca contados nos indicadores. */
  occupants: string[];
};

/** Lista sob demanda: empresas de um município (`ibge`) ou a fila sem origem confirmada. */
export function listCompanies(
  payload: OriginPayload,
  options: { signedOnly: boolean; ibge?: string | undefined },
): OriginCompany[] {
  const rows: OriginCompany[] = [];
  for (const sale of registeredSales(payload.sales, options.signedOnly)) {
    const result = classifySale(sale);
    const located = result.status === "localizado";
    if (options.ibge ? !located || result.municipality?.ibge !== options.ibge : located) continue;
    const candidate = sale.link?.status === "candidato" ? sale.link : null;
    const confirmed = sale.link?.status === "confirmado" ? sale.link : null;
    rows.push({
      dealId: sale.dealId,
      companyId: sale.companyId,
      tradeName: sale.tradeName || sale.legalName || "Empresa sem nome",
      cnpj: result.cnpj,
      legalName: sale.legalName && sale.legalName !== sale.tradeName ? sale.legalName : null,
      contractNumbers: sale.contractNumbers,
      saleState: sale.signed ? "assinada" : "em_elaboracao",
      unitCount: sale.unitCount,
      status: result.status,
      reason: result.reason,
      registryCity: result.registryCity,
      rfbCity: result.rfbCity,
      rfbLegalName: confirmed?.legalName ?? null,
      sourceVersion: confirmed?.sourceVersion ?? null,
      candidate:
        candidate && result.status === "candidato"
          ? {
              cnpj: payload.canSeeCandidates ? candidate.cnpj : null,
              city: `${candidate.municipality?.name ?? candidate.city}/${candidate.state}`,
              conflict: candidate.conflict,
              note: candidate.note,
            }
          : null,
      collective: sale.collective,
      occupants: sale.collective ? (sale.occupants ?? []) : [],
    });
  }
  const rank = (status: OriginStatus) => QUEUE_ORDER.indexOf(status);
  return rows.sort(
    (a, b) => rank(a.status) - rank(b.status) || a.tradeName.localeCompare(b.tradeName, "pt-BR"),
  );
}

// ---------- Navegação ----------
export type OriginSearch = {
  edition?: string;
  q?: string;
  expanded?: string;
  area?: string;
  unit?: "modulo" | "lote";
  contract?: string;
  /** Município selecionado (código IBGE). CNPJ nunca entra na URL. */
  m?: string;
  fila?: boolean;
  assinadas?: boolean;
};
/** Filtros da lista de Empresas que voltam intactos ao sair do mapa. */
export function companiesReturnSearch(search: OriginSearch) {
  const { edition, q, area, unit, contract, expanded } = search;
  return Object.fromEntries(
    Object.entries({ edition, q, area, unit, contract, expanded }).filter(([, value]) => value),
  ) as Pick<OriginSearch, "edition" | "q" | "area" | "unit" | "contract" | "expanded">;
}
const SCROLL_KEY = "empresas:rolagem";
const ARMED_KEY = "empresas:rolagem:voltar";
/** Guarda a posição da lista ao abrir o mapa. */
export function rememberCompaniesScroll(y: number) {
  try {
    sessionStorage.removeItem(ARMED_KEY);
    sessionStorage.setItem(SCROLL_KEY, String(Math.max(0, Math.round(y))));
  } catch {
    /* armazenamento indisponível: volta ao topo */
  }
}
/** Só o botão de voltar do mapa libera a restauração; outros caminhos abrem a lista no topo. */
export function armCompaniesScroll() {
  try {
    sessionStorage.setItem(ARMED_KEY, "1");
  } catch {
    /* sem armazenamento */
  }
}
/** Lê sem apagar: o efeito pode rodar duas vezes antes de aplicar a rolagem. */
export function peekCompaniesScroll(): number | null {
  try {
    const value = sessionStorage.getItem(SCROLL_KEY);
    return sessionStorage.getItem(ARMED_KEY) && value && Number(value) > 0 ? Number(value) : null;
  } catch {
    return null;
  }
}
export function takeCompaniesScroll(): number | null {
  const value = peekCompaniesScroll();
  try {
    sessionStorage.removeItem(SCROLL_KEY);
    sessionStorage.removeItem(ARMED_KEY);
  } catch {
    /* sem armazenamento */
  }
  return value;
}
