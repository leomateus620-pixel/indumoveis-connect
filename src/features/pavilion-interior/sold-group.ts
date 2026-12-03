import {
  lotPolygonBoundaries,
  salePerimeter,
} from "@/features/commercial-map/commercialPresentation";
import type { CommercialLot } from "@/lib/commercial";
import type { InteriorEnvironment } from "./data";

export function pavilionSoldGroup(
  environments: readonly InteriorEnvironment[],
  selected: CommercialLot | undefined,
  inventory: ReadonlyMap<string, CommercialLot> | undefined,
) {
  if (selected?.status !== "vendido" || !selected.deal || !inventory) return undefined;
  const deal = selected.deal;
  const members = environments.filter((environment) => {
    const lot = inventory.get(environment.id);
    return lot?.status === "vendido" && lot.deal?.id === deal.id;
  });
  if (members.length < 2) return undefined;
  const parts = members.flatMap(({ parts }) => parts);
  const outline = salePerimeter(lotPolygonBoundaries(parts), new Set(parts.map(({ id }) => id)));
  return {
    members,
    codes: new Set(members.map(({ code }) => code)),
    outline,
    label: deal.companyName,
  };
}

export type PavilionSoldGroup = NonNullable<ReturnType<typeof pavilionSoldGroup>>;
