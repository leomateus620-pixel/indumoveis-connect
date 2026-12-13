import { describe, expect, it } from "vitest";
import type { CommercialLot, CommercialSale } from "@/lib/commercial";
import { presentUnit, groupCodes, mapUnitNote, orderUnits } from "./unit-summary";
import { ENTITIES } from "./data/territory";
const unit = (code: string, dealId = "sale", key = "same"): CommercialLot => ({
  id: "space" + code,
  code,
  segmentKey: "p3",
  environmentId: code,
  geometryId: null,
  status: "vendido",
  areaM2: 5,
  areaPending: false,
  pricingState: "priced",
  cornerState: null,
  grossCents: 132500,
  tariffCents: 26500,
  saleGroupKey: key,
  deal: { id: dealId, status: "contratada", companyName: "Oficina", spacePriceCents: 121000 },
});
const members = ["90", "91", "88", "89"].map((code) => unit(code));
const sale: CommercialSale = {
  id: "sale",
  companyName: "Oficina",
  companyId: "co",
  contractId: "ct",
  contractNumber: "934/2027",
  documentState: "pending_document",
  origin: "historical",
  lots: members,
  areaM2: 20,
  spaceCents: 484000,
  feesCents: 57000,
  contractCents: 541000,
  originalCents: 530000,
};
describe("ficha comercial por unidade", () => {
  it("adapta a nomenclatura das notas sem alterar o levantamento", () => {
    const eight = ENTITIES.find((e) => e.id === "indumoveis:pavilion:8")!;
    const terms = { p8: { singular: "Ilha", plural: "Ilhas", article: "a" } } as const;
    expect(mapUnitNote(eight.notes, terms, "p8")).toContain("as sete ilhas documentadas");
    expect(mapUnitNote(eight.notes, {}, "p8")).toContain("os sete módulos documentados");
    expect(eight.notes).toContain("os sete lotes documentados");
  });
  it("separa preço individual, conjunto e total sem somar taxas novamente", () => {
    const view = presentUnit(members[0], [...members, unit("92", "another", "other")], sale);
    expect(view.kind).toBe("sold");
    if (view.kind !== "sold") return;
    expect(view.local.map((l) => l.code)).toEqual(["88", "89", "90", "91"]);
    expect(view.groupArea).toBe(20);
    expect(view.contractCents).toBe(541000);
    expect(view.lot.deal?.spacePriceCents).toBe(121000);
    expect(view.lot.grossCents).toBe(132500);
  });
  it("recusa resposta anterior ou sem vínculo e mantém preço zero sem usar o controle", () => {
    const view = presentUnit(members[0], members, { ...sale, id: "other" });
    expect(view).toMatchObject({ kind: "sold", sale: undefined, contractCents: undefined });
    expect(presentUnit(members[0], members, { ...sale, lots: [members[1]] })).toMatchObject({
      sale: undefined,
    });
    expect(
      presentUnit(
        { ...members[0], status: "disponivel", grossCents: 0, referenceCents: 408600 },
        [],
        sale,
      ),
    ).toMatchObject({ kind: "available", price: 0 });
    expect(presentUnit({ ...members[0], status: "reservado" }, members, sale).kind).toBe(
      "operational",
    );
  });
  it("não infere acesso pelo agrupamento opaco e não soma área parcial", () => {
    const redacted = members.map((l) => ({ ...l, deal: undefined }));
    expect(presentUnit(redacted[0], redacted, sale)).toMatchObject({
      kind: "sold",
      sale: undefined,
      company: undefined,
      contractCents: undefined,
    });
    expect(presentUnit(members[0], [members[0], { ...members[1], areaM2: null }])).toMatchObject({
      groupArea: null,
    });
  });
  it("separa grupos mistos mesmo com código repetido e conserva lacunas e zeros", () => {
    const codes = ["07", "01", "05", "03", "03", "04"].map((code) => ({
      ...unit(code),
      segmentKey: "p8" as const,
    }));
    expect(groupCodes(codes)).toBe("01 · 03–05 · 07");
    expect(orderUnits([...codes, { ...unit("01"), segmentKey: "p12", id: "12-01" }])).toHaveLength(
      6,
    );
    const other = { ...members[0], segmentKey: "p12" as const, id: "12-90" };
    const mix = presentUnit(members[0], members, {
      ...sale,
      areaM2: 25,
      lots: [other, ...members],
    });
    expect(mix).toMatchObject({ kind: "sold", groupArea: 25, mixed: true });
  });
});
