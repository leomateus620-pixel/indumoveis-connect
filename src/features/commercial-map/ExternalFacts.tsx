import type { CommercialLot } from "@/lib/commercial";
import { CommercialEvidence } from "@/features/commercial-map/CommercialEvidence";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { segmentNames, termFor } from "@/lib/terminology";

import { dimensions, states, number } from "./measurements";

export function ExternalFacts({ lot }: { lot: CommercialLot }) {
  const terms = useUnitTerms();
  const term = termFor(terms.map, lot.segmentKey);
  const d = dimensions(lot);
  const physical = lot.physical;
  const financial = lot.grossCents !== undefined;
  const control = financial ? lot.control : null;
  const quote = control && !control.conflict ? control : null;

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
          <dt>Frente</dt>
          <dd>{d.frontage}</dd>
        </div>
        <div>
          <dt>Lado</dt>
          <dd>{d.side}</dd>
        </div>
        <div>
          <dt>Área</dt>
          <dd>{d.area}</dd>
        </div>
      </dl>
      {d.block && (
        <p>
          Referência do bloco · <b>{d.block}</b>
        </p>
      )}
      <details>
        <summary>Origem das medidas</summary>
        <p>
          {physical?.plan ?? "Cadastro da unidade"}
          {physical?.page && " · p. " + physical.page}
          {physical?.street && " · " + physical.street}
        </p>
        <p>
          {d.oriented
            ? "Orientação documentada."
            : "Orientação em validação. A planta não atribui frente e lado individualmente."}
        </p>
        {d.product != null && (
          <p>
            Produto de conferência · {number.format(d.product)} m². A área comercial segue a
            documentação.
          </p>
        )}
        {quote &&
          quote.codes.length === 1 &&
          quote.codes[0] === physical?.number &&
          quote.area === lot.areaM2 && (
            <p>
              Área registrada no controle · {quote.sheet}, F{quote.row} ·{" "}
              {number.format(quote.area)} m²
            </p>
          )}
        {physical?.areaEvidence && !d.disputed && <p>{physical.areaEvidence}</p>}
        {d.measures.map((m) => (
          <p key={m.axis + m.part}>
            {{ frontage: "Frente", side: "Lado", area: "Área" }[m.axis]} {m.part} ·{" "}
            {states[m.status]} · {m.source} · {m.locator} · rev. {m.revision} · {m.evidence}
          </p>
        ))}
        {physical && <small className="block break-all">SHA-256 · {physical.sha256}</small>}
      </details>
      <CommercialEvidence lot={lot} />
    </div>
  );
}
