import { describe, expect, it } from "vitest";
import { collectiveLabel, groupUnitsBySegment, unitTotals, type CompanyUnit } from "./company-units";

const unit = (patch: Partial<CompanyUnit>): CompanyUnit => ({
  company_id: "c",
  deal_id: "d",
  space_id: patch.code ?? "s",
  code: "P3-001",
  segment_key: null,
  sector: null,
  area_m2: 10,
  price_cents: 100,
  deal_status: "contratada",
  contract_id: null,
  contract_number: null,
  contract_status: null,
  role: "titular",
  collective: false,
  occupant_name: null,
  holder_name: null,
  ...patch,
});

describe("agrupamento por segmento", () => {
  it("agrupa por pavilhão/área em ordem fixa e soma metragem e valor", () => {
    const groups = groupUnitsBySegment([
      unit({ code: "EXT-02", sector: "Área externa — X", area_m2: 50 }),
      unit({ code: "P3-010", segment_key: "p3" }),
      unit({ code: "P3-002", segment_key: "p3" }),
      unit({ code: "P1-01", segment_key: "p1", price_cents: null }),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["p1", "p3", "external"]);
    expect(groups[1]?.units.map((u) => u.code)).toEqual(["P3-002", "P3-010"]);
    expect(groups[1]?.priceCents).toBe(200);
    expect(groups[0]?.priceCents).toBeNull();
    expect(groups[2]?.area).toBe(50);
  });
  it("totais ocultam valor quando nenhum preço é visível", () => {
    const totals = unitTotals([unit({ price_cents: null }), unit({ price_cents: null })]);
    expect(totals.priceCents).toBeNull();
    expect(totals.count).toBe(2);
  });
});

describe("venda coletiva do Pavilhão 8", () => {
  it("titular vê o ocupante e o ocupante vê a titular, sem valor", () => {
    expect(
      collectiveLabel(unit({ code: "P8-01", collective: true, occupant_name: "Calena" })),
    ).toBe("Ocupante: Calena");
    const occupant = unit({
      code: "P8-01",
      collective: true,
      role: "ocupante",
      price_cents: null,
      holder_name: "Grupo Viabiliza",
    });
    expect(collectiveLabel(occupant)).toBe("Venda coletiva de Grupo Viabiliza");
    expect(unitTotals([occupant]).priceCents).toBeNull();
    expect(collectiveLabel(unit({}))).toBeNull();
  });
});
