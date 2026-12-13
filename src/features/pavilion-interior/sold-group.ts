import { useMemo } from "react";
import {
  lotPolygonBoundaries,
  salePerimeter,
} from "@/features/commercial-map/commercialPresentation";
import { soldGroupKey, type CommercialLot } from "@/lib/commercial";
import type { InteriorEnvironment } from "./data";

export function usePavilionSoldGroup(
  environments: readonly InteriorEnvironment[],
  selected: CommercialLot | undefined,
  inventory: ReadonlyMap<string, CommercialLot> | undefined,
) {
  const groupKey = soldGroupKey(selected);
  const dealId = selected?.deal?.id;
  const label = selected?.deal?.companyName;
  // O painel troca de unidade dentro da venda sem reconstruir o perímetro no canvas.
  return useMemo(() => {
    if (!groupKey || !inventory) return undefined;
    const members = environments.filter((environment) => {
      const lot = inventory.get(environment.id);
      return soldGroupKey(lot) === groupKey && (!dealId || !lot?.deal || lot.deal.id === dealId);
    });
    if (members.length < 2) return undefined;
    const parts = members.flatMap(({ parts }) => parts);
    const outline = salePerimeter(lotPolygonBoundaries(parts), new Set(parts.map(({ id }) => id)));
    return {
      members,
      codes: new Set(members.map(({ code }) => code)),
      outline,
      label,
    };
  }, [environments, inventory, groupKey, dealId, label]);
}

export type PavilionSoldGroup = NonNullable<ReturnType<typeof usePavilionSoldGroup>>;
