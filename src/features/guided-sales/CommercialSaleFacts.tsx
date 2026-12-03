import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Field } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { useCommercialSale } from "@/lib/api";
import {
  commercialDocumentStates,
  type CommercialSale,
  type CommercialSegmentKey,
} from "@/lib/commercial";
import { area, brl } from "@/lib/format";
import "./sale-facts.css";

const segmentNames: Record<CommercialSegmentKey, string> = {
  p1: "Pavilhão 1",
  p3: "Pavilhão 3",
  p8: "Pavilhão 8",
  p12: "Pavilhão 12",
  p13: "Pavilhão 13",
  p14: "Pavilhão 14",
  external: "Área externa",
  automobile: "Salão do Automóvel",
};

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

function formatSaleLotCodes(codes: string[]) {
  const spans: string[] = [];
  let start: string | undefined;
  let end: string | undefined;
  for (const code of codes) {
    if (
      start &&
      end &&
      /^\d+$/.test(end) &&
      /^\d+$/.test(code) &&
      Number(code) === Number(end) + 1
    ) {
      end = code;
      continue;
    }
    if (start) spans.push(start === end ? start : `${start}–${end}`);
    start = end = code;
  }
  if (start) spans.push(start === end ? start : `${start}–${end}`);
  return spans.join(" / ");
}

export function CommercialSaleFields({ sale }: { sale: CommercialSale }) {
  const segments = new Map<CommercialSegmentKey | null, string[]>();
  for (const lot of sale.lots) {
    const codes = segments.get(lot.segmentKey) ?? [];
    codes.push(lot.code);
    segments.set(lot.segmentKey, codes);
  }
  return (
    <>
      <p className="commercial-sale-state">{commercialDocumentStates[sale.documentState]}</p>
      <dl className="commercial-sale-fields">
        {sale.companyName && <Field label="Empresa contratante">{sale.companyName}</Field>}
        <Field label="Referência do contrato">
          {sale.contractNumber ?? (sale.occupants?.length ? "Venda coletiva do P08" : "—")}
        </Field>
        <Field label="Lotes da venda">
          <span>
            {sale.lots.length} {sale.lots.length === 1 ? "lote" : "lotes"}
          </span>
          {[...segments].map(([key, codes]) => (
            <span className="commercial-sale-lots" key={key ?? "outros"}>
              {key && segments.size > 1 && `${segmentNames[key]} · `}
              {formatSaleLotCodes(codes)}
            </span>
          ))}
        </Field>
        <Field label="Metragem fechada">{area(sale.areaM2)}</Field>
        {sale.spaceCents != null && (
          <>
            <Field label="Valor do espaço">{brl(sale.spaceCents)}</Field>
            <Field label="Taxas e despesas">{brl(sale.feesCents)}</Field>
            {Object.entries(sale.fees ?? {}).map(([key, value]) => (
              <Field label={feeNames[key] ?? key} key={key}>
                {brl(value)}
              </Field>
            ))}
            <Field label="Total contratual">
              <strong>{brl(sale.contractCents)}</strong>
            </Field>
            <Field label="Valor original na tabela">{brl(sale.originalCents)}</Field>
            {sale.quotedCents != null && (
              <Field label="Valor orçado no controle">{brl(sale.quotedCents)}</Field>
            )}
            {sale.originalCents != null && (
              <Field label="Diferença para a tabela">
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
                Lote {occupant.code} · {occupant.buyer}
                {Number(occupant.code) !== Number(occupant.sourceCode) && (
                  <small className="commercial-sale-lots">
                    Módulo {occupant.sourceCode} no controle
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

export function CommercialSaleFacts({
  dealId,
  dashboard = false,
}: {
  dealId: string;
  dashboard?: boolean;
}) {
  const sale = useCommercialSale(dealId);
  return (
    <section className="commercial-sale-facts" aria-label="Venda vinculada">
      {!dashboard && <h3>Venda vinculada</h3>}
      {sale.isPending && <p role="status">Carregando venda…</p>}
      {sale.isError && (
        <Button variant="outline" size="sm" onClick={() => void sale.refetch()}>
          Tentar carregar a venda
        </Button>
      )}
      {sale.isSuccess && !sale.data && <p>Venda indisponível.</p>}
      {sale.data && (
        <>
          <CommercialSaleFields sale={sale.data} />
          <div className="commercial-sale-links">
            {dashboard && sale.data.companyId && (
              <Button variant="outline" size="sm" asChild>
                <Link
                  to="/empresas/$id"
                  params={{ id: sale.data.companyId }}
                  search={{}}
                  preload={false}
                >
                  Abrir empresa <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            )}
            {dashboard ? (
              sale.data.contractId && (
                <Button variant="outline" size="sm" asChild>
                  <Link to="/contratos/$id" params={{ id: sale.data.contractId }} preload={false}>
                    Abrir contrato <ArrowUpRight aria-hidden="true" />
                  </Link>
                </Button>
              )
            ) : (
              <Button variant="outline" size="sm" asChild>
                <Link to="/dashboard-comercial" search={{ venda: dealId }} preload={false}>
                  Abrir na Dashboard Comercial <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
