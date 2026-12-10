import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Paperclip, ReceiptText, RefreshCw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { uploadSaleDocument } from "@/lib/api";
import { generateDocumentSummary } from "@/lib/document-summary.functions";
import { createLimiter } from "@/lib/document-summary";
import { fmtBytes } from "@/lib/documents";
import {
  MULTI_HINT,
  SALE_DOC_ACCEPT,
  SALE_DOC_FORMATS,
  SALE_DOC_LABEL,
  SALE_DOC_LIMIT,
  overflowMessage,
  planBatch,
  runBatch,
  validateSaleFile,
  type SaleDocKind,
} from "@/lib/sale-documents";
import type { GuidedSaleAttachment } from "@/lib/guided-sales";
import "./sale-documents.css";

const ICON = { contrato: FileText, nota_fiscal: ReceiptText } as const;

/** Bloco rotulado "Contrato" ou "Notas fiscais" com contador x/10 e botão de anexar. */
export function SaleDocumentsBlock({
  dealId,
  kind,
  count,
  items,
  canAttach,
  compact,
  onOpen,
  label,
}: {
  dealId: string;
  kind: SaleDocKind;
  count: number;
  items?: GuidedSaleAttachment[];
  canAttach: boolean;
  compact?: boolean;
  onOpen?: (rootId: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const Icon = ICON[kind];
  const full = count >= SALE_DOC_LIMIT;
  const title = SALE_DOC_LABEL[kind];
  return (
    <div className={compact ? "sale-docs sale-docs-compact" : "sale-docs"} data-kind={kind}>
      <div className="sale-docs-head">
        <Icon size={compact ? 15 : 17} aria-hidden />
        <span className="sale-docs-title">{title}</span>
        <span
          className="sale-docs-count tnum"
          aria-label={`${count} de ${SALE_DOC_LIMIT} ${title.toLowerCase()}`}
        >
          {count}/{SALE_DOC_LIMIT}
        </span>
        {canAttach && !full && (
          <button
            type="button"
            className="contract-clip"
            title={`Anexar ${kind === "contrato" ? "contrato" : "notas fiscais"}`}
            aria-label={`Anexar ${kind === "contrato" ? "contrato" : "notas fiscais"}${label ? ` de ${label}` : ""}`}
            onClick={() => setOpen(true)}
          >
            <Paperclip size={15} aria-hidden />
          </button>
        )}
      </div>
      {!compact && items && (
        <ul className="sale-docs-list">
          {items.length === 0 && <li className="sale-docs-empty">Nenhum arquivo anexado.</li>}
          {items.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onOpen?.(a.rootId ?? a.id)}>
                {a.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <SaleUploadDialog dealId={dealId} kind={kind} used={count} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

type Item = {
  key: string;
  file: File;
  state: "fila" | "enviando" | "ok" | "erro";
  progress: number;
  error?: string;
};

export function SaleUploadDialog({
  dealId,
  kind,
  used,
  onClose,
}: {
  dealId: string;
  kind: SaleDocKind;
  used: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const summarize = useServerFn(generateDocumentSummary);
  const summaryQueue = useRef(createLimiter(2)).current;
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const sent = items.filter((i) => i.state === "ok").length;
  const occupied = used + sent;
  const pending = items.filter((i) => i.state !== "ok");
  const patch = (key: string, p: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i)));

  async function add(list: FileList | File[]) {
    const files = [...list];
    const { accepted, overflow, free } = planBatch(occupied + pending.length, files);
    setNotice(overflow.length ? overflowMessage(free, overflow.length) : null);
    const checked = await Promise.all(
      accepted.map(async (file) => ({
        key: crypto.randomUUID(),
        file,
        state: "fila" as const,
        progress: 0,
        error: (await validateSaleFile(file, kind)) ?? undefined,
      })),
    );
    setItems((prev) => [
      ...prev,
      ...checked.map((c) => (c.error ? { ...c, state: "erro" as const } : c)),
    ]);
  }

  async function send() {
    const queue = items.filter(
      (i) =>
        i.state === "fila" ||
        (i.state === "erro" &&
          !i.error?.startsWith("Formato") &&
          !i.error?.startsWith("O conteúdo") &&
          !i.error?.startsWith("Arquivo")),
    );
    if (!queue.length) return;
    setBusy(true);
    const result = await runBatch(queue, async (item) => {
      patch(item.key, { state: "enviando", progress: 0, error: undefined });
      try {
        const r = await uploadSaleDocument({
          dealId,
          kind,
          file: item.file,
          idempotencyKey: item.key,
          onProgress: (p) => patch(item.key, { progress: p }),
        });
        patch(item.key, { state: "ok", progress: 1 });
        void summaryQueue(() => summarize({ data: { rootId: r.id, force: false } }))
          .catch(() => {})
          .finally(() => void qc.invalidateQueries({ queryKey: ["db", "document-summary"] }));
      } catch (e) {
        const msg =
          e instanceof Error
            ? e.message
            : typeof e === "object" && e && "message" in e
              ? String((e as { message: unknown }).message)
              : "Falha no envio.";
        patch(item.key, { state: "erro", error: msg });
        throw e;
      }
    });
    setBusy(false);
    void qc.invalidateQueries({ queryKey: ["db"] });
    if (result.failed.length)
      toast.error(
        `${result.ok.length} enviado(s); ${result.failed.length} com falha. Tente de novo os que falharam.`,
      );
    else toast.success(`${result.ok.length} arquivo(s) anexado(s).`);
  }

  const retryable = items.some(
    (i) =>
      i.state === "fila" ||
      (i.state === "erro" && i.error && !/^(Formato|O conteúdo|Arquivo|O XML)/.test(i.error)),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Anexar {kind === "contrato" ? "contrato" : "notas fiscais"}</DialogTitle>
          <DialogDescription>
            {MULTI_HINT}. Formatos: {SALE_DOC_FORMATS[kind]}, até 25 MB cada.
          </DialogDescription>
        </DialogHeader>
        <p className="sale-docs-counter tnum" role="status">
          {occupied}/{SALE_DOC_LIMIT} anexados
        </p>
        <div
          className="sale-drop"
          data-drag={drag || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void add(e.dataTransfer.files);
          }}
        >
          <Upload aria-hidden />
          <p>Arraste e solte os arquivos aqui</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || occupied + pending.length >= SALE_DOC_LIMIT}
            onClick={() => input.current?.click()}
          >
            Selecionar arquivos
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            aria-label={`Selecionar ${kind === "contrato" ? "contratos" : "notas fiscais"}`}
            accept={SALE_DOC_ACCEPT[kind]}
            onChange={(e) => {
              if (e.target.files) void add(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {notice && (
          <p role="alert" className="sale-docs-alert">
            {notice}
          </p>
        )}
        {items.length > 0 && (
          <ul className="sale-upload-list" aria-label="Arquivos selecionados">
            {items.map((i) => (
              <li key={i.key} data-state={i.state}>
                <div className="sale-upload-row">
                  <span className="min-w-0 truncate">{i.file.name}</span>
                  <small>{fmtBytes(i.file.size)}</small>
                  {i.state !== "enviando" && i.state !== "ok" && !busy && (
                    <button
                      type="button"
                      aria-label={`Remover ${i.file.name}`}
                      onClick={() => setItems((l) => l.filter((x) => x.key !== i.key))}
                    >
                      <X size={14} aria-hidden />
                    </button>
                  )}
                </div>
                {i.state === "enviando" && <Progress value={Math.round(i.progress * 100)} />}
                <small className="sale-upload-state">
                  {i.state === "ok"
                    ? "Anexado"
                    : i.state === "enviando"
                      ? "Enviando…"
                      : i.state === "erro"
                        ? `Falhou: ${i.error}`
                        : "Pronto para enviar"}
                </small>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {sent ? "Concluir" : "Cancelar"}
          </Button>
          <Button disabled={busy || !retryable} onClick={() => void send()}>
            {items.some((i) => i.state === "erro") ? (
              <RefreshCw className="size-4" />
            ) : (
              <Upload className="size-4" />
            )}
            {items.some(
              (i) =>
                i.state === "erro" &&
                i.error &&
                !/^(Formato|O conteúdo|Arquivo|O XML)/.test(i.error),
            )
              ? "Tentar de novo"
              : "Enviar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
