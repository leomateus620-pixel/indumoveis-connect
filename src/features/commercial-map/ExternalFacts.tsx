import type { CommercialLot } from "@/lib/commercial";
import { brl } from "@/lib/format";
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
  const disputed = lot.cornerState === "corner" && !lot.cornerReviewed;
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
      {d.disputed && d.area === "A confirmar" && (
        <p className="im-measure-note">
          Área individual em validação.
          {quote &&
            quote.codes.length === 2 &&
            quote.codes.includes(41) &&
            quote.codes.includes(42) && (
              <>
                {" "}
                O conjunto registra {number.format(quote.area)} m² no controle. Referência do bloco
                · 454 m².
                {quote.area !== 454 && (
                  <>
                    {" "}
                    Diferença de {number.format(Math.abs(quote.area - 454))} m²{" "}
                    {quote.area > 454 ? "a mais" : "a menos"}.
                  </>
                )}
              </>
            )}
        </p>
      )}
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
      {financial && (
        <div className="im-unit-pricing">
          {quote && (
            <>
              <div className="im-quoted">
                <span>
                  {quote.codes.length > 1
                    ? "Orçamento do conjunto " +
                      quote.codes.map((n) => String(n).padStart(2, "0")).join(" e ")
                    : "Valor orçado no controle"}
                </span>
                <b>{brl(quote.quotedCents)}</b>
              </div>
              <p>
                {quote.rateCents != null && brl(quote.rateCents) + "/m² no controle · "}
                {number.format(quote.area)} m²
              </p>
            </>
          )}
          {control?.conflict && <p>Há mais de um orçamento. Origem em revisão.</p>}
          <div className="im-quoted">
            <span>{disputed ? "Referência de esquina em revisão" : "Tarifa da política"}</span>
            <strong>
              {lot.tariffCents == null ? "A confirmar" : brl(lot.tariffCents) + "/m²"}
            </strong>
          </div>
          {lot.grossCents != null && <p>Referência do cadastro · {brl(lot.grossCents)}</p>}
          {lot.cornerState !== "regular" && lot.regularCents != null && (
            <p>
              Faixa geral · {brl(lot.regularCents)}/m²
              {lot.cornerCents != null && " · Esquina " + brl(lot.cornerCents) + "/m²"}
              {(disputed || lot.cornerState === "pending") && ". Precedência em validação."}
            </p>
          )}
          {lot.policySource && (
            <p>
              {lot.policySource}
              {lot.priceSource?.page != null && " · p. " + lot.priceSource.page}
            </p>
          )}
          {lot.priceOptions?.map((o) => (
            <p key={o.id}>
              {o.label} · {brl(o.amountCents)} · {o.source}
              {o.validFrom && (
                <>
                  {" "}
                  · {o.validFrom} a {o.validUntil ?? "prazo aberto"}
                </>
              )}
            </p>
          ))}
          {quote && (
            <details>
              <summary>Fonte do orçamento · I{quote.row}</summary>
              <p>
                {quote.source} · {quote.sheet} · F{quote.row}, H{quote.row}, I{quote.row}{" "}
                {quote.formula}
              </p>
              <small className="block break-all">SHA-256 · {quote.sha256}</small>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
