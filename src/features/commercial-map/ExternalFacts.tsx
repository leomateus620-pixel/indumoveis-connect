import { MoveHorizontal, MoveVertical, Scan } from "lucide-react";
import type { CommercialLot, CommercialSale } from "@/lib/commercial";
import { quoteFor } from "@/lib/commercial-reconciliation";
import { brl } from "@/lib/format";
import { CommercialEvidence } from "./CommercialEvidence";
import { dimensions, states } from "./measurements";

export function ExternalFacts({ lot, sale }: { lot: CommercialLot; sale?: CommercialSale }) {
  const d = dimensions(lot);
  const metrics = [
    { label: "Área", Icon: Scan, value: d.area },
    { label: "Frente", Icon: MoveHorizontal, value: d.frontage },
    { label: "Lateral", Icon: MoveVertical, value: d.side },
  ];
  return (
    <div className="im-physical">
      <dl className="im-dimensions" aria-label="Medidas">
        {metrics.map(({ label, Icon, value }) => (
          <div key={label} data-pending={!value.endsWith(" m") && !value.endsWith(" m²")}>
            <dt>
              <Icon aria-hidden="true" size={16} />
              {label}
            </dt>
            <dd>{value.replaceAll(states.block_reference, "A confirmar")}</dd>
          </div>
        ))}
      </dl>
      <CommercialEvidence lot={lot} variant="map" sale={sale} />
    </div>
  );
}

// No mapa, só campos comerciais estruturados. Fontes e justificativas livres
// da negociação continuam na conciliação, acessível pelo link da venda.
export function ExternalSaleDetails({ lot, sale }: { lot: CommercialLot; sale: CommercialSale }) {
  const q = quoteFor(lot);
  const grouped = sale.lots.length > 1;
  const sameGroup =
    grouped &&
    q?.members?.length === sale.lots.length &&
    sale.lots.every((member) => q.members?.some((m) => m.id === member.id));
  const discount = sale.discount;
  const application = discount?.application;
  const applied = application?.state === "applied" && application.proof;
  const { spaceCents, quotedCents, feesCents } = sale;
  const comparison = spaceCents != null && quotedCents != null ? spaceCents - quotedCents : null;
  const recordedFees =
    sale.origin !== "historical" || Object.values(sale.fees ?? {}).some((value) => value != null);
  // O orçamento contratado pode divergir do orçamento atual da unidade.
  const sameBudget = grouped
    ? sameGroup && quotedCents === q.quotedCents
    : q
      ? q.codes.length === 1 && quotedCents === q.quotedCents
      : !lot.control && (lot.referenceCents == null || quotedCents === lot.referenceCents);
  return (
    <dl className="im-unit-technical">
      {quotedCents != null && !sameBudget && (
        <>
          <dt>Orçamento da venda</dt>
          <dd>{brl(quotedCents)}</dd>
        </>
      )}
      {grouped && spaceCents != null && (
        <>
          <dt>Valor negociado no conjunto</dt>
          <dd>
            {brl(spaceCents)}
            {spaceCents === 0 && (
              <span className="commercial-sale-lots">Zero registrado · natureza em revisão</span>
            )}
          </dd>
        </>
      )}
      {comparison != null && (
        <>
          <dt>Espaço menos orçamento</dt>
          <dd>
            {comparison > 0 ? "+" : ""}
            {brl(comparison)}
          </dd>
        </>
      )}
      {recordedFees && feesCents != null && (
        <>
          <dt>Taxas e despesas</dt>
          <dd>{brl(feesCents)}</dd>
        </>
      )}
      {discount?.evidence && (
        <>
          <dt>
            {applied
              ? "Desconto aplicado"
              : discount.modality === "installments_on_time"
                ? "Condição de pontualidade pendente"
                : "Condição pactuada"}
          </dt>
          <dd>
            {(discount.basisPoints / 100).toLocaleString("pt-BR")}%
            {applied && application.amountCents != null && " · " + brl(application.amountCents)}
          </dd>
        </>
      )}
    </dl>
  );
}
