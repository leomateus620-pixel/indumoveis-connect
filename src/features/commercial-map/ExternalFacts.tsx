import type { CommercialLot } from "@/lib/commercial";
import { CommercialEvidence } from "@/features/commercial-map/CommercialEvidence";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { segmentNames, termFor } from "@/lib/terminology";

import { dimensions } from "./measurements";

/** Ficha do mapa: só as medidas e os valores. A origem de cada medida fica no
 * registro e nas telas administrativas de conciliação. */
export function ExternalFacts({ lot }: { lot: CommercialLot }) {
  const terms = useUnitTerms();
  const term = termFor(terms.map, lot.segmentKey);
  const d = dimensions(lot);

  return (
    <div className="im-physical">
      <div className="im-physical-head">
        <h3>
          Medidas d{term.article} {term.singular.toLowerCase()}
        </h3>
        <small>{segmentNames[lot.segmentKey]}</small>
      </div>
      <dl className="im-dimensions">
        <div>
          <dt>Área</dt>
          <dd>{d.area}</dd>
        </div>
        <div>
          <dt>Frente</dt>
          <dd>{d.frontage}</dd>
        </div>
        <div>
          <dt>Lateral</dt>
          <dd>{d.side}</dd>
        </div>
      </dl>
      <CommercialEvidence lot={lot} variant="map" />
    </div>
  );
}
