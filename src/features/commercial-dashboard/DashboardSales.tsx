import { useState, useMemo } from "react";
import { FileDown, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { CommercialSaleFacts } from "@/features/guided-sales/CommercialSaleFacts";
import { useHistoricalSalePending } from "@/lib/api";
import { commercialDocumentStates, type CommercialSaleSummary } from "@/lib/commercial";
import type { CommercialLot, CommercialSegmentKey } from "@/lib/commercial";
import { SearchInput, NativeSelect } from "@/components/app/ui";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { useResultsPage } from "./ResultsPager";
import { indexSales, selectSales, type SaleOrder } from "./presentation";
import { brl } from "@/lib/format";

const PAGE_SIZE = 12;
const reasons: Record<string, string> = {
  numero_de_contrato_repetido: "Referência contratual repetida",
  lote_repetido_na_origem: "Unidade repetida na origem",
  referencia_historica: "Referência de edição anterior",
  documento_pendente: "Documento pendente",
  ocupacao_a_confirmar: "Ocupação em conferência",
  lote_ausente_ou_ambiguo_no_catalogo: "Unidade em conferência no catálogo",
  revisao_cadastral: "Revisão cadastral",
};

export function DashboardSales({
  sales,
  lots,
  selected,
  imported,
  financial,
  companies,
  contracts,
  onSelect,
  onImported,
}: {
  sales: CommercialSaleSummary[];
  lots: CommercialLot[];
  selected?: string;
  imported?: boolean;
  financial: boolean;
  companies: boolean;
  contracts: boolean;
  onSelect: (id?: string) => void;
  onImported: (value?: boolean) => void;
}) {
  const terms = useUnitTerms();
  const [q, setQ] = useState("");
  const [order, setOrder] = useState<SaleOrder>("referencia");
  const index = useMemo(() => indexSales(sales, lots), [sales, lots]);
  const results = useMemo(
    () => selectSales(index, { q, order, imported }),
    [index, q, order, imported],
  );
  const page = useResultsPage(results, PAGE_SIZE, (row) => row.sale.id, selected);
  return (
    <div className="cd-sale-list">
      <div className="cd-results-toolbar">
        <SearchInput
          value={q}
          onChange={(value) => {
            setQ(value);
            page.reset();
          }}
          placeholder={
            companies && contracts
              ? "Empresa, referência ou código"
              : companies
                ? "Empresa ou código"
                : contracts
                  ? "Referência ou código"
                  : "Buscar por código"
          }
        />
        <NativeSelect
          aria-label="Ordenar vendas"
          value={order}
          onChange={(e) => {
            setOrder(e.target.value as SaleOrder);
            page.reset();
          }}
        >
          <option value="referencia">{contracts ? "Referência" : "Ordem da venda"}</option>
          {companies && <option value="empresa">Empresa</option>}
          <option value="quantidade">Mais unidades</option>
          {financial && (
            <>
              <option value="maior">Maior valor</option>
              <option value="menor">Menor valor</option>
            </>
          )}
        </NativeSelect>
        {sales.some((s) => s.origin === "historical") && (
          <button
            className="cd-import-toggle"
            type="button"
            aria-pressed={!!imported}
            onClick={() => {
              page.reset();
              onImported(!imported || undefined);
            }}
          >
            <FileDown size={17} aria-hidden="true" /> Só importadas
          </button>
        )}
      </div>
      <div className="cd-results-meta" role="status">
        <h3 tabIndex={-1} ref={page.heading}>
          {results.length} {results.length === 1 ? "venda" : "vendas"}
        </h3>
        <span>{page.range}</span>
      </div>
      {page.rows.length ? (
        <ul>
          {page.rows.map(({ sale, lots: members }) => {
            const totals = new Map<CommercialSegmentKey, number>();
            members.forEach((l) => totals.set(l.segmentKey, (totals.get(l.segmentKey) ?? 0) + 1));
            const label =
              members.length === sale.lotCount && members.length
                ? terms.describe(totals)
                : `${sale.lotCount} ${sale.lotCount === 1 ? "unidade" : "unidades"}`;
            return (
              <li key={sale.id}>
                <button
                  type="button"
                  className="cd-sale-row"
                  data-current={page.currentKey === sale.id}
                  onClick={() => {
                    page.recordTrigger();
                    onSelect(sale.id);
                  }}
                >
                  <span>
                    <strong>
                      {(companies && sale.companyName) ||
                        (sale.collective ? "Venda coletiva" : "Venda")}
                    </strong>
                    {contracts && (
                      <small>
                        {sale.contractNumber ?? "Sem referência contratual"}
                        {sale.collective && sale.companyName ? " · Venda coletiva" : ""}
                      </small>
                    )}
                  </span>
                  <span>
                    {label}
                    {sale.completeScope === false && <small>Neste segmento</small>}
                  </span>
                  {contracts && (
                    <span
                      className="cd-document"
                      data-pending={sale.documentState === "pending_document"}
                    >
                      {commercialDocumentStates[sale.documentState]}
                    </span>
                  )}
                  {financial && (
                    <span className="cd-value">
                      <strong>
                        {sale.contractCents == null ? "A confirmar" : brl(sale.contractCents)}
                      </strong>
                      {sale.completeScope === false && <small>Valor atribuível</small>}
                    </span>
                  )}
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="cd-empty">
          {q ? "Nenhuma venda corresponde à busca." : "Nenhuma venda neste recorte."}
        </p>
      )}
      {page.pager}
      <DashboardSaleSheet id={selected} onClose={() => onSelect()} restoreFocus={page.restore} />
    </div>
  );
}
function DashboardSaleSheet({
  id,
  onClose,
  restoreFocus,
}: {
  id?: string;
  onClose(): void;
  restoreFocus(): void;
}) {
  return (
    <Sheet
      open={!!id}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
        className="cd-sheet w-full overflow-y-auto sm:max-w-md"
      >
        <SheetHeader className="cd-sheet-heading">
          <SheetTitle className="cd-sheet-title">Detalhes da venda</SheetTitle>
          <SheetDescription>Dashboard Comercial</SheetDescription>
        </SheetHeader>
        {id && <CommercialSaleFacts dealId={id} dashboard />}
      </SheetContent>
    </Sheet>
  );
}

export function DashboardImportReview() {
  const [open, setOpen] = useState(false);
  const query = useHistoricalSalePending(open);
  return (
    <details className="cd-import-review" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Pendências de importação da edição</summary>
      {open && query.isPending && <p role="status">Carregando pendências…</p>}
      {open && query.isError && (
        <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
          Tentar novamente
        </Button>
      )}
      {open &&
        query.data &&
        (query.data.length ? (
          <ul>
            {query.data.map((row) => (
              <li key={row.id} className="cd-import-row">
                <strong>{row.buyer}</strong>
                <span>
                  {row.sheet} · linha {row.row} · {row.reference ?? row.lots}
                </span>
                <small>{reasons[row.reason ?? ""] ?? "Conferência administrativa"}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nenhuma pendência registrada.</p>
        ))}
    </details>
  );
}
