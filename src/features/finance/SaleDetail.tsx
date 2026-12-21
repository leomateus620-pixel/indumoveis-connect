import { useState, type ReactNode } from "react";
import {
  CalendarPlus,
  Check,
  CircleCheck,
  CircleDollarSign,
  Clock3,
  ChevronDown,
  FileText,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormRow, NativeSelect } from "@/components/app/ui";
import { RelatedLink, useProfileName } from "@/components/app/shared";
import { AttachedDocuments } from "@/components/app/documents/AttachedDocuments";
import { brl, fmtDate, fmtDateTime } from "@/lib/format";
import { useCan, useFinanceSchedule, useFinanceReceipt } from "@/lib/api";
import {
  amountInput,
  balance,
  dateOfLastPayment,
  firstPlan,
  paid,
  parseCents,
  receiptPreview,
  scheduleIssue,
  type FinanceContract,
  type FinanceInstallment,
  type Line,
} from "./model";

const feeNames: Record<string, string> = {
  ppci: "PPCI",
  financeira: "Despesa financeira",
  licenca_localizacao: "Licença e localização",
  montagem_basica: "Montagem básica",
  external_ppci: "PPCI externo",
  external_cleaning: "Administração externa",
  internal_cleaning: "Administração interna",
  provisional_license: "Alvará provisório",
};

function Value({ name, value, strong = false }: { name: string; value: number; strong?: boolean }) {
  return (
    <div data-strong={strong}>
      <dt>{name}</dt>
      <dd>{brl(value)}</dd>
    </div>
  );
}

function Schedule({ c, today }: { c: FinanceContract; today: string }) {
  const [expand, setExpand] = useState(false);
  const [n, setN] = useState("");
  const [first, setFirst] = useState("");
  const [edited, setEdited] = useState<Record<number, { date?: string; amount?: string }>>({});
  const [proof, setProof] = useState("");
  const [request] = useState(() => crypto.randomUUID());
  const persist = useFinanceSchedule();
  const historical = c.source === "historical";
  const limits = c.limits;
  if (!limits) return null;
  const min = historical
    ? limits.start
    : limits.start && limits.start > today
      ? limits.start
      : today;
  const defaults = firstPlan(c, Number(n), first);
  const lines = defaults.map((r, k) => ({
    dueOn: edited[k]?.date ?? r.dueOn,
    amountCents: parseCents(edited[k]?.amount ?? amountInput(r.amountCents)) ?? 0,
  }));
  const issue = scheduleIssue(c, lines, today);
  const sum = lines.reduce((t, r) => t + r.amountCents, 0);
  if (!expand)
    return (
      <Button onClick={() => setExpand(true)} disabled={c.grossCents <= 0}>
        <CalendarPlus />
        Organizar parcelas
      </Button>
    );
  return (
    <form
      className="fin-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!issue && proof.trim() && !persist.isPending && !persist.isSuccess)
          persist.mutate({
            requestId: request,
            contractId: c.id,
            schedule: lines,
            evidence: proof,
          });
      }}
    >
      <div className="fin-pair">
        <FormRow label="Parcelas" htmlFor="fin-count">
          <Input
            type="number"
            id="fin-count"
            required
            min={1}
            max={limits.max}
            value={n}
            placeholder={`1 a ${limits.max}`}
            onChange={(e) => {
              setN(e.target.value);
              setEdited({});
            }}
          />
        </FormRow>
        <FormRow label="1º vencimento" htmlFor="fin-first">
          <Input
            type="date"
            id="fin-first"
            required
            min={min ?? undefined}
            max={limits.end ?? undefined}
            value={first}
            onChange={(e) => {
              setFirst(e.target.value);
              setEdited({});
            }}
          />
        </FormRow>
      </div>
      <p className="fin-note">
        {historical
          ? "Transcreva o acordo. Ajuste datas e valores antes de confirmar."
          : "A previsão mensal segue o calendário do contrato."}{" "}
        {min && `A partir de ${fmtDate(min)}. `} {limits.end && `Até ${fmtDate(limits.end)}.`}
      </p>
      {!!lines.length && (
        <>
          <ol className="fin-plan">
            {lines.map((l, k) => (
              <li key={k}>
                <b>{k + 1}ª</b>
                {historical ? (
                  <>
                    <Input
                      type="date"
                      aria-label={`Vencimento da parcela ${k + 1}`}
                      min={min ?? undefined}
                      max={limits.end ?? undefined}
                      required
                      value={l.dueOn}
                      onChange={(e) =>
                        setEdited({ ...edited, [k]: { ...edited[k], date: e.target.value } })
                      }
                    />
                    <Input
                      inputMode="decimal"
                      aria-label={`Valor da parcela ${k + 1}`}
                      required
                      value={edited[k]?.amount ?? amountInput(l.amountCents)}
                      onChange={(e) =>
                        setEdited({ ...edited, [k]: { ...edited[k], amount: e.target.value } })
                      }
                    />
                  </>
                ) : (
                  <>
                    <span>{fmtDate(l.dueOn)}</span>
                    <b>{brl(l.amountCents)}</b>
                  </>
                )}
              </li>
            ))}
          </ol>
          <p className="fin-label" aria-live="polite">
            Soma das parcelas <b>{brl(sum)}</b>
          </p>
          {issue && (
            <p role="alert" className="fin-error">
              {issue}
            </p>
          )}
        </>
      )}
      <FormRow label="Origem do cronograma" htmlFor="fin-proof">
        <Input
          id="fin-proof"
          required
          maxLength={500}
          placeholder="Documento ou acordo conferido"
          value={proof}
          onChange={(e) => setProof(e.target.value)}
        />
      </FormRow>
      <p className="fin-note">
        A confirmação registra todos os vencimentos na Agenda. Nenhum recebimento será lançado.
      </p>
      <div className="fin-actions">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setExpand(false)}
          disabled={persist.isPending}
        >
          Voltar
        </Button>
        <Button
          type="submit"
          disabled={!!issue || !proof.trim() || persist.isPending || persist.isSuccess}
        >
          <Check />
          {persist.isPending ? "Salvando…" : "Confirmar parcelas"}
        </Button>
      </div>
    </form>
  );
}

function Receipt({
  row,
  item,
  today,
  onClose,
}: {
  row: Line;
  item: FinanceInstallment;
  today: string;
  onClose: () => void;
}) {
  const [request] = useState(() => crypto.randomUUID());
  const [date, setDate] = useState(today);
  const [partial, setPartial] = useState<string>();
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");
  const receipt = useFinanceReceipt();
  const result = receiptPreview(row.c, item, today, date, partial);
  const { discount, received, previous, onTime, issue } = result;
  const busy = receipt.isPending || receipt.isSuccess;
  return (
    <form
      className="fin-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (issue || received === null || busy) return;
        receipt.mutate(
          {
            requestId: request,
            installmentId: item.id,
            paidOn: date,
            expectedPaid: previous,
            received,
            discount,
            method,
            note,
          },
          { onSuccess: onClose },
        );
      }}
    >
      <div className="fin-pair">
        <FormRow htmlFor="fin-date" label="Data do pagamento">
          <Input
            type="date"
            id="fin-date"
            required
            min={dateOfLastPayment(item) || undefined}
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </FormRow>
        <FormRow htmlFor="fin-kind" label="Tipo de baixa">
          <NativeSelect
            id="fin-kind"
            value={partial === undefined ? "full" : "part"}
            onChange={(e) => setPartial(e.target.value === "part" ? "" : undefined)}
          >
            <option value="full">Quitar parcela</option>
            <option value="part">Pagamento parcial</option>
          </NativeSelect>
        </FormRow>
        {partial !== undefined && (
          <FormRow htmlFor="fin-part" label="Recebido (R$)">
            <Input
              id="fin-part"
              required
              inputMode="decimal"
              value={partial}
              onChange={(e) => setPartial(e.target.value)}
            />
          </FormRow>
        )}
        <FormRow htmlFor="fin-method" label="Forma de pagamento">
          <Input
            id="fin-method"
            maxLength={60}
            placeholder="Pix, boleto, cartão…"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          />
        </FormRow>
        <FormRow htmlFor="fin-note" label="Observação">
          <Input
            id="fin-note"
            maxLength={300}
            value={note}
            placeholder="Referência do comprovante"
            onChange={(e) => setNote(e.target.value)}
          />
        </FormRow>
      </div>
      <div className="fin-preview" aria-live="polite">
        <b>
          {partial !== undefined
            ? "Recebimento parcial"
            : discount
              ? "Em dia · 10% de desconto"
              : !onTime && date
                ? "Após o vencimento · sem desconto"
                : "Sem desconto adicional"}
        </b>
        <p>
          {partial !== undefined
            ? "O desconto depende da quitação até o vencimento."
            : discount
              ? "Base integral da parcela, incluindo taxas e PPCI."
              : row.c.rule === "applied" || row.c.rule === "other"
                ? "Outra condição comercial impede acumulação."
                : "A data efetiva determina a pontualidade."}
        </p>
        {issue ? (
          <p className="fin-error">{issue}</p>
        ) : (
          <>
            <dl className="fin-lines">
              <Value name="Bruto original da venda" value={row.c.grossCents} />
              <Value name="Parcela bruta" value={item.amountCents} />
              {!!previous && <Value name="Já recebido" value={previous} />}
              <Value name="Desconto desta baixa" value={discount} />
              <Value name="Receber agora" value={received ?? 0} strong />
              <Value
                name="Saldo da parcela após a baixa"
                value={item.amountCents - previous - discount - (received ?? 0)}
              />
              <Value
                name="Saldo da venda após a baixa"
                value={row.remaining - discount - (received ?? 0)}
              />
            </dl>
            {discount > 0 && (
              <p className="fin-flow">
                Líquido da venda <b>{brl(row.net)}</b>
                <ArrowRight size={14} />
                <b>{brl(row.net - discount)}</b>
              </p>
            )}
          </>
        )}
      </div>
      <p className="fin-note">
        Confira o comprovante antes de confirmar. A baixa é interna e preserva o valor comercial.
      </p>
      <div className="fin-actions">
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
          Voltar
        </Button>
        <Button type="submit" disabled={busy || !!issue}>
          <Check />
          {receipt.isPending ? "Salvando…" : "Confirmar baixa"}
        </Button>
      </div>
    </form>
  );
}

function History({
  item,
  c,
  canWrite,
}: {
  item: FinanceInstallment;
  c: FinanceContract;
  canWrite: boolean;
}) {
  const profileName = useProfileName("financeiro");
  const docs = useCan("documentos");
  return (
    <div className="fin-history">
      <dl className="fin-lines">
        <Value name="Parcela bruta" value={item.amountCents} />
        <Value name="Desconto concedido" value={item.discountCents} />
        <Value name="Recebido" value={paid(item)} strong />
      </dl>
      {item.discountedOn && (
        <p className="fin-note">
          Pontualidade · Financeiro 2027 v1 · 10% da parcela integral em{" "}
          {fmtDate(item.discountedOn)}.
        </p>
      )}
      {item.payments.map((p) => (
        <div key={p.id} className="fin-payment">
          <b>
            {brl(p.amountCents)} · {fmtDate(p.paidOn)} {p.method && `· ${p.method}`}
          </b>
          <div className="fin-note">
            Registrado em {fmtDateTime(p.createdAt)} {p.createdBy && profileName(p.createdBy)}
          </div>
          {p.note && <p>{p.note}</p>}
        </div>
      ))}
      {docs.read && (
        <>
          <h4>Comprovantes</h4>
          <AttachedDocuments
            entityType="installment"
            entityId={item.id}
            category="comprovante"
            canWrite={canWrite && docs.write && c.kind !== "cancelled"}
            extraLinks={[{ type: "contract", id: c.id }]}
          />
        </>
      )}
    </div>
  );
}

function Installments({ row, today, canWrite }: { row: Line; today: string; canWrite: boolean }) {
  const { c } = row;
  const [open, setOpen] = useState<{ id: string; receive: boolean }>();
  return (
    <ol className="fin-instalments">
      {c.installments.map((i) => {
        const settled = i.status === "paga";
        const late = (settled ? dateOfLastPayment(i) : today) > i.dueOn;
        const cancelled = i.status === "cancelada" || c.kind === "cancelled";
        const status = cancelled
          ? "Cancelada"
          : settled
            ? i.discountCents
              ? "Em dia · 10%"
              : late
                ? "Paga em atraso"
                : "Paga"
            : late
              ? "Vencida"
              : i.payments.length
                ? "Parcial"
                : "A vencer";
        const active = open?.id === i.id;
        const writable = canWrite && !cancelled && !settled && balance(i) > 0;
        function toggle(receive: boolean) {
          setOpen(active && open?.receive === receive ? undefined : { id: i.id, receive });
        }
        return (
          <li
            key={i.id}
            data-open={active}
            data-paid={settled}
            data-late={late && !settled && !cancelled}
          >
            <div className="fin-item">
              <button
                type="button"
                aria-expanded={active && !open?.receive}
                onClick={() => toggle(false)}
              >
                <span className="fin-no">{String(i.number).padStart(2, "0")}</span>
                <span>
                  <b>{fmtDate(i.dueOn)}</b>
                  <small>{status}</small>
                </span>
                <span>
                  <b>{brl(settled ? paid(i) : cancelled ? i.amountCents : balance(i))}</b>
                  <small>
                    {i.discountCents
                      ? `− ${brl(i.discountCents)}`
                      : settled
                        ? "Recebido"
                        : cancelled
                          ? "Bruto"
                          : "Saldo"}
                  </small>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {writable ? (
                <Button
                  type="button"
                  aria-expanded={active && open?.receive}
                  title="Conferir pagamento"
                  aria-label={`Conferir pagamento da parcela ${i.number}`}
                  variant="outline"
                  onClick={() => toggle(true)}
                >
                  <CircleDollarSign />
                  <span>Baixar</span>
                </Button>
              ) : (
                <span className="fin-symbol">{settled ? <CircleCheck /> : <Clock3 />}</span>
              )}
            </div>
            {active &&
              (open?.receive && writable ? (
                <Receipt
                  key={`${i.id}-${paid(i)}`}
                  row={row}
                  item={i}
                  today={today}
                  onClose={() => setOpen(undefined)}
                />
              ) : (
                <History c={c} item={i} canWrite={canWrite} />
              ))}
          </li>
        );
      })}
    </ol>
  );
}

export function SaleDetail({
  row,
  today,
  canWrite,
  units,
}: {
  row: Line;
  today: string;
  canWrite: boolean;
  units: ReactNode;
}) {
  const { c } = row;
  const contracts = useCan("contratos");
  const components = Object.entries(c.fees ?? {}).filter(
    (pair): pair is [string, number] => pair[1] != null,
  );
  const applied = components.reduce((sum, [, value]) => sum + value, 0);
  const extra = c.spaceCents == null ? null : c.grossCents - c.spaceCents;
  const terms = c.agreedFees ?? [];
  const termsIncluded =
    !components.length &&
    terms.length > 0 &&
    extra === terms.reduce((s, f) => s + f.amount_cents, 0);
  return (
    <div className="fin-detail">
      <p className="fin-note">{units}</p>
      {c.kind === "cancelled" && (
        <p className="fin-error">Contrato cancelado. Revise os recebimentos preservados.</p>
      )}
      <div className="fin-detail-totals">
        <dl className="fin-lines">
          <Value name="Total original" value={c.grossCents} />
          <Value name="Descontos concedidos" value={row.discount} />
          <Value name="Líquido financeiro" value={row.net} strong />
        </dl>
        <dl className="fin-lines">
          <Value name="Recebido" value={row.received} />
          {c.kind !== "cancelled" && <Value name="Em aberto" value={row.remaining} strong />}
        </dl>
      </div>
      <details className="fin-composition" open={!c.installments.length}>
        <summary>
          <FileText />
          <span>
            Composição da venda
            {extra != null && extra > 0 && extra === applied && (
              <small className="block font-normal text-muted-foreground">
                Inclui {brl(extra)} em taxas e despesas{c.fees?.ppci ? " com PPCI" : ""}
              </small>
            )}
          </span>
          <ChevronDown />
        </summary>
        <dl className="fin-lines">
          {c.spaceCents != null && <Value name="Valor dos espaços" value={c.spaceCents} />}
          {components.map(([key, value]) => (
            <Value key={key} name={feeNames[key] ?? key} value={value} />
          ))}
          {termsIncluded &&
            terms.map((f) => (
              <Value
                key={f.fee_key}
                name={feeNames[f.fee_key] ?? f.fee_key}
                value={f.amount_cents}
              />
            ))}
          {!termsIncluded && extra != null && extra !== applied && (
            <Value name="Diferença a discriminar" value={extra - applied} />
          )}
          <Value name="Total bruto" value={c.grossCents} strong />
        </dl>
        {!!terms.length && !termsIncluded && (
          <p className="fin-note">
            Termos a conciliar com o total. Sem nova cobrança.{" "}
            {terms
              .map((f) => `${feeNames[f.fee_key] ?? f.fee_key} · ${brl(f.amount_cents)}`)
              .join(" / ")}
          </p>
        )}
        {c.condition && <p>Condição registrada · {c.condition}</p>}
        {c.scheduleEvidence && <p>Cronograma · {c.scheduleEvidence}</p>}
        {contracts.read && (
          <RelatedLink type="contract" id={c.id}>
            Abrir contrato
          </RelatedLink>
        )}
      </details>
      <div className="fin-label">
        <h3>Parcelas</h3>
        <span>
          {row.paidCount} de {c.installments.length} pagas
        </span>
      </div>
      {c.rule === "full_installment_2027_v1" ? (
        <p className="fin-note">
          A quitação até o vencimento dá 10% de desconto sobre a parcela inteira, incluindo taxas e
          PPCI.
        </p>
      ) : (
        c.rule !== "outside" && (
          <p className="fin-note">Condição comercial existente. Descontos não se acumulam.</p>
        )
      )}
      {!c.installments.length ? (
        <>
          <p>Esta venda ainda não tem vencimentos lançados.</p>
          {canWrite && c.kind === "sale" && <Schedule c={c} today={today} />}
        </>
      ) : (
        <Installments row={row} today={today} canWrite={canWrite} />
      )}
    </div>
  );
}
