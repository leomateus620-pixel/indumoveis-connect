import { ParkSessionContext } from "@/features/commercial-map/parkSession";
import { useContext, useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Restricted } from "@/components/app/ui";
import {
  useCan,
  useMe,
  useEdition,
  usePavilionInteriorPlan,
  usePavilionInteriorCommercial,
  useCommercialLots,
  useIsAdmin,
} from "@/lib/api";
import { PavilionInterior } from "./PavilionInterior";
import { Pavilion3Experience } from "./Pavilion3Experience";
import { pavilionDestination, type ParkPavilionSearch } from "./connections";
import { readParkReturn } from "./parkReturn";
import { PAVILION_PRESENTATIONS, type InteriorPavilionNumber } from "./presentation";

export function PavilionInteriorPage({
  pavilionNumber,
  selectedCode,
  onSelect,
}: {
  pavilionNumber: InteriorPavilionNumber;
  selectedCode?: string;
  onSelect: (code?: string) => void;
}) {
  const presentation = PAVILION_PRESENTATIONS[pavilionNumber];
  const navigate = useNavigate();
  const can = useCan("mapa");
  const isAdmin = useIsAdmin();
  const me = useMe(),
    edition = useEdition();
  const plan = usePavilionInteriorPlan(can.read, pavilionNumber);
  const inventory = useCommercialLots(`p${pavilionNumber}`, can.read, true);
  const lotsByEnvironment = useMemo(
    () =>
      new Map(
        (can.read && inventory.isSuccess ? (inventory.data ?? []) : []).flatMap((lot) =>
          lot.environmentId ? [[lot.environmentId, lot] as const] : [],
        ),
      ),
    [can.read, inventory.isSuccess, inventory.data],
  );
  // A planta e a ficha usam a mesma situação. Consultar a projeção da
  // revisão somente se faltar algum ambiente no inventário autorizado.
  const needsFallback = useMemo(
    () =>
      can.read &&
      isAdmin &&
      !inventory.isPending &&
      !!plan.data?.environments.some(
        (e) => e.kind === "commercial" && !lotsByEnvironment.has(e.id),
      ),
    [can.read, isAdmin, inventory.isPending, plan.data, lotsByEnvironment],
  );
  const commercial = usePavilionInteriorCommercial(
    plan.data?.databasePlanId,
    plan.data?.revision,
    needsFallback,
    pavilionNumber,
  );
  const session = useContext(ParkSessionContext);
  const back = () => {
    const saved = readParkReturn(edition.data?.id, pavilionNumber, session.userId);
    void navigate({
      to: "/mapa",
      search: session.returnSearch ?? {
        ...saved?.search,
        pavilhao: String(pavilionNumber) as ParkPavilionSearch,
      },
    });
  };
  const shell = `arq-interior is-pavilion-${pavilionNumber} arq-loading`;
  if (me.isError || edition.isError || (!edition.isPending && !edition.data))
    return (
      <main className={shell}>
        <p role="alert">
          {edition.isSuccess && !edition.data ? "Nenhuma edição ativa" : presentation.loadErrorText}
        </p>
        <button
          onClick={() => {
            void me.refetch();
            void edition.refetch();
          }}
        >
          Tentar novamente
        </button>
        <button onClick={back}>Voltar ao parque</button>
      </main>
    );
  if (!me.isPending && !can.read) return <Restricted />;
  if (me.isPending || plan.isPending || edition.isPending)
    return (
      <main className={shell} aria-busy="true">
        <p role="status">{presentation.loadingText}</p>
      </main>
    );
  if (plan.isError || !plan.data || plan.data.pavilionNumber !== pavilionNumber)
    return (
      <main className={shell}>
        <p role="alert">Não foi possível carregar a planta.</p>
        <button onClick={() => void plan.refetch()}>Tentar novamente</button>
        <button onClick={back}>Voltar ao parque</button>
      </main>
    );
  const selection = plan.data.environments.some(
    (e) => e.code === selectedCode && (presentation.mode !== "lots" || e.kind === "commercial"),
  )
    ? selectedCode
    : undefined;
  const Interior = pavilionNumber === 3 ? Pavilion3Experience : PavilionInterior;
  return (
    <>
      {inventory.isLoading && (
        <p className="arq-stock-loading" role="status">
          Consultando disponibilidade…
        </p>
      )}
      <Interior
        key={`${plan.data.editionId}:${pavilionNumber}:${plan.data.revision}`}
        plan={plan.data}
        presentation={presentation}
        selectedCode={selection}
        commercial={needsFallback && commercial.isSuccess ? commercial.data : undefined}
        lotsByEnvironment={lotsByEnvironment}
        commercialError={can.read && (inventory.isError || (needsFallback && commercial.isError))}
        onRetryCommercial={() => {
          if (needsFallback && commercial.isError) void commercial.refetch();
          if (inventory.isError) void inventory.refetch();
        }}
        onBack={back}
        onSelect={onSelect}
        onConnect={(pavilion) => void navigate({ ...pavilionDestination(pavilion), state: true })}
      />
    </>
  );
}
