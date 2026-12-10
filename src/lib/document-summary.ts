// Regras puras do "Resumo do documento": campos, validações por código e conferência cruzada.
// Nada aqui inventa valores: campo sem evidência vira "Não encontrado no documento".
import { z } from "zod";

export const NOT_FOUND = "Não encontrado no documento";
export type SummaryKind = "contrato" | "nota_fiscal";
export type Confidence = "alta" | "media" | "baixa";
export type SummaryField = {
  value: string | null;
  source: string | null;
  page: number | null;
  confidence: Confidence;
  note?: string;
};
export type SummaryStatus = "fila" | "lendo" | "pronto" | "falhou" | "ilegivel";
export const SUMMARY_STATUS_LABEL: Record<SummaryStatus, string> = {
  fila: "Na fila",
  lendo: "Lendo",
  pronto: "Pronto",
  falhou: "Falhou",
  ilegivel: "Não foi possível ler",
};

export const CONTRACT_FIELDS = [
  ["tipo", "Tipo de documento"],
  ["empresa", "Empresa / razão social"],
  ["documento", "CNPJ / CPF"],
  ["numero", "Número do contrato"],
  ["valor_total", "Valor total"],
  ["data_assinatura", "Data de assinatura"],
  ["vigencia", "Vigência"],
  ["vencimentos", "Vencimentos e parcelas"],
  ["unidades", "Unidades contratadas"],
  ["partes", "Partes e assinantes"],
  ["objeto", "Objeto"],
] as const;
export const INVOICE_FIELDS = [
  ["tipo", "Tipo de documento"],
  ["numero", "Número"],
  ["serie", "Série"],
  ["chave_acesso", "Chave de acesso"],
  ["data_emissao", "Data de emissão"],
  ["emitente_nome", "Emitente"],
  ["emitente_cnpj", "CNPJ do emitente"],
  ["destinatario_nome", "Destinatário"],
  ["destinatario_cnpj", "CNPJ / CPF do destinatário"],
  ["valor_total", "Valor total"],
  ["impostos", "Impostos principais"],
  ["itens", "Itens / descrição"],
  ["vencimento", "Vencimento"],
  ["forma_pagamento", "Forma de pagamento"],
] as const;
export function fieldsFor(kind: SummaryKind) {
  return kind === "contrato" ? CONTRACT_FIELDS : INVOICE_FIELDS;
}
const MONEY_KEYS = new Set(["valor_total"]);
const DATE_KEYS = new Set(["data_assinatura", "data_emissao", "vencimento"]);
const TAX_KEYS = new Set(["documento", "emitente_cnpj", "destinatario_cnpj"]);

// ---------- Saída do modelo (estrita) ----------
const fieldSchema = z.object({
  value: z.string().nullable(),
  source: z.string().nullable(),
  page: z.number().int().nullable(),
  confidence: z.enum(["alta", "media", "baixa"]),
});
export function aiOutputSchema(kind: SummaryKind) {
  const shape: Record<string, typeof fieldSchema> = {};
  for (const [k] of fieldsFor(kind)) shape[k] = fieldSchema;
  return z.object({
    legivel: z.boolean(),
    motivo: z.string().nullable(),
    fields: z.object(shape),
  });
}
/** JSON Schema estrito equivalente, para `text.format` do modelo. */
export function aiJsonSchema(kind: SummaryKind) {
  const field = {
    type: "object",
    additionalProperties: false,
    required: ["value", "source", "page", "confidence"],
    properties: {
      value: { type: ["string", "null"] },
      source: { type: ["string", "null"] },
      page: { type: ["integer", "null"] },
      confidence: { type: "string", enum: ["alta", "media", "baixa"] },
    },
  };
  const keys = fieldsFor(kind).map(([k]) => k);
  return {
    type: "object",
    additionalProperties: false,
    required: ["legivel", "motivo", "fields"],
    properties: {
      legivel: { type: "boolean" },
      motivo: { type: ["string", "null"] },
      fields: {
        type: "object",
        additionalProperties: false,
        required: keys,
        properties: Object.fromEntries(keys.map((k) => [k, field])),
      },
    },
  };
}

// ---------- Validações por código ----------
export const onlyDigits = (s: string) => s.replace(/\D/g, "");
export function isValidCnpj(input: string) {
  const d = onlyDigits(input);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (len: number) => {
    const w =
      len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = w.reduce((acc, wi, i) => acc + Number(d[i] ?? 0) * wi, 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}
export function isValidCpf(input: string) {
  const d = onlyDigits(input);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i] ?? 0) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}
export function isValidTaxId(s: string) {
  const d = onlyDigits(s);
  return d.length === 14 ? isValidCnpj(d) : d.length === 11 ? isValidCpf(d) : false;
}
/** "R$ 1.234,56" / "1234.56" → centavos; null quando não é um valor. */
export function parseMoneyCents(s: string): number | null {
  const m = /-?\d[\d.,\s]*/.exec(s.replace(/R\$\s?/i, ""));
  if (!m) return null;
  let t = m[0].replace(/\s/g, "");
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else if (/\.\d{1,2}$/.test(t)) t = t.replace(/,/g, "");
  else t = t.replace(/[.,]/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
/** Datas dd/mm/aaaa ou aaaa-mm-dd que existem de fato no calendário. */
export function parseDate(s: string): string | null {
  let y: number, mo: number, d: number;
  const br = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (br) [d, mo, y] = [Number(br[1]), Number(br[2]), Number(br[3])];
  else if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d)
    return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
export function isValidNfeKey(s: string) {
  const d = onlyDigits(s);
  if (d.length !== 44) return false;
  let w = 2;
  let sum = 0;
  for (let i = 42; i >= 0; i--) {
    sum += Number(d[i]) * w;
    w = w === 9 ? 2 : w + 1;
  }
  const r = sum % 11;
  const dv = r < 2 ? 0 : 11 - r;
  return dv === Number(d[43]);
}

const empty = (): SummaryField => ({ value: null, source: null, page: null, confidence: "baixa" });

/** Normaliza a saída: confere valores, datas e documentos; o que não confere perde confiança. */
export function normalizeFields(
  kind: SummaryKind,
  raw: Record<string, Partial<SummaryField> | undefined>,
): Record<string, SummaryField> {
  const out: Record<string, SummaryField> = {};
  for (const [key] of fieldsFor(kind)) {
    const r = raw[key];
    const value = typeof r?.value === "string" && r.value.trim() ? r.value.trim() : null;
    const f: SummaryField = value
      ? {
          value,
          source:
            typeof r?.source === "string" && r.source.trim() ? r.source.trim().slice(0, 300) : null,
          page:
            typeof r?.page === "number" && Number.isInteger(r.page) && r.page > 0 ? r.page : null,
          confidence:
            r?.confidence === "alta" || r?.confidence === "media" ? r.confidence : "baixa",
        }
      : empty();
    if (f.value && !f.source) {
      f.confidence = "baixa";
      f.note = "Sem trecho de origem — confira no documento.";
    }
    if (f.value && MONEY_KEYS.has(key) && parseMoneyCents(f.value) === null) {
      f.confidence = "baixa";
      f.note = "Valor não reconhecido.";
    }
    if (f.value && DATE_KEYS.has(key) && parseDate(f.value) === null) {
      f.confidence = "baixa";
      f.note = "Data inválida ou não reconhecida.";
    }
    if (f.value && TAX_KEYS.has(key) && !isValidTaxId(f.value)) {
      f.confidence = "baixa";
      f.note = "Dígito verificador não confere.";
    }
    if (f.value && key === "chave_acesso" && !isValidNfeKey(f.value)) {
      f.confidence = "baixa";
      f.note = "Chave de acesso inválida.";
    }
    out[key] = f;
  }
  return out;
}
export function displayValue(f: SummaryField | undefined) {
  return f?.value ?? NOT_FOUND;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(ltda|me|epp|eireli|s\/?a|sa)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Conferência cruzada com o cadastro: só avisos, nunca altera dados. */
export function crossCheck(
  kind: SummaryKind,
  fields: Record<string, SummaryField>,
  ref: { companyName?: string | null; companyTaxId?: string | null; totalCents?: number | null },
): string[] {
  const w: string[] = [];
  const docTax =
    kind === "contrato" ? fields["documento"]?.value : fields["destinatario_cnpj"]?.value;
  const docName =
    kind === "contrato" ? fields["empresa"]?.value : fields["destinatario_nome"]?.value;
  if (docTax) {
    if (!ref.companyTaxId)
      w.push("A empresa do contrato não tem CNPJ/CPF no cadastro; não foi possível comparar.");
    else if (onlyDigits(docTax) !== onlyDigits(ref.companyTaxId))
      w.push(`CNPJ/CPF do documento (${docTax}) difere do cadastro (${ref.companyTaxId}).`);
  }
  const value = fields["valor_total"]?.value;
  const cents = value ? parseMoneyCents(value) : null;
  if (cents !== null && ref.totalCents != null && cents !== ref.totalCents)
    w.push("O valor total do documento difere do valor do contrato no sistema.");
  if (docName && ref.companyName) {
    const a = norm(docName);
    const b = norm(ref.companyName);
    if (a && b && !a.includes(b) && !b.includes(a))
      w.push(
        `A empresa do documento (${docName}) parece diferente da empresa do contrato (${ref.companyName}).`,
      );
  }
  return w;
}

// "Lendo" gravado há mais que isto é tratado como leitura interrompida (servidor caiu no meio).
export const STALE_READING_MS = 3 * 60 * 1000;
export function isStaleReading(
  s: { status: SummaryStatus; updated_at: string | null } | null | undefined,
  now = Date.now(),
) {
  if (!s || s.status !== "lendo") return false;
  const t = s.updated_at ? Date.parse(s.updated_at) : NaN;
  return !Number.isFinite(t) || now - t >= STALE_READING_MS;
}
/** Chamada automática (force=false) pula a leitura só quando nada mudou e não há leitura parada. */
export function shouldSkipRead(
  prev: { status: SummaryStatus; source_hash: string | null; updated_at: string | null } | null,
  hash: string,
  force: boolean,
  now = Date.now(),
) {
  if (force || !prev || prev.source_hash !== hash) return false;
  if (prev.status === "pronto" || prev.status === "ilegivel") return true;
  return prev.status === "lendo" && !isStaleReading(prev, now);
}
/** Fila simples: no máximo `max` tarefas ao mesmo tempo. */
export function createLimiter(max: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async function limit<T>(task: () => Promise<T>): Promise<T> {
    if (active >= max) await new Promise<void>((r) => waiting.push(r));
    active++;
    try {
      return await task();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}
