// Origem dos expositores no servidor: lê os fatos autorizados pelo banco como o
// próprio usuário e devolve só agregados. CNPJ nunca entra em log ou URL.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  buildOverview,
  listCompanies,
  originPayloadSchema,
  type OriginPayload,
} from "@/features/exhibitor-origin/model";
import {
  parseOsrm,
  resolveRoutes,
  routeUrl,
  ROUTE_ATTRIBUTION,
  ROUTE_DESTINATION,
  ROUTE_PROVIDER,
  ROUTE_PROVIDER_VERSION,
  type CachedRoute,
  type OriginRoute,
} from "@/features/exhibitor-origin/routes";

type Client = SupabaseClient<Database>;
export const ORIGIN_DENIED = "Sem permissão para consultar a origem dos expositores.";

export async function loadOriginFacts(supabase: Client, editionId: string): Promise<OriginPayload> {
  const { data, error } = await supabase.rpc("get_exhibitor_origin_sales", {
    p_edition_id: editionId,
  });
  if (error) {
    if (error.code === "42501") throw new Error(ORIGIN_DENIED);
    console.error("Origem dos expositores: leitura falhou", error.code);
    throw new Error("Não foi possível carregar a origem dos expositores.");
  }
  return originPayloadSchema.parse(data);
}

export async function originOverview(supabase: Client, editionId: string, signedOnly: boolean) {
  return buildOverview(await loadOriginFacts(supabase, editionId), signedOnly);
}

export async function originCompanies(
  supabase: Client,
  input: { editionId: string; signedOnly: boolean; ibge?: string | undefined },
) {
  return listCompanies(await loadOriginFacts(supabase, input.editionId), input);
}

export type OriginRoutesResult = {
  provider: string;
  attribution: string;
  routes: OriginRoute[];
  /** Verdadeiro quando o provedor não respondeu para ao menos um município. */
  unavailable: boolean;
};

export async function originRoutes(
  supabase: Client,
  editionId: string,
  signedOnly: boolean,
): Promise<OriginRoutesResult> {
  // A leitura como usuário é a autorização: sem permissão, nada abaixo executa.
  const overview = await originOverview(supabase, editionId, signedOnly);
  const targets = overview.points
    .filter((point) => !point.isHost)
    .map(({ ibge, lat, lon }) => ({ ibge, lat, lon }));
  const result: OriginRoutesResult = {
    provider: ROUTE_PROVIDER_VERSION,
    attribution: ROUTE_ATTRIBUTION,
    routes: [],
    unavailable: false,
  };
  if (!targets.length) return result;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: cached, error } = await supabaseAdmin
    .from("origin_route_cache")
    .select("ibge_code,status,distance_m,duration_s,geometry,fetched_at,expires_at")
    .eq("destination", ROUTE_DESTINATION)
    .eq("provider", ROUTE_PROVIDER)
    .in(
      "ibge_code",
      targets.map((target) => target.ibge),
    );
  if (error) console.error("Origem dos expositores: cache de rotas indisponível", error.code);
  const { routes, store } = await resolveRoutes({
    targets,
    cached: (cached ?? []) as CachedRoute[],
    now: new Date(),
    fetchRoute: async (target) => {
      const response = await fetch(routeUrl(target), {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok && response.status !== 400)
        throw new Error(`Serviço de rotas respondeu ${response.status}`);
      return parseOsrm(await response.json());
    },
  });
  if (store.length) {
    const { error: saveError } = await supabaseAdmin.from("origin_route_cache").upsert(
      store.map((row) => ({
        ...row,
        geometry: row.geometry as never,
        destination: ROUTE_DESTINATION,
        provider: ROUTE_PROVIDER,
        provider_version: ROUTE_PROVIDER_VERSION,
      })),
    );
    if (saveError)
      console.error("Origem dos expositores: cache de rotas não gravado", saveError.code);
  }
  return {
    ...result,
    routes,
    unavailable: routes.some((route) => route.status === "indisponivel"),
  };
}
