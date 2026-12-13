import { useNavigate } from "@tanstack/react-router";
import { useMemo, useEffect, useRef } from "react";
import { ErrorBox, Restricted } from "@/components/app/ui";
import {
  useCan,
  useCommercialLots,
  useCommercialOverview,
  useEdition,
  useMapDealSpaces,
  useIsAdmin,
} from "@/lib/api";
import { CommercialMapWorkspace } from "@/features/commercial-map/CommercialMapWorkspace";
import { ENTITIES } from "@/features/commercial-map/data/territory";
import { resolvePersistedMapLots } from "@/features/commercial-map/commercial";
import { ExternalCornerReview } from "@/features/commercial-pricing/ExternalCornerReview";
import type { ParkSearch } from "./parkSession";
import { readParkReturn } from "@/features/pavilion-interior/parkReturn";
import { interiorPavilionNumber } from "@/features/pavilion-interior/presentation";
import {
  parkPavilionNumber,
  pavilionDestination,
  type ParkPavilionSearch,
} from "@/features/pavilion-interior/connections";

const lotGeometryIds = ENTITIES.filter((entity) => entity.kind === "lot").map(
  (entity) => entity.id,
);

export function ParkPage({
  search,
  active,
  userId,
}: {
  search: ParkSearch;
  active: boolean;
  userId: string;
}) {
  const can = useCan("mapa");
  const isAdmin = useIsAdmin();
  const canReadCommercial = can.read && isAdmin;

  const navigate = useNavigate({ from: "/mapa" });
  const editionQuery = useEdition();
  const edition = editionQuery.data;
  const editionId = edition?.id;
  const lots = useCommercialLots(undefined, can.read, true);
  const overview = useCommercialOverview(canReadCommercial);
  const deal = useMapDealSpaces(search.deal, canReadCommercial);
  const resolution = useMemo(
    () =>
      resolvePersistedMapLots(
        editionId,
        can.read && !lots.isError ? (lots.data ?? []) : [],
        lotGeometryIds,
        search,
        canReadCommercial && !deal.isError ? deal.data : null,
      ),
    [
      editionId,
      can.read,
      canReadCommercial,
      lots.data,
      lots.isError,
      deal.data,
      deal.isError,
      search,
    ],
  );
  const previouslyActive = useRef(active);
  const { refetch } = lots;
  const refreshOverview = overview.refetch;
  useEffect(() => {
    if (active && !previouslyActive.current && can.read && editionId) {
      void refetch();
      if (canReadCommercial) void refreshOverview();
    }
    previouslyActive.current = active;
  }, [active, can.read, canReadCommercial, editionId, refetch, refreshOverview]);
  if (!can.read) return <Restricted />;
  if (editionQuery.isLoading) return <p role="status">Carregando mapa…</p>;
  if (!editionId || editionQuery.isError)
    return (
      <ErrorBox
        error={editionQuery.error ?? "Nenhuma edição ativa"}
        onRetry={() => void editionQuery.refetch()}
      />
    );
  const pavilionNumber = parkPavilionNumber(search.pavilhao);
  const savedPavilion = interiorPavilionNumber(pavilionNumber);
  const saved =
    !pavilionNumber || savedPavilion ? readParkReturn(editionId, savedPavilion, userId) : null;
  const restorePark =
    !!savedPavilion ||
    (!!saved &&
      ["space", "status", "deal"].every(
        (key) =>
          saved.search?.[key as "space" | "status" | "deal"] ===
          search[key as "space" | "status" | "deal"],
      ));
  return (
    <CommercialMapWorkspace
      active={active}
      userId={userId}
      editionId={editionId}
      editionYear={edition?.is_active ? edition.year : undefined}
      restorePark={restorePark}
      initialPavilionNumber={pavilionNumber}
      parkSearch={search}
      onOpenInterior={async (pavilion) => {
        await navigate({
          to: ".",
          search: (current) => ({ ...current, pavilhao: String(pavilion) as ParkPavilionSearch }),
          replace: true,
        });
        await navigate({
          ...pavilionDestination(pavilion),
          state: {
            parkOrigin: {
              userId,
              editionId,
              search: { ...search, pavilhao: String(pavilion) as ParkPavilionSearch },
            },
          },
        });
      }}
      statuses={resolution.statuses}
      lotsByGeometry={resolution.lotsByGeometry}
      renderExternalReview={
        isAdmin
          ? (lot) => <ExternalCornerReview key={lot.id} editionId={editionId} spaceId={lot.id} />
          : undefined
      }
      pavilionProgress={canReadCommercial ? overview.data?.segments : undefined}
      onOpenCommercialDashboard={
        canReadCommercial
          ? (segmento) => {
              void navigate({ to: "/dashboard-comercial", search: { segmento } });
            }
          : undefined
      }
      highlightedIds={resolution.filteredGeometryIds ?? resolution.highlightedGeometryIds}
      externalSelection={resolution.selectedGeometryId}
      notice={resolution.warning}
      commercialState={
        !can.read || lots.isError
          ? "unavailable"
          : lots.isLoading
            ? "loading"
            : lots.data
              ? "confirmed"
              : "unavailable"
      }
      onChooseMember={(space) =>
        void navigate({
          to: ".",
          search: (p) => ({ ...p, space, pavilhao: undefined }),
          resetScroll: false,
        })
      }
      onCloseExternal={() => {
        if (search.space)
          void navigate({ to: ".", search: (p) => ({ ...p, space: undefined }), replace: true });
      }}
    />
  );
}
