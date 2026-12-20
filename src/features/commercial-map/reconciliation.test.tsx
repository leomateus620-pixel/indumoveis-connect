import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ExternalFacts } from "./ExternalFacts";
import { dimensions } from "./measurements";
import { CommercialSaleFields } from "../guided-sales/CommercialSaleFacts";
import { agreedPrices } from "../guided-sales/sale-form";
import type { CommercialLot, CommercialSale, PhysicalMeasure } from "@/lib/commercial";
vi.mock("@/lib/api", () => ({}));

const hash = "5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0";
function lot(n: number, areaM2 = 203, measurements: PhysicalMeasure[] = []) {
  return {
    id: "id",
    code: String(n).padStart(2, "0"),
    areaM2,
    segmentKey: "external",
    areaPending: false,
    physical: { number: n, sha256: hash, measurements, plan: "Prancha", page: 1 },
  } as CommercialLot;
}
const sale = (spaceCents: number, extra: Partial<CommercialSale> = {}) =>
  renderToStaticMarkup(
    <CommercialSaleFields
      sale={
        {
          origin: "historical",
          lots: [lot(1), lot(2)],
          quotedCents: 10000,
          originalCents: 12000,
          spaceCents,
          fees: {},
          ...extra,
        } as unknown as CommercialSale
      }
      variant="composition"
    />,
  ).replaceAll(/\s/g, " ");

describe("Medições individuais", () => {
  it.each([
    [1, 203.4],
    [29, 227.13],
    [14, null],
    [28, null],
    [57, null],
  ])("identifica apenas o bloco documentado %i", (n, product) => {
    expect(dimensions(lot(n))).toMatchObject({
      product,
      frontage: "A confirmar",
      side: "A confirmar",
      oriented: false,
    });
    const other = lot(n);
    other.physical!.sha256 = "outra";
    expect(dimensions(other).block).toBeNull();
  });
  it.each([41, 42])("não rateia a área divergente %i", (n) =>
    expect(dimensions(lot(n, 239)).area).toBe("A confirmar"),
  );
  it("conserva área irregular e aceita uma cota de cada vez", () => {
    const front = {
      axis: "frontage",
      part: 1,
      status: "confirmed",
      value: 12.5,
    } as PhysicalMeasure;
    expect(dimensions(lot(14, 243, [front]))).toMatchObject({
      frontage: "12,5 m",
      side: "A confirmar",
      area: "243 m²",
      oriented: false,
    });
    expect(dimensions(lot(28, 243, [front, { ...front, axis: "side", value: 19 }]))).toMatchObject({
      side: "19 m",
      area: "243 m²",
      oriented: true,
    });
  });
});
describe("Composição comercial", () => {
  it.each([9000, 10000, 10999])("diferença de %i centavos sem inferência promocional", (value) => {
    const html = sale(value);
    expect(html).toContain("Versão não confirmada");
    expect(html).toContain("Espaço menos orçamento");
    expect(html).not.toMatch(/desconto|acréscimo|120,00/i);
  });
  it("distingue zero explícito, taxa ausente e orçamento não informado", () => {
    const html = sale(0, { quotedCents: null });
    expect(html).toContain("Zero registrado");
    expect(html).toContain("Sem orçamento comparável");
    expect(html.match(/Em branco no controle/g)).toHaveLength(3);
    expect(html).not.toContain("Espaço menos orçamento");
  });
  it("mostra a condição pendente e uma aplicação somente com prova", () => {
    const discount = {
      basisPoints: 1000,
      modality: "installments_on_time",
      evidence: "Termo",
      condition: "Quitação",
    } as NonNullable<CommercialSale["discount"]>;
    expect(sale(9000, { discount })).toContain("Condição de pontualidade pendente");
    expect(
      sale(9000, {
        discount: {
          ...discount,
          application: { state: "applied", proof: "Recibo", amountCents: 1000, baseCents: 10000 },
        },
      }),
    ).toContain("Desconto aplicado");
  });
  it("mantém o orçamento disponível sem tarifa e respeita a máscara", () => {
    const unit = {
      ...lot(45),
      tariffCents: null,
      control: {
        area: 203,
        codes: [45],
        row: 2,
        source: "Controle",
        rateCents: 100,
        quotedCents: 20300,
        sheet: "Teste",
        sha256: "x",
        formula: null,
      },
    };
    const html = renderToStaticMarkup(<ExternalFacts lot={{ ...unit, grossCents: null }} />);
    expect(html).toContain("Valor orçado no controle");
    expect(html).toContain("203,00");
    expect(renderToStaticMarkup(<ExternalFacts lot={unit} />)).not.toContain("203,00");
    expect(agreedPrices([unit], {}).agreedCents).toBeNull();
  });
  it("exige a versão e separa referência, valor e motivo", () => {
    const l = {
      ...lot(1),
      grossCents: 10000,
      priceOptions: [{ id: "v2", label: "B", source: "Ata", amountCents: 12000 }],
    };
    expect(agreedPrices([l], {}).issue).toContain("versão");
    expect(agreedPrices([l], {}, { id: "policy" }).agreedCents).toBe(10000);
    expect(agreedPrices([l], {}, { id: "v2" }).agreedCents).toBe(12000);
    expect(
      agreedPrices([l], { id: { amount: "9,95", reason: "Acordo" } }, { id: "v2" }).overrides.id,
    ).toEqual({ choiceId: "v2", amountCents: 995, reason: "Acordo" });
    expect(
      agreedPrices([{ ...l, cornerState: "corner", cornerReviewed: false }], {}, { id: "policy" })
        .issue,
    ).toBeTruthy();
  });
});
