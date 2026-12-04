import { createFileRoute, Outlet, useMatches, useRouterState } from "@tanstack/react-router";
import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { useEdition } from "@/lib/api";
import {
  parkPavilionNumber,
  type ParkPavilionSearch,
} from "@/features/pavilion-interior/connections";
import { ParkSessionContext, type ParkSearch } from "@/features/commercial-map/parkSession";

const ParkPage = lazy(() =>
  import("@/features/commercial-map/ParkPage").then((m) => ({ default: m.ParkPage })),
);

export const Route = createFileRoute("/_authenticated/mapa")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { status?: string; space?: string; deal?: string; pavilhao?: ParkPavilionSearch } => {
    const pavilion = parkPavilionNumber(s.pavilhao);
    return {
      status: typeof s.status === "string" ? s.status : undefined,
      space: typeof s.space === "string" ? s.space : undefined,
      deal: typeof s.deal === "string" ? s.deal : undefined,
      pavilhao: pavilion ? (String(pavilion) as ParkPavilionSearch) : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Mapa Comercial — Sistema Indumóveis" },
      { name: "description", content: "Explore os lotes externos e pavilhões da Indumóveis." },
    ],
  }),
  component: MapLayout,
});

function MapLayout() {
  const { user } = Route.useRouteContext();
  const { data: edition } = useEdition();
  return (
    <MapSession
      key={user.id + ":" + (edition?.id ?? "")}
      userId={user.id}
      editionId={edition?.id}
    />
  );
}

function MapSession({ userId, editionId }: { userId: string; editionId?: string }) {
  const active = useMatches({ select: (matches) => matches.at(-1)?.routeId === Route.id });
  const search = Route.useSearch();
  const [lastPark, setLastPark] = useState<ParkSearch>();
  useLayoutEffect(() => {
    if (active) setLastPark(search);
  }, [active, search]);
  // Carry the origin across reloads of an interior history entry without mounting the park.
  const [originOnReload] = useState(() =>
    typeof window !== "undefined" ? window.history.state?.parkOrigin : undefined,
  );
  const returnSearch =
    lastPark ??
    (originOnReload?.editionId === editionId && originOnReload?.userId === userId
      ? originOnReload.search
      : undefined);
  const locationKey = useRouterState({ select: (state) => state.location.href });
  useLayoutEffect(() => {
    if (!active && returnSearch && editionId) {
      window.history.replaceState(
        { ...window.history.state, parkOrigin: { userId, editionId, search: returnSearch } },
        "",
      );
    }
  }, [active, returnSearch, userId, editionId, locationKey]);
  return (
    <ParkSessionContext.Provider value={{ userId, returnSearch }}>
      {(active || lastPark) && (
        <div hidden={!active} inert={!active} aria-hidden={!active || undefined}>
          <AppShell userId={userId}>
            <Suspense fallback={<p role="status">Carregando mapa…</p>}>
              <ParkPage userId={userId} active={active} search={active ? search : lastPark!} />
            </Suspense>
          </AppShell>
        </div>
      )}
      {!active && <Outlet />}
    </ParkSessionContext.Provider>
  );
}
