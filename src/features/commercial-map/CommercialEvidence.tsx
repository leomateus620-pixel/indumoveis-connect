import { Fragment } from "react";
import { hasOfficialSpacePrice, type CommercialLot, type CommercialSale } from "@/lib/commercial";
import { groupLabel, priceReason, quoteFor, tableForLine } from "@/lib/commercial-reconciliation";
import { area, brl } from "@/lib/format";
import { isOutdoorSegment, segmentNames, termFor } from "@/lib/terminology";
import { useUnitTerms } from "@/lib/use-unit-terms";
import "./commercial-evidence.css";

/** `audit` é a conciliação completa das telas administrativas. `map` é a ficha
 * aberta no mapa e nas plantas: só valores, sem a origem documental. */
export function CommercialEvidence({
  lot: l,
  variant = "audit",
  sale,
}: {
  lot: CommercialLot;
  variant?: "audit" | "map";
  sale?: CommercialSale;
}) {
  const terms = useUnitTerms();
  if (l.grossCents === undefined) return null;
  const outdoor = isOutdoorSegment(l.segmentKey);
  if (!outdoor && !(l.areaPending && (l.segmentKey === "p8" || l.segmentKey === "p13")))
    return null;
  const q = quoteFor(l),
    pair = q && q.codes.length > 1;
  const term = termFor(terms.map, l.segmentKey);
  const table = q ? tableForLine(q) : null;
  const reason = priceReason(l);
  const official = hasOfficialSpacePrice(l) && !l.saleBlock;
  const ref = l.areaReference;
  if (variant === "map") {
    const hold = reason && <p className="unit-hold">{reason} · Nova venda bloqueada</p>;
    if (!outdoor) return hold || null;
    const individual = sale?.lots.length === 1 ? sale : undefined;
    const budget =
      q?.quotedCents ?? (!l.control ? (l.referenceCents ?? individual?.quotedCents) : null);
    const negotiated =
      l.status === "vendido"
        ? (l.deal?.spacePriceCents ?? individual?.spaceCents ?? (pair ? null : q?.spaceCents))
        : null;
    // Valores iguais têm uma leitura só quando pertencem à mesma unidade.
    // O orçamento coletivo não é um preço individual, mesmo se coincidir.
    const rows = new Map<number | null, string[]>([[l.grossCents, ["Valor oficial"]]]);
    if (!pair && budget != null) rows.set(budget, [...(rows.get(budget) ?? []), "Orçamento"]);
    if (negotiated != null)
      rows.set(negotiated, [...(rows.get(negotiated) ?? []), "Valor negociado"]);
    return (
      <section className="unit-proof" data-variant="map" aria-label="Valores">
        <dl>
          {Array.from(rows, ([value, labels]) => (
            <div key={value ?? "pending"}>
              <dt>
                {labels.map((label, index) => (
                  <Fragment key={label}>
                    {index > 0 && " · "}
                    <span>{label}</span>
                  </Fragment>
                ))}
              </dt>
              <dd>{value == null ? "A confirmar" : brl(value)}</dd>
            </div>
          ))}
          {pair && (
            <div>
              <dt>Orçamento do conjunto</dt>
              <dd>{brl(q.quotedCents)}</dd>
            </div>
          )}
        </dl>
        {negotiated === 0 && <p className="unit-hold">Zero registrado · natureza em revisão</p>}
        {hold}
      </section>
    );
  }
  return (
    <section className="unit-proof" aria-label="Conciliação comercial">
      <header>
        <strong>
          {segmentNames[l.segmentKey]} · {l.code}
        </strong>
        {outdoor && (
          <span>
            {l.cornerState === "corner"
              ? "Esquina"
              : l.cornerState === "regular"
                ? "Não esquina"
                : "Classe pendente"}
          </span>
        )}
      </header>
      <dl>
        <dt>
          Área d{term.article} {term.singular.toLowerCase()}
        </dt>
        <dd>{l.areaM2 == null ? "Pendente" : area(l.areaM2)}</dd>
        <dt>
          {official ? "Preço oficial do espaço" : "Tabela vigente"}{" "}
          {l.policyVersion != null && "· v" + l.policyVersion}
        </dt>
        <dd>{l.grossCents === null ? "Pendente" : brl(l.grossCents)}</dd>
        {l.tariffCents != null && (
          <>
            <dt>Tarifa aplicada</dt>
            <dd>{brl(l.tariffCents)}/m²</dd>
          </>
        )}
        {!outdoor && l.regularCents != null && (
          <>
            <dt>Política por m²</dt>
            <dd>{brl(l.regularCents)}</dd>
          </>
        )}
      </dl>
      {reason && <p className="unit-hold">{reason} · Nova venda bloqueada</p>}
      {l.scenarioCents != null && (
        <p>Simulação de esquina · {brl(l.scenarioCents)}. Sem autorização de cobrança.</p>
      )}
      {outdoor && !q && (
        <p>{l.control ? "Vínculo ou fórmula do controle em revisão" : "Sem orçamento vinculado"}</p>
      )}
      {q && (
        <>
          <div className="unit-budget">
            <span>
              {pair ? "Orçamento conjunto" : "Valor orçado no controle"} · {groupLabel(q)}
            </span>
            <strong>{brl(q.quotedCents)}</strong>
          </div>
          <dl>
            <dt>Área orçada · F{q.row}</dt>
            <dd>{area(q.area)}</dd>
            <dt>Área fechada · G{q.row}</dt>
            <dd>{q.closed == null ? "Em branco" : area(q.closed)}</dd>
            <dt>R$/m² do controle · H{q.row}</dt>
            <dd>{brl(q.rateCents)}</dd>
            <dt>Orçado · I{q.row}</dt>
            <dd>{brl(q.quotedCents)}</dd>
            {q.spaceCents != null && (
              <>
                <dt>Valor do espaço · J{q.row}</dt>
                <dd>
                  {brl(q.spaceCents)}
                  {q.spaceCents === 0 && " · Zero registrado"}
                </dd>
              </>
            )}
            {q.contractCents != null && (
              <>
                <dt>Total contratado · N{q.row}</dt>
                <dd>{brl(q.contractCents)}</dd>
              </>
            )}
          </dl>
          {pair && (
            <>
              <p>Área física do conjunto · {area(q.physicalArea)}</p>
              {l.unitBudgetCents != null && (
                <p>
                  Referência por unidade · {area(l.areaM2)} × {brl(q.rateCents)} ={" "}
                  {brl(l.unitBudgetCents)}. Cálculo físico, sem rateio de I.
                </p>
              )}
              {q.members?.map((m) => (
                <p key={m.id}>
                  <b>{m.code}</b> · {area(m.area)} ·{" "}
                  {m.grossCents == null ? "Tabela pendente" : brl(m.grossCents) + " de tabela"}
                </p>
              ))}
              {q.physicalArea != null && q.physicalArea !== q.area && (
                <p className="unit-hold">
                  Diferença de {area(Math.abs(q.area - q.physicalArea))} entre controle e cadastro.
                  Confirmar a discriminação das áreas e eventual complemento.
                  {q.physicalBudgetCents != null &&
                    " Diferença orçamentária de " +
                      brl(q.quotedCents - q.physicalBudgetCents) +
                      "."}
                </p>
              )}
            </>
          )}
          {table != null && table !== q.quotedCents && (
            <p>Tabela menos orçamento · {brl(table - q.quotedCents)}</p>
          )}
          <p>
            {q.sheet} · linha {q.row}
            {pair ? " · Valores da linha inteira" : ""}
          </p>
        </>
      )}
      {ref && (
        <p>
          {ref.sheet} · linha {ref.row} · {ref.literal} · {area(ref.area)} a {brl(ref.rateCents)}
          /m². Orçamento conjunto de {brl(ref.quotedCents)} com sobreposição na linha 14. Sem
          rateio.
        </p>
      )}
      {!outdoor && !ref && (
        <p>Sem orçamento individual comprovado. Conferir planta, ocupação e área.</p>
      )}
      <details>
        <summary>Fontes e revisões</summary>
        {(q || ref) && (
          <p>
            {(q ?? ref)?.source} · {(q ?? ref)?.sha256} {q?.formula}
          </p>
        )}
        <p>
          {official && l.priceSource
            ? "Preço por espaço · " +
              l.priceSource.name +
              (outdoor && l.priceSource.page != null
                ? " · Área Externa, linha " + l.priceSource.page
                : "")
            : l.policySource}{" "}
          {l.priceSource?.sha256}
        </p>
        {l.cornerRevision && (
          <p>
            Classe · revisão {l.cornerRevision} · {l.cornerEvidence}
          </p>
        )}
        {reason && l.holdEvidence && <p>{l.holdEvidence}</p>}
        {l.priceOptions?.map((o) => (
          <p key={o.id}>
            {o.label} · {brl(o.amountCents)} · {o.source} · {o.validFrom} a{" "}
            {o.validUntil ?? "prazo aberto"}
          </p>
        ))}
      </details>
    </section>
  );
}
