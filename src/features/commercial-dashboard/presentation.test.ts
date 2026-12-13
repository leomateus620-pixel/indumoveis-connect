import { describe, expect, it } from "vitest";
import type { CommercialLot, CommercialSaleSummary } from "@/lib/commercial";
import { selectLots, indexSales, selectSales, unitIssues } from "./presentation";

const unit = (code: string, price: number | null, id?: string): CommercialLot => ({
  id: code,
  segmentKey: "p8",
  environmentId: null,
  geometryId: null,
  code,
  areaM2: code === "01" ? null : 10,
  areaPending: true,
  pricingState: "no_tariff",
  cornerState: code === "01" ? "pending" : null,
  status: id ? "vendido" : "disponivel",
  grossCents: price,
  referenceCents: 200,
  deal: id ? { id, status: "contratada" } : null,
});
const lots = [unit("10", 0), unit("03", null, "A"), unit("01", null), unit("08", 123, "B")];
const sale = (id: string, ref: string, price: number): CommercialSaleSummary => ({
  id,
  companyName: id === "A" ? "Indústria local" : "Teste",
  contractNumber: ref,
  documentState: "pending_document",
  lotCount: 1,
  contractCents: price,
});
const indexed = () => indexSales([sale("A", "10/2027", 900), sale("B", "2/2027", 2100)], lots);

describe("recortes da Dashboard", () => {
  it("distingue valor zero, referência do controle, pendência e área ausente", () => {
    expect(unitIssues(lots, true)).toEqual({ metragem: 1, preco: 2, disponivel: 1, esquina: 1 });
    expect(selectLots(lots, { issue: "preco", financial: true }).map((l) => l.code)).toEqual([
      "01",
      "03",
    ]);
    expect(selectLots(lots, { issue: "disponivel", financial: true }).map((l) => l.code)).toEqual([
      "01",
    ]);
    expect(selectLots(lots, { status: "disponivel", financial: true }).map((l) => l.code)).toEqual([
      "01",
      "10",
    ]);
    expect(selectLots(lots, { financial: true, order: "preco" }).map((l) => l.code)).toEqual([
      "08",
      "10",
      "01",
      "03",
    ]);
  });
  it("não oferece busca indireta em valores ocultos", () => {
    expect(unitIssues(lots, false).preco).toBeUndefined();
    expect(selectLots(lots, { issue: "preco", financial: false })).toHaveLength(4);
    expect(selectLots(lots, { financial: false, order: "preco" }).map((l) => l.code)).toEqual([
      "01",
      "03",
      "08",
      "10",
    ]);
  });
  it("filtra nome sem acento, referência e código da mesma venda antes da paginação", () => {
    for (const q of ["industria", "10/2027", "03", "p8-03"])
      expect(selectSales(indexed(), { q })[0]?.sale.id).toBe("A");
    expect(selectSales(indexed(), { q: "01" })).toHaveLength(0);
    expect(selectSales(indexed(), {}).map((x) => x.sale.id)).toEqual(["B", "A"]);
    expect(selectSales(indexed(), { order: "menor" }).map((x) => x.sale.id)).toEqual(["A", "B"]);
  });
});
