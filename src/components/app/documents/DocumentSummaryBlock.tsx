import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDocumentSummary } from "@/lib/api";
import { generateDocumentSummary } from "@/lib/document-summary.functions";
import {
  SUMMARY_STATUS_LABEL,
  displayValue,
  isStaleReading,
  fieldsFor,
  type SummaryKind,
} from "@/lib/document-summary";
import { fmtDateTime } from "@/lib/format";
import { useUnitTerms } from "@/lib/use-unit-terms";

const CONF: Record<string, string> = {
  alta: "Confiança alta",
  media: "Confiança média",
  baixa: "Confiança baixa",
};

export function DocumentSummaryBlock({ rootId, kind }: { rootId: string; kind: SummaryKind }) {
  const q = useDocumentSummary(rootId);
  const qc = useQueryClient();
  const run = useServerFn(generateDocumentSummary);
  const terms = useUnitTerms();
  const [busy, setBusy] = useState(false);
  const s = q.data;
  const stale = !busy && isStaleReading(s);
  const status = busy ? "lendo" : stale ? "falhou" : (s?.status ?? null);
  async function regenerate() {
    setBusy(true);
    try {
      await run({ data: { rootId, force: true } });
    } catch {
      /* o estado "Falhou" fica registrado no resumo */
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ["db", "document-summary", rootId] });
    }
  }
  return (
    <section className="space-y-2 border-t pt-4" aria-label="Resumo do documento">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-display text-sm font-bold">
          <Sparkles className="size-4" aria-hidden /> Resumo do documento
        </h3>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void regenerate()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          {s ? "Gerar de novo" : "Gerar resumo"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" role="status">
        {status ? SUMMARY_STATUS_LABEL[status] : "Ainda não gerado"}
        {s?.generated_at && ` · lido em ${fmtDateTime(s.generated_at)}`}
      </p>
      <p className="text-xs font-medium text-warning">
        Gerado automaticamente — confira no documento.
      </p>
      {stale && (
        <p role="alert" className="text-sm text-destructive">
          Falhou: a leitura anterior não terminou.
        </p>
      )}
      {(s?.status === "falhou" || s?.status === "ilegivel") && s.error && (
        <p role="alert" className="text-sm text-destructive">
          {s.error}
        </p>
      )}
      {s?.status === "pronto" && (
        <>
          {s.warnings.length > 0 && (
            <ul
              className="space-y-1 rounded-md border border-warning/40 bg-warning-soft p-2 text-xs text-warning"
              aria-label="Avisos de conferência"
            >
              {s.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <dl className="grid gap-2 text-sm">
            {fieldsFor(kind).map(([key, label]) => {
              const f = s.fields[key];
              const shown =
                key === "unidades" ? `${terms.heading(["p1", "external"])} contratados` : label;
              return (
                <div key={key} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{shown}</dt>
                  <dd className={f?.value ? "break-words font-medium" : "text-muted-foreground"}>
                    {displayValue(f)}
                  </dd>
                  {f?.value && (
                    <dd className="text-[11px] text-muted-foreground">
                      {CONF[f.confidence]}
                      {f.page ? ` · página ${f.page}` : ""}
                      {f.source ? ` · “${f.source}”` : ""}
                      {f.note ? ` · ${f.note}` : ""}
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        </>
      )}
    </section>
  );
}
