import type { GuidedSaleFee, GuidedSaleFeeOption, GuidedSaleOverrides } from "@/lib/guided-sales";
import {
  hasOfficialSpacePrice,
  type CommercialLot,
  type CommercialOption,
} from "@/lib/commercial";
import { fileExt, validateDocFile } from "@/lib/documents";
import { errMsg } from "@/lib/format";

export const paymentMethods = {
  pix: "Pix",
  boleto: "Boleto",
  cartao: "Cartão",
  transferencia: "Transferência",
  dinheiro: "Dinheiro",
  outro: "Outro",
} as const;
export const discountLabels = {
  cash_full: "Pagamento à vista",
  installments_on_time: "Pontualidade",
  eligible_member: "Associação elegível",
} as const;
export const feeNames = {
  internal_cleaning: "Administração e limpeza interna",
  external_cleaning: "Administração e limpeza externa",
  external_ppci: "PPCI externo",
  provisional_license: "Alvará provisório",
} as const;

export type PriceField = { amount: string; reason: string };
export type PriceFields = Record<string, PriceField>;

export function readPositiveCents(value: string): number | null {
  const normalized = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(normalized)) return null;
  const [whole, decimal = ""] = normalized.replaceAll(".", "").split(",");
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 999_999_999_999 ? cents : null;
}

export function priceChoices(lot: CommercialLot): CommercialOption[] {
  if (lot.saleBlock) return [];
  const official = hasOfficialSpacePrice(lot);
  const policy =
    lot.grossCents != null &&
    (official || !(lot.cornerState === "corner" && lot.cornerReviewed === false))
      ? [
          {
            id: "policy",
            label: official
              ? "Preço oficial do espaço"
              : "Política " + (lot.policyVersion ?? "do cadastro"),
            source:
              (official ? lot.priceSource?.name : null) ?? lot.policySource ?? "Cadastro comercial",
            amountCents: lot.grossCents,
          },
        ]
      : [];
  return [...policy, ...(lot.priceOptions ?? [])];
}
export function agreedPrices(
  lots: readonly CommercialLot[],
  fields: PriceFields,
  selected: Record<string, string> = {},
) {
  const overrides: GuidedSaleOverrides = {};
  let agreedCents = 0;
  for (const lot of lots) {
    if (
      lot.saleBlock ||
      (!hasOfficialSpacePrice(lot) &&
        lot.cornerState === "corner" &&
        lot.cornerReviewed === false) ||
      (lot.grossCents == null && (lot.segmentKey === "external" || lot.segmentKey === "automobile"))
    ) {
      return {
        overrides,
        agreedCents: null,
        issue: "A unidade " + lot.code + " aguarda tabela autorizada.",
      };
    }
    const field = fields[lot.id];
    const options = priceChoices(lot);
    const choice = lot.priceOptions?.length
      ? options.find((o) => o.id === selected[lot.id])
      : options[0];
    if (lot.priceOptions?.length && !choice)
      return {
        overrides,
        agreedCents: null,
        issue: "Escolha a versão de preço da unidade " + lot.code + ".",
      };
    const selection = choice && lot.priceOptions?.length ? { choiceId: choice.id } : {};
    if (!field && choice) {
      if (selection.choiceId) overrides[lot.id] = selection;
      agreedCents += choice.amountCents;
      continue;
    }
    const amountCents = readPositiveCents(field?.amount ?? "");
    const reason = field?.reason.trim() ?? "";
    if (!amountCents || !reason) {
      return {
        overrides,
        agreedCents: null,
        issue: `Informe o valor positivo e o motivo para a unidade ${lot.code}.`,
      };
    }
    overrides[lot.id] = { ...selection, amountCents, reason };
    agreedCents += amountCents;
  }
  return { overrides, agreedCents, issue: null };
}

/** Taxas oficiais aplicáveis por escopo quando o servidor ainda não informou os valores. */
export function feeKeysFor(external: boolean): Array<keyof typeof feeNames> {
  return external
    ? ["external_cleaning", "external_ppci", "provisional_license"]
    : ["internal_cleaning", "provisional_license"];
}

/**
 * Espelho de exibição do cálculo do servidor: encargos entram uma vez por contrato,
 * nunca por unidade, e ficam fora do valor do espaço. `totalCents` é nulo quando
 * falta o valor oficial de alguma taxa marcada.
 */
export function saleCharges(
  spaceCents: number | null,
  feeKeys: readonly string[] | undefined,
  options: readonly GuidedSaleFeeOption[] | undefined,
) {
  const keys = [...new Set(feeKeys ?? [])];
  const fees: GuidedSaleFee[] = [];
  let known = true;
  for (const key of keys) {
    const option = options?.find((item) => item.key === key);
    if (option) fees.push({ key, label: option.label, amountCents: option.amountCents });
    else known = false;
  }
  const feesTotalCents = fees.reduce((total, fee) => total + fee.amountCents, 0);
  return {
    spaceCents,
    fees,
    feesTotalCents: known ? feesTotalCents : null,
    totalCents: spaceCents != null && known ? spaceCents + feesTotalCents : null,
  };
}

export function civilToday(timezone = "America/Sao_Paulo") {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: timezone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts();
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function isUncertainSaleError(error: unknown) {
  const code =
    typeof error === "object" && error && "code" in error ? String(error.code ?? "") : "";
  return (
    code === "" ||
    ["500", "502", "503", "504", "PGRST000", "PGRST001", "PGRST002"].includes(code) ||
    /^08/.test(code)
  );
}

export function validSaleFile(file: File | null) {
  return !!file && !validateDocFile(file) && fileExt(file.name) === "pdf";
}

export function saleError(error: unknown) {
  const message = errMsg(error);
  if (/lote.*não está mais disponível|espaço já vinculado/i.test(message))
    return `${message} Volte ao mapa para revisar as unidades selecionadas.`;
  if (/quote|cota[çc][ãa]o|cotados|fingerprint|TOTAL_MISMATCH/i.test(message))
    return "Os valores ou as condições mudaram. Volte para Pagamento e gere uma nova revisão.";
  if (
    /tax_id|cpf.*cadastrad|cnpj.*cadastrad|documento.*cadastrad|companies_document/i.test(message)
  )
    return "Já existe um cadastro com este CPF ou CNPJ. Procure a empresa na lista de cadastros.";
  return message;
}
