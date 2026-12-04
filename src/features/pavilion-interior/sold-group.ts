import {
  lotPolygonBoundaries,
  salePerimeter,
} from "@/features/commercial-map/commercialPresentation";
import { soldGroupKey, type CommercialLot } from "@/lib/commercial";
import type { InteriorEnvironment } from "./data";

export function pavilionSoldGroup(
  environments: readonly InteriorEnvironment[],
  selected: CommercialLot | undefined,
  inventory: ReadonlyMap<string, CommercialLot> | undefined,
) {
  const groupKey = soldGroupKey(selected);
  if (!groupKey || !inventory) return undefined;
  const members = environments.filter((environment) => {
    const lot = inventory.get(environment.id);
    return soldGroupKey(lot) === groupKey;
  });
  if (members.length < 2) return undefined;
  const parts = members.flatMap(({ parts }) => parts);
  const outline = salePerimeter(lotPolygonBoundaries(parts), new Set(parts.map(({ id }) => id)));
  return {
    members,
    codes: new Set(members.map(({ code }) => code)),
    outline,
    label: selected?.deal?.companyName,
  };
}

export type PavilionSoldGroup = NonNullable<ReturnType<typeof pavilionSoldGroup>>;
