import { Check, FileText, UploadCloud, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fileExt, fmtBytes, validateDocFile } from "@/lib/documents";
import { brl, fmtDate } from "@/lib/format";
import type {
  GuidedSaleFee,
  GuidedSaleFeeOption,
  GuidedSalePayment,
  GuidedSaleQuote,
} from "@/lib/guided-sales";
import {
  readPositiveCents,
  discountLabels,
  feeKeysFor,
  feeNames,
  paymentMethods,
} from "./sale-form";

export function SaleField({
  label,
  children,
  help,
  wide,
}: {
  label: string;
  children: ReactNode;
  help?: string;
  wide?: boolean;
}) {
  return (
    <label className={`guided-field${wide ? " guided-field-wide" : ""}`}>
      <span>{label}</span>
      {children}
      {help && <small>{help}</small>}
    </label>
  );
}

export function SalePaymentFields({
  payment,
  minDate,
  maxDate,
  maxInstallments = 18,
  external,
  allowApplication = false,
  feeOptions,
  onChange,
}: {
  payment: GuidedSalePayment;
  minDate?: string;
  maxDate?: string;
  maxInstallments?: number;
  external: boolean;
  allowApplication?: boolean;
  /** Taxas oficiais do escopo com valor, vindas do servidor. Sem elas, só os nomes são exibidos. */
  feeOptions?: GuidedSaleFeeOption[];
  onChange(next: GuidedSalePayment): void;
}) {
  const update = (patch: Partial<GuidedSalePayment>) =>
    onChange({
      ...payment,
      ...("discountModality" in patch
        ? { appliedBaseCents: undefined, applicationEvidence: undefined }
        : {}),
      ...patch,
    });
  const fees: Array<{ key: string; label: string; amountCents?: number; condition?: string }> =
    feeOptions?.length
      ? feeOptions
      : feeKeysFor(external).map((key) => ({ key, label: feeNames[key] }));
  return (
    <>
      <div className="guided-fields">
        <SaleField label="Forma de pagamento *">
          <select
            required
            value={payment.method}
            onChange={(event) => {
              const method = event.target.value as GuidedSalePayment["method"];
              const resetDiscount =
                payment.discountModality === "installments_on_time" &&
                method !== "cartao" &&
                method !== "boleto";
              update({
                method,
                ...(resetDiscount
                  ? { discountModality: undefined, discountEvidence: undefined }
                  : {}),
              });
            }}
          >
            {Object.entries(paymentMethods).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </SaleField>
        <SaleField label="Condição *">
          <select
            required
            value={payment.mode}
            onChange={(event) => {
              const mode = event.target.value as GuidedSalePayment["mode"];
              update({
                mode,
                installmentCount: mode === "a_vista" ? 1 : 2,
                discountModality: undefined,
                discountEvidence: undefined,
              });
            }}
          >
            <option value="a_vista">À vista</option>
            <option value="parcelado" disabled={maxInstallments < 2}>
              Parcelado mensal
            </option>
          </select>
        </SaleField>
        <SaleField
          label={payment.mode === "a_vista" ? "Vencimento *" : "Primeiro vencimento *"}
          help={maxDate ? `Prazo final em ${fmtDate(maxDate)}` : undefined}
        >
          <Input
            required
            type="date"
            min={minDate}
            max={maxDate}
            value={payment.firstDueOn}
            onChange={(e) => update({ firstDueOn: e.target.value })}
          />
        </SaleField>
        {payment.mode === "parcelado" && (
          <SaleField label="Parcelas *" help={`Até ${maxInstallments} parcelas mensais`}>
            <Input
              required
              type="number"
              min={2}
              max={maxInstallments}
              value={payment.installmentCount || ""}
              onChange={(event) => update({ installmentCount: Number(event.target.value) })}
            />
          </SaleField>
        )}
        <SaleField
          wide
          label={
            payment.method === "outro"
              ? "Informe a forma de pagamento *"
              : "Observação sobre o pagamento"
          }
        >
          <Input
            required={payment.method === "outro"}
            value={payment.note ?? ""}
            maxLength={800}
            onChange={(event) => update({ note: event.target.value })}
          />
        </SaleField>
      </div>
      <fieldset className="guided-fees">
        <legend>Taxas e encargos</legend>
        <p>
          Marque as taxas oficiais cobradas neste contrato. Cada uma entra uma única vez, somada ao
          total e às parcelas, sem alterar o valor do espaço.
        </p>
        <ul>
          {fees.map((fee) => (
            <li key={fee.key}>
              <label>
                <input
                  type="checkbox"
                  checked={payment.feeKeys?.includes(fee.key) ?? false}
                  onChange={(event) => {
                    const feeKeys = event.target.checked
                      ? [...(payment.feeKeys ?? []).filter((key) => key !== fee.key), fee.key]
                      : (payment.feeKeys ?? []).filter((key) => key !== fee.key);
                    update({
                      feeKeys,
                      ...(feeKeys.length ? {} : { feeEvidence: undefined }),
                    });
                  }}
                />
                <span>
                  {fee.label}
                  {fee.condition && <small>{fee.condition}</small>}
                </span>
                {fee.amountCents != null && <strong>{brl(fee.amountCents)}</strong>}
              </label>
            </li>
          ))}
        </ul>
        {Boolean(payment.feeKeys?.length) && (
          <SaleField
            wide
            label="Evidência das taxas *"
            help="Ex.: cláusula do contrato ou comunicado da política."
          >
            <Input
              required
              maxLength={800}
              value={payment.feeEvidence ?? ""}
              onChange={(event) => update({ feeEvidence: event.target.value })}
            />
          </SaleField>
        )}
      </fieldset>
      <details className="guided-disclosure" open={!!payment.discountModality}>
        <summary>Condição negociada ou desconto</summary>
        <p>
          Registre a condição acordada e a evidência. O valor do espaço permanece o informado nas
          unidades.
        </p>
        <div className="guided-fields">
          <SaleField wide label="Condição de desconto">
            <select
              value={payment.discountModality ?? ""}
              onChange={(event) =>
                update({
                  discountModality: (event.target.value ||
                    undefined) as GuidedSalePayment["discountModality"],
                  discountEvidence: undefined,
                })
              }
            >
              <option value="">Sem registro</option>
              {Object.entries(discountLabels).map(([key, label]) => (
                <option
                  key={key}
                  value={key}
                  disabled={
                    (key === "cash_full" && payment.mode !== "a_vista") ||
                    (key === "installments_on_time" &&
                      (payment.mode !== "parcelado" ||
                        !["boleto", "cartao"].includes(payment.method)))
                  }
                >
                  {label}
                </option>
              ))}
            </select>
          </SaleField>
          {payment.discountModality && (
            <SaleField wide label="Evidência da condição *">
              <Input
                required
                maxLength={800}
                value={payment.discountEvidence ?? ""}
                onChange={(event) => update({ discountEvidence: event.target.value })}
              />
            </SaleField>
          )}
          {payment.discountModality && external && allowApplication && (
            <>
              <label className="guided-field-wide">
                <input
                  type="checkbox"
                  checked={payment.applicationEvidence !== undefined}
                  onChange={(e) =>
                    update({
                      applicationEvidence: e.target.checked ? "" : undefined,
                      appliedBaseCents: undefined,
                    })
                  }
                />{" "}
                O benefício já foi aplicado aos valores informados
              </label>
              {payment.applicationEvidence !== undefined && (
                <>
                  <SaleField
                    label="Base anterior, sem taxas (R$)"
                    help="O total líquido permanece o informado."
                  >
                    <Input
                      required
                      inputMode="decimal"
                      pattern="[0-9]+(,[0-9]{1,2})?"
                      defaultValue={
                        payment.appliedBaseCents
                          ? (payment.appliedBaseCents / 100).toFixed(2).replace(".", ",")
                          : ""
                      }
                      onChange={(e) =>
                        update({ appliedBaseCents: readPositiveCents(e.target.value) ?? 0 })
                      }
                    />
                  </SaleField>
                  <SaleField label="Comprovação da aplicação ou cumprimento">
                    <Input
                      required
                      maxLength={800}
                      value={payment.applicationEvidence}
                      onChange={(e) => update({ applicationEvidence: e.target.value })}
                    />
                  </SaleField>
                </>
              )}
            </>
          )}
        </div>
      </details>
    </>
  );
}

/** Composição do pagamento: espaço, condição, encargos e total, sempre em linhas separadas. */
export function SaleCharges({
  spaceCents,
  condition,
  fees,
  feesTotalCents,
  totalCents,
}: {
  spaceCents: number | null;
  condition?: string | null;
  fees: readonly GuidedSaleFee[];
  feesTotalCents: number | null;
  totalCents: number | null;
}) {
  return (
    <dl className="guided-charges" aria-label="Composição do pagamento">
      <div>
        <dt>Valor do espaço</dt>
        <dd>{brl(spaceCents)}</dd>
      </div>
      {condition && (
        <div className="guided-charges-note">
          <dt>Condição negociada</dt>
          <dd>{condition}</dd>
        </div>
      )}
      <div>
        <dt>Taxas e encargos</dt>
        <dd>{fees.length ? brl(feesTotalCents) : "Nenhuma"}</dd>
      </div>
      {fees.map((fee) => (
        <div key={fee.key} className="guided-charges-item">
          <dt>{fee.label}</dt>
          <dd>{brl(fee.amountCents)}</dd>
        </div>
      ))}
      <div className="guided-charges-total">
        <dt>Total</dt>
        <dd>{brl(totalCents)}</dd>
      </div>
    </dl>
  );
}

export function SaleSchedule({ schedule }: { schedule: GuidedSaleQuote["schedule"] }) {
  if (!schedule.length) return null;
  return (
    <div className="guided-schedule">
      <table>
        <caption>Parcelas previstas</caption>
        <thead>
          <tr>
            <th scope="col">Parcela</th>
            <th scope="col">Vencimento</th>
            <th scope="col">Valor</th>
          </tr>
        </thead>
        <tbody>
          {schedule.map((row) => (
            <tr key={row.number}>
              <td>{row.number}</td>
              <td>{fmtDate(row.dueOn)}</td>
              <td>{brl(row.amountCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SaleContractFile({
  file,
  onChange,
  progress,
  disabled,
}: {
  file: File | null;
  onChange(file: File | null): void;
  progress?: number;
  disabled?: boolean;
}) {
  const error = file
    ? validateDocFile(file) || (fileExt(file.name) !== "pdf" ? "Escolha um contrato em PDF." : null)
    : null;
  return (
    <div className="guided-attachment">
      {file ? (
        <div className="guided-file-picked">
          <FileText aria-hidden="true" />
          <span>
            <strong>{file.name}</strong>
            <small>{fmtBytes(file.size)}</small>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remover PDF selecionado"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <label className="guided-file-label">
          <UploadCloud aria-hidden="true" />
          <span>
            <strong>Anexar contrato em PDF</strong>
            <small>Até 25 MB</small>
          </span>
          <input
            aria-label="Anexar contrato em PDF"
            type="file"
            accept=".pdf,application/pdf"
            disabled={disabled}
            onChange={(e) => onChange(e.target.files?.[0] ?? null)}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="guided-error">
          {error}
        </p>
      )}
      {progress != null && (
        <div className="guided-upload-progress" role="status">
          <Check aria-hidden="true" />
          {progress >= 100 ? "PDF enviado" : `Enviando PDF · ${progress}%`}
        </div>
      )}
    </div>
  );
}

export function SalePaymentConditions({ payment }: { payment: GuidedSalePayment }) {
  if (!payment.discountModality && !payment.feeKeys?.length && !payment.note) return null;
  return (
    <dl className="guided-payment-notes">
      {payment.discountModality && (
        <div>
          <dt>Condição de desconto</dt>
          <dd>{discountLabels[payment.discountModality]}</dd>
          <dd>{payment.discountEvidence}</dd>
        </div>
      )}
      {!!payment.feeKeys?.length && (
        <div>
          <dt>Taxas registradas</dt>
          <dd>
            {payment.feeKeys.map((key) => feeNames[key as keyof typeof feeNames] ?? key).join(", ")}
          </dd>
          <dd>{payment.feeEvidence}</dd>
        </div>
      )}
      {payment.note && (
        <div>
          <dt>Observação</dt>
          <dd>{payment.note}</dd>
        </div>
      )}
    </dl>
  );
}
