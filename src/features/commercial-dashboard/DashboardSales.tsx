import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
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
import { brl } from "@/lib/format";

const PAGE_SIZE = 12;
const reasons: Record<string, string> = {
  numero_de_contrato_repetido: "Referência contratual repetida",
  lote_repetido_na_origem: "Lote repetido na origem",
  referencia_historica: "Referência de edição anterior",
  documento_pendente: "Documento pendente",
  ocupacao_a_confirmar: "Ocupação em conferência",
  lote_ausente_ou_ambiguo_no_catalogo: "Lote em conferência no catálogo",
  revisao_cadastral: "Revisão cadastral",
};

export function DashboardSales({
  sales,
  onSelect,
}: {
  sales: CommercialSaleSummary[];
  onSelect(id: string): void;
}) {
  const [page, setPage] = useState(0);
  const lastPage = Math.max(0, Math.ceil(sales.length / PAGE_SIZE) - 1);
  const current = Math.min(page, lastPage);
  return (
    <section className="cd-panel cd-sale-list" aria-labelledby="cd-sales-title">
      <h2 id="cd-sales-title">Vendas · {sales.length}</h2>
      {sales.length ? (
        <ul>
          {sales.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((sale) => (
            <li key={sale.id}>
              <button type="button" className="cd-sale-row" onClick={() => onSelect(sale.id)}>
                <span>
                  <strong>{sale.companyName ?? "Venda"}</strong>
                  <small>{sale.contractNumber ?? "Referência pendente"}</small>
                </span>
                <span>
                  {sale.lotCount} {sale.lotCount === 1 ? "lote" : "lotes"}
                  <small>{commercialDocumentStates[sale.documentState]}</small>
                </span>
                {sale.contractCents != null && <strong>{brl(sale.contractCents)}</strong>}
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhuma venda no recorte.</p>
      )}
      {lastPage > 0 && (
        <div className="cd-sale-pages" aria-label="Páginas de vendas">
          <Button
            variant="outline"
            size="sm"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            Anterior
          </Button>
          <span>
            {current + 1} de {lastPage + 1}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={current === lastPage}
            onClick={() => setPage(current + 1)}
          >
            Próxima
          </Button>
        </div>
      )}
    </section>
  );
}

export function DashboardSaleSheet({ id, onClose }: { id?: string; onClose(): void }) {
  return (
    <Sheet
      open={!!id}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="cd-sheet w-full overflow-y-auto sm:max-w-md">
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
    <details
      className="cd-panel cd-sale-list"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Pendências da conciliação</summary>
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
