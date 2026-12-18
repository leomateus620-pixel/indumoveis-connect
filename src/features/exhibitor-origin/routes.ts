// Rotas rodoviárias estimadas: regras puras de cache, leitura do provedor e
// simplificação. Só coordenadas públicas (sede municipal → acesso do parque).
import { PARK_ACCESS } from "./model";

export const ROUTE_PROVIDER = "osrm";
export const ROUTE_PROVIDER_VERSION = "OSRM route/v1 · perfil driving · router.project-osrm.org";
export const ROUTE_ATTRIBUTION = "Rotas: OSRM · dados © OpenStreetMap contributors";
export const ROUTE_DESTINATION = `osm-node-${PARK_ACCESS.osmNode}`;
export const ROUTE_TTL_DAYS = 90;
const NO_ROUTE_TTL_DAYS = 30;
export const MAX_ROUTE_FETCHES = 12;

export type RouteStatus = "ok" | "sem_rota" | "indisponivel";
export type OriginRoute = {
  ibge: string;
  status: RouteStatus;
  distanceKm: number | null;
  durationMin: number | null;
  /** Geometria simplificada [lon, lat]. */
  line: [number, number][];
  fetchedAt: string | null;
  expiresAt: string | null;
};
export type CachedRoute = {
  ibge_code: string;
  status: string;
  distance_m: number | null;
  duration_s: number | null;
  geometry: unknown;
  fetched_at: string;
  expires_at: string;
};
export type RouteTarget = { ibge: string; lat: number; lon: number };
export type FetchedRoute =
  | { status: "ok"; distanceM: number; durationS: number; line: [number, number][] }
  | { status: "sem_rota" };

export function routeUrl(target: RouteTarget) {
  const from = `${target.lon.toFixed(5)},${target.lat.toFixed(5)}`;
  const to = `${PARK_ACCESS.lon.toFixed(5)},${PARK_ACCESS.lat.toFixed(5)}`;
  return `https://router.project-osrm.org/route/v1/driving/${from};${to}?overview=simplified&geometries=geojson`;
}

function distanceToSegment(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length))
    : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Douglas–Peucker iterativo; mantém as pontas. */
export function simplifyLine(line: [number, number][], tolerance = 0.0015): [number, number][] {
  if (line.length < 3) return line;
  const keep = new Array<boolean>(line.length).fill(false);
  keep[0] = keep[line.length - 1] = true;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop() as [number, number];
    let worst = 0;
    let index = -1;
    for (let i = start + 1; i < end; i += 1) {
      const d = distanceToSegment(line[i]!, line[start]!, line[end]!);
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (index > 0 && worst > tolerance) {
      keep[index] = true;
      stack.push([start, index], [index, end]);
    }
  }
  return line.filter((_, i) => keep[i]).map(([lon, lat]) => [+lon.toFixed(5), +lat.toFixed(5)]);
}

/** Lê a resposta do OSRM. Lança em resposta inesperada: indisponibilidade não vira "sem rota". */
export function parseOsrm(body: unknown): FetchedRoute {
  const data = body as {
    code?: string;
    routes?: { distance?: number; duration?: number; geometry?: { coordinates?: unknown } }[];
  };
  if (data?.code === "NoRoute" || data?.code === "NoSegment") return { status: "sem_rota" };
  const route = data?.routes?.[0];
  const coordinates = route?.geometry?.coordinates;
  if (
    data?.code !== "Ok" ||
    typeof route?.distance !== "number" ||
    typeof route.duration !== "number" ||
    !Array.isArray(coordinates) ||
    coordinates.length < 2
  )
    throw new Error("Resposta inesperada do serviço de rotas.");
  const line = coordinates
    .filter(
      (item): item is [number, number] =>
        Array.isArray(item) && typeof item[0] === "number" && typeof item[1] === "number",
    )
    .map(([lon, lat]): [number, number] => [lon, lat]);
  return {
    status: "ok",
    distanceM: Math.round(route.distance),
    durationS: Math.round(route.duration),
    line: simplifyLine(line),
  };
}

const days = (n: number) => n * 86_400_000;
function fromCache(row: CachedRoute): OriginRoute {
  const ok = row.status === "ok" && row.distance_m != null;
  return {
    ibge: row.ibge_code,
    status: ok ? "ok" : "sem_rota",
    distanceKm: ok ? Math.round((row.distance_m as number) / 100) / 10 : null,
    durationMin: ok && row.duration_s != null ? Math.round(row.duration_s / 60) : null,
    line: ok && Array.isArray(row.geometry) ? (row.geometry as [number, number][]) : [],
    fetchedAt: row.fetched_at,
    expiresAt: row.expires_at,
  };
}

/**
 * Resolve as rotas: usa o cache válido, consulta o provedor para o que falta
 * (com teto por chamada) e marca como indisponível o que falhar. Uma falha nunca
 * é gravada nem substituída por linha reta.
 */
export async function resolveRoutes(input: {
  targets: RouteTarget[];
  cached: CachedRoute[];
  now: Date;
  fetchRoute: (target: RouteTarget) => Promise<FetchedRoute>;
}): Promise<{ routes: OriginRoute[]; store: CachedRoute[] }> {
  const valid = new Map(
    input.cached
      .filter((row) => new Date(row.expires_at).getTime() > input.now.getTime())
      .map((row) => [row.ibge_code, row]),
  );
  const routes: OriginRoute[] = [];
  const store: CachedRoute[] = [];
  let fetched = 0;
  for (const target of input.targets) {
    const hit = valid.get(target.ibge);
    if (hit) {
      routes.push(fromCache(hit));
      continue;
    }
    const unavailable: OriginRoute = {
      ibge: target.ibge,
      status: "indisponivel",
      distanceKm: null,
      durationMin: null,
      line: [],
      fetchedAt: null,
      expiresAt: null,
    };
    if (fetched >= MAX_ROUTE_FETCHES) {
      routes.push(unavailable);
      continue;
    }
    fetched += 1;
    try {
      const result = await input.fetchRoute(target);
      const ok = result.status === "ok";
      const row: CachedRoute = {
        ibge_code: target.ibge,
        status: result.status,
        distance_m: ok ? result.distanceM : null,
        duration_s: ok ? result.durationS : null,
        geometry: ok ? result.line : null,
        fetched_at: input.now.toISOString(),
        expires_at: new Date(
          input.now.getTime() + days(ok ? ROUTE_TTL_DAYS : NO_ROUTE_TTL_DAYS),
        ).toISOString(),
      };
      store.push(row);
      routes.push(fromCache(row));
    } catch {
      routes.push(unavailable);
    }
  }
  return { routes, store };
}
