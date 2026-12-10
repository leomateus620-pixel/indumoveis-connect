import { describe, expect, it } from "vitest";
import {
  checkNfeXml,
  overflowMessage,
  planBatch,
  runBatch,
  validateSaleFile,
} from "./sale-documents";
import {
  NOT_FOUND,
  crossCheck,
  displayValue,
  isValidCnpj,
  normalizeFields,
  parseMoneyCents,
} from "./document-summary";
import { parseNfeXml } from "./nfe-xml";

const pdf = (name = "a.pdf") =>
  new File([new TextEncoder().encode("%PDF-1.7 x")], name, { type: "application/pdf" });

describe("limite de 10 anexos por tipo", () => {
  it("aceita até completar 10 e bloqueia o 11º (contrato)", () => {
    const r = planBatch(8, ["a", "b", "c"]);
    expect(r.accepted).toEqual(["a", "b"]);
    expect(r.overflow).toEqual(["c"]);
  });
  it("com 10 notas fiscais nenhuma nova entra", () => {
    const r = planBatch(10, ["nf"]);
    expect(r.accepted).toEqual([]);
    expect(overflowMessage(r.free, 1)).toMatch(/Limite de 10/);
  });
});

describe("envio em lote", () => {
  it("falha parcial mantém os enviados e lista os que falharam", async () => {
    const r = await runBatch([1, 2, 3], async (n) => {
      if (n === 2) throw new Error("rede");
    });
    expect(r.ok).toEqual([1, 3]);
    expect(r.failed).toEqual([{ item: 2, error: "rede" }]);
  });
});

describe("validação de conteúdo", () => {
  it("contrato só PDF com assinatura real", async () => {
    expect(await validateSaleFile(pdf(), "contrato")).toBeNull();
    expect(await validateSaleFile(new File(["oi"], "x.pdf"), "contrato")).toMatch(/PDF válido/);
    expect(await validateSaleFile(new File(["\x89PNG"], "x.png"), "contrato")).toMatch(/Formato/);
  });
  it("NF aceita XML de NF-e e recusa entidades", async () => {
    const ok =
      '<?xml version="1.0"?><nfeProc><NFe><infNFe Id="NFe1"><ide><nNF>12</nNF></ide></infNFe></NFe></nfeProc>';
    expect(checkNfeXml(ok)).toBeNull();
    expect(
      checkNfeXml('<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><infNFe>&a;</infNFe>'),
    ).toMatch(/entidade/);
    expect(checkNfeXml("<infNFe><a></infNFe>")).toMatch(/malformado/);
  });
});

describe("resumo do documento", () => {
  it("campo ausente aparece como Não encontrado", () => {
    const f = normalizeFields("contrato", {
      numero: { value: "31/2027", source: "Contrato nº 31/2027", page: 1, confidence: "alta" },
    });
    expect(displayValue(f["vigencia"])).toBe(NOT_FOUND);
    expect(f["numero"]?.value).toBe("31/2027");
  });
  it("CNPJ com dígito errado perde confiança", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    const f = normalizeFields("contrato", {
      documento: { value: "11.222.333/0001-82", source: "x", page: 1, confidence: "alta" },
    });
    expect(f["documento"]?.confidence).toBe("baixa");
  });
  it("conferência cruzada só gera avisos, inclusive cadastro sem CNPJ", () => {
    const f = normalizeFields("contrato", {
      documento: { value: "11.222.333/0001-81", source: "x", page: 1, confidence: "alta" },
      valor_total: { value: "R$ 1.000,00", source: "x", page: 1, confidence: "alta" },
    });
    expect(parseMoneyCents("R$ 1.000,00")).toBe(100000);
    const w = crossCheck("contrato", f, {
      companyTaxId: null,
      totalCents: 90000,
      companyName: "Imobiliária Santa Rosa",
    });
    expect(w.some((x) => /não tem CNPJ/.test(x))).toBe(true);
    expect(w.some((x) => /valor total/.test(x))).toBe(true);
  });
  it("XML de NF-e lido sem IA", () => {
    const r = parseNfeXml(
      '<nfeProc><NFe><infNFe Id="NFe35200811222333000181550010000000121000000123"><ide><nNF>12</nNF><serie>1</serie><dhEmi>2027-03-01T10:00:00-03:00</dhEmi></ide><emit><CNPJ>11222333000181</CNPJ><xNome>A &amp; B</xNome></emit><total><ICMSTot><vNF>150.00</vNF></ICMSTot></total></infNFe></NFe></nfeProc>',
    );
    expect(r.error).toBeNull();
    expect(r.fields["emitente_nome"]?.value).toBe("A & B");
    expect(r.fields["valor_total"]?.value).toBe("R$ 150,00");
    expect(r.fields["destinatario_nome"]?.value).toBeNull();
  });
});
