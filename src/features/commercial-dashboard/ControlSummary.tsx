import type { CommercialLot, UnlinkedReference } from "@/lib/commercial";
import { controlTotals, reconciliationCsv } from "@/lib/commercial-reconciliation";
import { area, brl } from "@/lib/format";
import { Button } from "@/components/ui/button";

export function ControlSummary({
  lots,
  financial,
  unlinked,
  exportable = false,
}: {
  lots: CommercialLot[];
  financial: boolean;
  unlinked?: UnlinkedReference[] | null;
  exportable?: boolean;
}) {
  const totals = controlTotals(lots, financial);
  if (!totals || (!totals.covered && !unlinked?.length && !exportable)) return null;
  function download() {
    const csv = reconciliationCsv(lots, financial, unlinked ?? []);
    if (!csv) return;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "conciliacao-comercial.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section
      aria-label="Controle externo"
      className="my-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 text-sm"
    >
      {!!totals.covered && (
        <div className="min-w-0">
          <strong>Controle externo · {totals.covered} unidades</strong>
          <p className="text-muted-foreground">
            {totals.pending} sem tabela · {totals.missing} sem orçamento · {totals.conflicts} em
            revisão
          </p>
          {totals.total != null && (
            <p>
              Orçado em linhas completas · <b className="tnum">{brl(totals.total)}</b>
            </p>
          )}
          {totals.partial != null && (
            <p>
              Orçamento conjunto · <b>{brl(totals.partial)}</b> · seleção parcial, fora do subtotal
            </p>
          )}
        </div>
      )}
      {unlinked?.map((r) => (
        <details key={r.sha256 + r.row} className="max-w-md min-w-0 break-words">
          <summary className="cursor-pointer font-medium">
            {r.code} · Sem vínculo no mapa · Simulação {brl(r.calculatedCents)}
          </summary>
          <p>
            {r.sheet} · linha {r.row} · {area(r.area)} × {brl(r.rateCents)}/m². I{r.row} em branco.
            Diretriz física de não esquina. Fora do inventário e das somas. Confirmar perímetro e
            finalidade comercial.
          </p>
          <p className="break-all text-xs">
            {r.source} · {r.sha256} · Planta {r.planSha256}
          </p>
        </details>
      ))}
      {exportable && lots.length > 0 && (
        <Button type="button" size="sm" variant="outline" onClick={download}>
          Exportar recorte CSV
        </Button>
      )}
    </section>
  );
}
