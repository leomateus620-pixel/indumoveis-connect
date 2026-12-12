import { createFileRoute, Outlet, useMatches, useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { useEdition } from "@/lib/api";
import {
  parkPavilionNumber,
  type ParkPavilionSearch,
} from "@/features/pavilion-interior/connections";
import { ParkSessionContext, type ParkSearch } from "@/features/commercial-map/parkSession";

type Page = typeof import("@/features/commercial-map/ParkPage").ParkPage;

// Loading this chunk via a nested Suspense boundary after the auth fallback
// holds back the SVG for another reveal interval on cold direct navigation.
// Keep lazy loading (including direct interior entry) and route error handling.
function ParkEntry(props: Parameters<Page>[0]) {
  const [Page, setPage] = useState<Page>();
  const [failure, setFailure] = useState<Error>();
  useEffect(() => {
    let active = true;
    import("@/features/commercial-map/ParkPage").then(
      (module) => {
        if (active) setPage(() => module.ParkPage);
      },
      (error) => {
        if (active) setFailure(error instanceof Error ? error : new Error(String(error)));
      },
    );
    return () => {
      active = false;
    };
  }, []);
  if (failure) throw failure;
  return Page ? <Page {...props} /> : <p role="status">Carregando mapa…</p>;
}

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
            <ParkEntry userId={userId} active={active} search={active ? search : lastPark!} />
          </AppShell>
        </div>
      )}
      {!active && <Outlet />}
    </ParkSessionContext.Provider>
  );
}
