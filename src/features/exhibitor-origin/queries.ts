import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  getOriginCompanies,
  getOriginOverview,
  getOriginRoutes,
} from "@/lib/exhibitor-origin.functions";

const STALE = 60_000;

export function useOriginOverview(editionId: string | undefined, signedOnly: boolean) {
  const load = useServerFn(getOriginOverview);
  return useQuery({
    queryKey: ["origem-expositores", "visao", editionId, signedOnly],
    enabled: !!editionId,
    staleTime: STALE,
    queryFn: () => load({ data: { editionId: editionId as string, signedOnly } }),
  });
}

/** Só carrega depois de escolher um município ou abrir a fila. */
export function useOriginCompanies(
  editionId: string | undefined,
  signedOnly: boolean,
  target: { ibge: string } | { queue: true } | null,
) {
  const load = useServerFn(getOriginCompanies);
  const ibge = target && "ibge" in target ? target.ibge : undefined;
  return useQuery({
    queryKey: ["origem-expositores", "empresas", editionId, signedOnly, ibge ?? "fila"],
    enabled: !!editionId && !!target,
    staleTime: STALE,
    queryFn: () =>
      load({ data: { editionId: editionId as string, signedOnly, ...(ibge ? { ibge } : {}) } }),
  });
}

export function useOriginRoutes(
  editionId: string | undefined,
  signedOnly: boolean,
  enabled: boolean,
) {
  const load = useServerFn(getOriginRoutes);
  return useQuery({
    queryKey: ["origem-expositores", "rotas", editionId, signedOnly],
    enabled: !!editionId && enabled,
    staleTime: 10 * STALE,
    retry: false,
    queryFn: () => load({ data: { editionId: editionId as string, signedOnly } }),
  });
}
