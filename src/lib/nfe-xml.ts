// Leitura de XML de NF-e sem parser de DOM: nunca processa DTD, entidades externas ou XInclude.
import { checkNfeXml } from "./sale-documents";
import type { SummaryField } from "./document-summary";

const BASIC: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, k: string) => BASIC[k] ?? "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .trim();
}
function block(xml: string, tag: string) {
  const m = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`).exec(xml);
  return m?.[1] ?? null;
}
function text(xml: string | null, tag: string) {
  if (!xml) return null;
  const v = block(xml, tag);
  return v === null ? null : decode(v);
}
function field(value: string | null, tag: string): SummaryField {
  return value
    ? { value, source: `<${tag}>`, page: null, confidence: "alta" }
    : { value: null, source: null, page: null, confidence: "baixa" };
}
const money = (v: string | null) =>
  v && /^\d+(\.\d+)?$/.test(v)
    ? "R$ " +
      Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : v;

export function parseNfeXml(xml: string): {
  fields: Record<string, SummaryField>;
  error: string | null;
} {
  const issue = checkNfeXml(xml);
  if (issue) return { fields: {}, error: issue };
  const inf = block(xml, "infNFe") ?? "";
  const idAttr = /<(?:\w+:)?infNFe[^>]*\sId="NFe(\d{44})"/.exec(xml)?.[1] ?? text(xml, "chNFe");
  const ide = block(inf, "ide");
  const emit = block(inf, "emit");
  const dest = block(inf, "dest");
  const tot = block(inf, "ICMSTot");
  const pag = block(inf, "pag");
  const cob = block(inf, "cob");
  const items = [...inf.matchAll(/<(?:\w+:)?xProd>([\s\S]*?)<\/(?:\w+:)?xProd>/g)]
    .map((m) => decode(m[1] ?? ""))
    .slice(0, 8);
  const emission = text(ide, "dhEmi") ?? text(ide, "dEmi");
  const taxes = [
    ["ICMS", text(tot, "vICMS")],
    ["IPI", text(tot, "vIPI")],
    ["PIS", text(tot, "vPIS")],
    ["COFINS", text(tot, "vCOFINS")],
  ]
    .filter(([, v]) => v && Number(v) > 0)
    .map(([k, v]) => `${k} ${money(v ?? null)}`)
    .join(" · ");
  const tPag: Record<string, string> = {
    "01": "Dinheiro",
    "02": "Cheque",
    "03": "Cartão de crédito",
    "04": "Cartão de débito",
    "05": "Crédito loja",
    "15": "Boleto",
    "16": "Depósito",
    "17": "PIX",
    "90": "Sem pagamento",
    "99": "Outros",
  };
  const tp = text(pag, "tPag");
  const destTax = text(dest, "CNPJ") ?? text(dest, "CPF");
  const due = text(cob, "dVenc");
  return {
    error: null,
    fields: {
      tipo: field(text(ide, "mod") === "65" ? "NFC-e (XML)" : "NF-e (XML)", "mod"),
      numero: field(text(ide, "nNF"), "nNF"),
      serie: field(text(ide, "serie"), "serie"),
      chave_acesso: field(idAttr, "infNFe Id"),
      data_emissao: field(emission ? emission.slice(0, 10) : null, "dhEmi"),
      emitente_nome: field(text(emit, "xNome"), "emit/xNome"),
      emitente_cnpj: field(text(emit, "CNPJ") ?? text(emit, "CPF"), "emit/CNPJ"),
      destinatario_nome: field(text(dest, "xNome"), "dest/xNome"),
      destinatario_cnpj: field(destTax, "dest/CNPJ"),
      valor_total: field(money(text(tot, "vNF")), "ICMSTot/vNF"),
      impostos: field(taxes || null, "ICMSTot"),
      itens: field(items.length ? items.join("; ") : null, "det/prod/xProd"),
      vencimento: field(due, "cob/dup/dVenc"),
      forma_pagamento: field(tp ? (tPag[tp] ?? `Código ${tp}`) : null, "pag/tPag"),
    },
  };
}
