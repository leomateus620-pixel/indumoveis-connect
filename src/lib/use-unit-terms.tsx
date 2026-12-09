import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useEditionId, useUnitTerminology } from "./api";
import {
  describeUnits,
  toTerminologyMap,
  unitHeading,
  unitLabel,
  type SegmentKey,
  type TerminologyMap,
} from "./terminology";

function build(map: TerminologyMap) {
  return {
    map,
    unit: (key: SegmentKey | null | undefined, count?: number, lower = false) =>
      unitLabel(map, key, count, { lower }),
    heading: (keys: Iterable<SegmentKey | null | undefined>) => unitHeading(map, keys),
    describe: (counts: Parameters<typeof describeUnits>[1]) => describeUnits(map, counts),
  };
}
export type UnitTerms = ReturnType<typeof build>;
const DEFAULT_TERMS = build({});
const UnitTermsContext = createContext<UnitTerms>(DEFAULT_TERMS);

/** Nomenclatura de uma edição específica (para telas com seletor de edição). */
export function useEditionUnitTerms(editionId?: string) {
  const active = useEditionId();
  const query = useUnitTerminology(editionId ?? active);
  return useMemo(() => build(toTerminologyMap(query.data)), [query.data]);
}
export function UnitTermsScope({ value, children }: { value: UnitTerms; children: ReactNode }) {
  return <UnitTermsContext.Provider value={value}>{children}</UnitTermsContext.Provider>;
}

/** Carrega a nomenclatura da edição informada (ou da ativa) para os componentes abaixo. */
export function UnitTermsProvider({ editionId, children }: { editionId?: string; children: ReactNode }) {
  const value = useEditionUnitTerms(editionId);
  return <UnitTermsContext.Provider value={value}>{children}</UnitTermsContext.Provider>;
}

/** Rótulos de unidade do provedor mais próximo; padrões (Módulo/Lote) sem provedor. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function useUnitTerms(_editionId?: string) {
  return useContext(UnitTermsContext);
}
