import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Field } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { useCommercialSale } from "@/lib/api";
import {
  commercialDocumentStates,
  formatSaleLotCodes,
  type CommercialSale,
  type CommercialSegmentKey,
} from "@/lib/commercial";
import { area, brl } from "@/lib/format";
import "./sale-facts.css";
import { segmentNames } from "@/lib/terminology";
import { useUnitTerms } from "@/lib/use-unit-terms";

const feeNames: Record<string, string> = {
  financeira: "Despesa financeira",
  licenca_localizacao: "Licença e localização",
  ppci: "PPCI",
  montagem_basica: "Montagem básica",
};

function priceDifference(sold: number, original: number) {
  const difference = original - sold;
  if (difference === 0) return "Sem diferença";
  return `${difference > 0 ? "Desconto" : "Acréscimo"} de ${brl(Math.abs(difference))}`;
}

export function CommercialSaleFields({
  sale,
  variant = "full",
}: {
  sale: CommercialSale;
  variant?: "full" | "composition";
}) {
  const full = variant === "full";
  const usesControl = sale.lots.some((l) => l.originalCents === null && l.referenceCents != null);
  const segments = new Map<CommercialSegmentKey | null, string[]>();
  for (const lot of sale.lots) {
    const codes = segments.get(lot.segmentKey) ?? [];
    codes.push(lot.code);
    segments.set(lot.segmentKey, codes);
  }
  const terms = useUnitTerms();
  const heading = terms.heading(segments.keys());
  return (
    <>
      {full && (
        <p className="commercial-sale-state">{commercialDocumentStates[sale.documentState]}</p>
      )}
      <dl className="commercial-sale-fields">
        {full && (
          <>
            {sale.companyName && <Field label="Empresa contratante">{sale.companyName}</Field>}
            <Field label="Referência do contrato">
              {sale.contractNumber ?? (sale.occupants?.length ? "Venda coletiva do P08" : "—")}
            </Field>
            <Field label={`${heading} da venda`}>
              <span>
                {terms.describe([...segments].map(([key, codes]) => [key, codes.length]))}
              </span>
              {[...segments].map(([key, codes]) => (
                <span className="commercial-sale-lots" key={key ?? "outros"}>
                  {key && segments.size > 1 && `${segmentNames[key]} · `}
                  {formatSaleLotCodes(
                    [...new Set(codes)].sort((a, b) =>
                      a.localeCompare(b, "pt-BR", { numeric: true }),
                    ),
                  )}
                </span>
              ))}
            </Field>
            <Field label="Metragem fechada">{area(sale.areaM2)}</Field>
          </>
        )}
        {sale.spaceCents != null && (
          <>
            <Field label={full ? "Valor do espaço" : "Espaços da venda"}>
              {brl(sale.spaceCents)}
            </Field>
            <Field label="Taxas e despesas">{brl(sale.feesCents)}</Field>
            {Object.entries(sale.fees ?? {}).map(([key, value]) => (
              <Field label={feeNames[key] ?? key} key={key}>
                {brl(value)}
              </Field>
            ))}
            {full && (
              <Field label="Total contratual">
                <strong>{brl(sale.contractCents)}</strong>
              </Field>
            )}
            <Field
              label={usesControl ? "Referência do controle da venda" : "Valor original na tabela"}
            >
              {brl(sale.originalCents)}
            </Field>
            {sale.quotedCents != null && (
              <Field label="Valor orçado no controle">{brl(sale.quotedCents)}</Field>
            )}
            {sale.originalCents != null && (
              <Field label={usesControl ? "Diferença para o controle" : "Diferença para a tabela"}>
                {priceDifference(sale.spaceCents, sale.originalCents)}
              </Field>
            )}
            {sale.quotedCents != null && sale.quotedCents !== sale.originalCents && (
              <Field label="Diferença para o orçamento">
                {priceDifference(sale.spaceCents, sale.quotedCents)}
              </Field>
            )}
            {sale.originalCents == null && sale.quotedCents == null && (
              <p>Referência de preço pendente.</p>
            )}
          </>
        )}
        {sale.conditionText && <Field label="Condição registrada">{sale.conditionText}</Field>}
      </dl>
      {!!sale.occupants?.length && (
        <details className="commercial-sale-occupants">
          <summary>Ocupantes informados pelo controle</summary>
          <ul>
            {sale.occupants.map((occupant) => (
              <li key={occupant.code}>
                {terms.unit("p8")} {occupant.code} · {occupant.buyer}
                {Number(occupant.code) !== Number(occupant.sourceCode) && (
                  <small className="commercial-sale-lots">
                    {terms.unit("p8")} {occupant.sourceCode} no controle
                  </small>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

export function CommercialSaleLinks({
  sale,
  dashboard = false,
}: {
  sale: CommercialSale;
  dashboard?: boolean;
}) {
  return (
    <div className="commercial-sale-links">
      {sale.companyId && (
        <Button variant="outline" size="sm" asChild>
          <Link to="/empresas/$id" params={{ id: sale.companyId }} search={{}} preload={false}>
            Abrir empresa <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      )}
      {dashboard ? (
        sale.contractId && (
          <Button variant="outline" size="sm" asChild>
            <Link to="/contratos/$id" params={{ id: sale.contractId }} preload={false}>
              Abrir contrato <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
        )
      ) : (
        <Button variant="outline" size="sm" asChild>
          <Link to="/dashboard-comercial" search={{ venda: sale.id }} preload={false}>
            Abrir na Dashboard Comercial <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      )}
    </div>
  );
}
export function CommercialSaleFacts({
  dealId,
  dashboard = false,
  renderSummary,
}: {
  dealId: string;
  dashboard?: boolean;
  renderSummary?: (sale: CommercialSale | undefined, feedback: ReactNode) => ReactNode;
}) {
  const query = useCommercialSale(dealId);
  const sale = query.data?.id === dealId ? query.data : undefined;
  const feedback = query.isError ? (
    <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
      Tentar carregar a venda
    </Button>
  ) : query.isLoading ? (
    <p role="status">Carregando venda…</p>
  ) : !sale ? (
    <p>Venda indisponível.</p>
  ) : null;
  if (renderSummary) return renderSummary(sale, feedback);
  return (
    <section className="commercial-sale-facts" aria-label="Venda vinculada">
      {!dashboard && <h3>Venda vinculada</h3>}
      {feedback}
      {sale && (
        <>
          <CommercialSaleFields sale={sale} />
          <CommercialSaleLinks sale={sale} dashboard={dashboard} />
        </>
      )}
    </section>
  );
}
