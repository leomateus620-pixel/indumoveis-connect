import { CommercialEvidence } from "@/features/commercial-map/CommercialEvidence";
import { useState, type ReactNode, type Ref } from "react";
import { Check, ChevronDown, FileClock, MapPin, ShoppingCart, TriangleAlert } from "lucide-react";
import type { CommercialLot } from "@/lib/commercial";
import { commercialDocumentStates } from "@/lib/commercial";
import { priceReason } from "@/lib/commercial-reconciliation";
import { area, brl, SPACE_STATUS } from "@/lib/format";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { ExternalFacts, ExternalSaleDetails } from "./ExternalFacts";
import { isOutdoorSegment, termFor } from "@/lib/terminology";
import { useCommercialSaleMode } from "@/features/guided-sales/sale-mode-context";
import { saleLotProblem } from "@/features/guided-sales/selection";
import {
  CommercialSaleFacts,
  CommercialSaleFields,
  CommercialSaleLinks,
} from "@/features/guided-sales/CommercialSaleFacts";
import { SoldGroupMembers } from "./SoldGroupMembers";
import { presentUnit, unitArea, type UnitView, type SoldView } from "./unit-summary";
import "./unit-summary.css";

type Props = {
  lot: CommercialLot;
  inventory?: ReadonlyMap<string, CommercialLot>;
  location?: string | null;
  headingRef?: Ref<HTMLHeadingElement>;
  onSelect: (lot: CommercialLot) => void;
  onStart?: () => void;
  variant?: "compact" | "complete";
  children?: ReactNode;
};

function Individual({ lot }: { lot: CommercialLot }) {
  const visible = lot.grossCents !== undefined;
  return (
    <dl className="im-unit-values">
      <div>
        <dt>Área individual</dt>
        <dd>{lot.areaM2 == null ? "—" : unitArea(lot.areaM2)}</dd>
      </div>
      {visible && (
        <div>
          <dt>{lot.pricingBasis === "fixed" ? "Preço por espaço" : "Preço de tabela"}</dt>
          <dd>{lot.grossCents == null ? "A confirmar" : brl(lot.grossCents)}</dd>
        </div>
      )}
    </dl>
  );
}

function SelectedFacts({ lot }: { lot: CommercialLot }) {
  const outside = isOutdoorSegment(lot.segmentKey);
  return (
    <dl className="im-unit-technical">
      {!outside && lot.status === "vendido" && lot.deal?.spacePriceCents != null && (
        <>
          <dt>Valor registrado da unidade</dt>
          <dd>{brl(lot.deal.spacePriceCents)}</dd>
        </>
      )}
      {lot.pricingBasis === "fixed" ? (
        <>
          <dt>Base de cálculo</dt>
          <dd>Preço fixo</dd>
        </>
      ) : (
        !outside &&
        lot.tariffCents != null && (
          <>
            <dt>Tarifa por m²</dt>
            <dd>{brl(lot.tariffCents)}/m²</dd>
          </>
        )
      )}
      {!outside && !lot.control && lot.referenceCents != null && (
        <>
          <dt>Orçamento</dt>
          <dd>{brl(lot.referenceCents)}</dd>
        </>
      )}
      {lot.cornerState && (
        <>
          <dt>Classificação no cadastro</dt>
          <dd>
            {lot.cornerState === "corner"
              ? "Esquina"
              : lot.cornerState === "regular"
                ? "Regular"
                : "Em validação"}
          </dd>
        </>
      )}
      {!outside && lot.policyVersion != null && (
        <>
          <dt>Política do cadastro</dt>
          <dd>{lot.policyVersion}</dd>
        </>
      )}
    </dl>
  );
}

function Buyer({ name }: { name: string }) {
  const [expanded, setExpanded] = useState(false);
  return name.length > 38 ? (
    <button
      className="im-unit-buyer"
      type="button"
      aria-expanded={expanded}
      onClick={() => setExpanded((v) => !v)}
    >
      <span>{name}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
  ) : (
    <strong className="im-unit-buyer">{name}</strong>
  );
}

function SoldSummary({
  view,
  onSelect,
  feedback,
}: {
  view: SoldView;
  onSelect: Props["onSelect"];
  feedback?: ReactNode;
}) {
  const terms = useUnitTerms();
  const { sale, members, company, contractCents, groupArea } = view;
  const singleOutdoor = isOutdoorSegment(view.lot.segmentKey) && members.length === 1;
  const groups = new Map<CommercialLot["segmentKey"] | null, number>();
  for (const m of members) groups.set(m.segmentKey, (groups.get(m.segmentKey) ?? 0) + 1);
  return (
    <>
      {company && <Buyer name={company} />}
      {singleOutdoor && sale?.areaM2 != null && sale.areaM2 !== view.lot.areaM2 && (
        <p className="im-unit-volume">
          Área da venda <span>{area(sale.areaM2)}</span>
        </p>
      )}
      {!singleOutdoor && (
        <p className="im-unit-volume">
          {view.mixed && "Na venda · "}
          {terms.describe(groups)}
          {groupArea != null ? (
            <span>
              {area(groupArea)} {members.length === 1 ? "" : "no conjunto"}
            </span>
          ) : (
            <span>Área a confirmar</span>
          )}
        </p>
      )}
      {members.length > 1 && <SoldGroupMembers view={view} onSelect={onSelect} />}
      {feedback}
      {sale && (
        <>
          {(contractCents != null || sale.contractNumber) && (
            <div className="im-unit-total">
              <div>
                {contractCents != null && <span>Total do contrato</span>}
                {sale.contractNumber && (
                  <b>
                    {contractCents == null ? "Contrato " : ""}
                    {sale.contractNumber}
                  </b>
                )}
              </div>
              {contractCents != null && <strong>{brl(contractCents)}</strong>}
            </div>
          )}
          {!sale.contractNumber && (
            <p>{sale.occupants?.length ? "Venda coletiva" : "Referência contratual pendente"}</p>
          )}
          <p className="im-unit-document" data-pending={sale.documentState === "pending_document"}>
            {sale.documentState === "pending_document" ||
            sale.documentState === "document_review" ? (
              <FileClock size={16} aria-hidden="true" />
            ) : (
              <Check size={16} aria-hidden="true" />
            )}
            {commercialDocumentStates[sale.documentState]}
          </p>
        </>
      )}
    </>
  );
}

function UnitContent({
  view,
  feedback,
  location,
  headingRef,
  onSelect,
  onStart,
  variant,
  children,
}: Omit<Props, "lot"> & { view: UnitView; feedback?: ReactNode }) {
  const terms = useUnitTerms();
  const mode = useCommercialSaleMode();
  const { lot, note } = view;
  const sold = view.kind === "sold";
  const outside = isOutdoorSegment(lot.segmentKey);
  const sale = sold ? view.sale : undefined;
  const label = terms.unit(lot.segmentKey);
  const code = outside ? lot.code.replace(/^EXT-(?=\d+$)/i, "") : lot.code;
  const status = SPACE_STATUS[lot.status]?.label ?? "Situação a confirmar";
  const feminine = termFor(terms.map, lot.segmentKey).article === "a";
  const canStart =
    view.kind === "available" &&
    mode?.canUse &&
    !mode.active &&
    mode.startWithLot &&
    !saleLotProblem(lot);
  const title = (
    <h2 ref={headingRef} tabIndex={-1}>
      {label} {code}
    </h2>
  );
  const details = outside
    ? Boolean(sale || children || lot.pricingBasis === "fixed" || lot.cornerState)
    : !!(
        sale ||
        children ||
        lot.grossCents !== undefined ||
        lot.cornerState ||
        lot.deal?.spacePriceCents != null ||
        sold
      );
  return (
    <section
      className="im-unit"
      data-variant={variant ?? "compact"}
      data-kind={view.kind}
      data-outdoor={outside}
    >
      <div className="im-unit-heading">
        {outside ? (
          <div className="im-unit-place">
            {title}
            {location && (
              <p className="im-unit-location">
                <MapPin size={15} aria-hidden="true" />
                {location}
              </p>
            )}
          </div>
        ) : (
          title
        )}
        <span className="im-unit-status" data-state={lot.status}>
          {feminine ? status.replace(/do$/, "da") : status}
        </span>
      </div>
      {!outside && location && <p className="im-unit-location">{location}</p>}
      {sold ? (
        <SoldSummary view={view} onSelect={onSelect} feedback={feedback} />
      ) : (
        <>
          {view.kind === "operational" && lot.deal?.companyName && (
            <Buyer name={lot.deal.companyName} />
          )}
          {!outside && <Individual lot={lot} />}
        </>
      )}
      {outside ? (
        <ExternalFacts lot={lot} sale={sale} />
      ) : (
        <CommercialEvidence lot={lot} variant="map" />
      )}
      {note && !(outside && (priceReason(lot) || lot.pricingState === "no_tariff")) && (
        <p className="im-unit-note">
          <TriangleAlert size={15} aria-hidden="true" />
          {note}
        </p>
      )}
      {canStart && (
        <button
          type="button"
          className="im-unit-start"
          onClick={() => {
            mode.startWithLot?.(lot);
            onStart?.();
          }}
        >
          <ShoppingCart size={17} aria-hidden="true" /> Adicionar à venda
        </button>
      )}
      {details && (
        <details
          className="im-unit-more"
          onKeyDown={(e) => {
            if (e.key === "Escape" && e.currentTarget.open && !e.defaultPrevented) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.open = false;
              e.currentTarget.querySelector("summary")?.focus();
            }
          }}
        >
          <summary>
            {sale ? "Composição e unidade" : "Detalhes da unidade"}{" "}
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          {sale &&
            (outside ? (
              <ExternalSaleDetails lot={lot} sale={sale} />
            ) : (
              <>
                <h3>Composição da venda</h3>
                <CommercialSaleFields sale={sale} variant="composition" />
              </>
            ))}
          {sold && !outside && (
            <>
              <h3>
                {label} {lot.code}
              </h3>
              <Individual lot={lot} />
            </>
          )}
          <SelectedFacts lot={lot} />
          {children}
          {sale && <CommercialSaleLinks sale={sale} />}
        </details>
      )}
    </section>
  );
}

export function CommercialUnitSummary({ lot, inventory, ...props }: Props) {
  const render = (detail?: Parameters<typeof presentUnit>[2], feedback?: ReactNode) => {
    const view = presentUnit(lot, inventory?.values() ?? [], detail);
    return <UnitContent key={lot.id} {...props} view={view} feedback={feedback} />;
  };
  return lot.status === "vendido" && lot.deal?.id ? (
    <CommercialSaleFacts dealId={lot.deal.id} renderSummary={render} />
  ) : (
    render()
  );
}
