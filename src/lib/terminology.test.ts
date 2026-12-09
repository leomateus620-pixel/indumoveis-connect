import { describe, expect, it } from "vitest";
import {
  areaLabelSegmentKey,
  describeUnits,
  renderUnitPlaceholders,
  spaceSegmentKey,
  toTerminologyMap,
  unitLabel,
} from "./terminology";

const configured = toTerminologyMap([
  { edition_id: "e", segment_key: "p3", singular: "Módulo", plural: "Módulos", article: "o" },
  { edition_id: "e", segment_key: "external", singular: "Lote", plural: "Lotes", article: "o" },
]);

describe("nomenclatura de unidades", () => {
  it("pavilhões usam Módulo e áreas externas usam Lote por padrão", () => {
    for (const key of ["p1", "p3", "p8", "p12", "p13", "p14"] as const)
      expect(unitLabel({}, key)).toBe("Módulo");
    expect(unitLabel({}, "external", 2)).toBe("2 lotes");
    expect(unitLabel({}, "automobile", 1)).toBe("1 lote");
  });
  it("usa o rótulo configurado da edição", () => {
    const map = toTerminologyMap([
      { edition_id: "e", segment_key: "external", singular: "Área", plural: "Áreas", article: "a" },
    ]);
    expect(unitLabel(map, "external", 3)).toBe("3 áreas");
    expect(unitLabel(map, "p3", 3)).toBe("3 módulos");
  });
  it("descreve conjuntos mistos", () => {
    expect(describeUnits(configured, { p3: 3, external: 2 })).toBe("3 módulos e 2 lotes");
    expect(describeUnits(configured, { p3: 1, p12: 2 })).toBe("3 módulos");
    expect(describeUnits(configured, {})).toBe("Nenhuma unidade");
  });
  it("mapeia código e setor para o segmento como no banco", () => {
    expect(spaceSegmentKey("P12-041", "Pavilhão 12 — Móveis Seriados")).toBe("p12");
    expect(spaceSegmentKey("EXT-10", "Salão do Automóvel")).toBe("automobile");
    expect(spaceSegmentKey("EXT-10", "Área externa — Indústria")).toBe("external");
    expect(areaLabelSegmentKey("Área externa — Indústria, comércio e serviços")).toBe("external");
    expect(areaLabelSegmentKey("Pavilhão 3 — Construção")).toBe("p3");
  });
  it("preenche os marcadores do contrato com o rótulo atual", () => {
    const body = "Cessão de {{ unidades_descricao }}; cada {{unidade}}; os {{unidades}}.";
    expect(
      renderUnitPlaceholders(body, configured, [
        ["p3", 3],
        ["external", 2],
      ]),
    ).toBe("Cessão de 3 módulos e 2 lotes; cada módulo; os módulos.");
  });
});
