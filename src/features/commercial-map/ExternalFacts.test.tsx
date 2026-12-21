import { fireEvent, render, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CommercialLot, CommercialSale } from "@/lib/commercial";
import { useCommercialSale } from "@/lib/api";
import { CommercialUnitSummary } from "./CommercialUnitSummary";
import { SaleModeContext } from "../guided-sales/sale-mode-context";

vi.mock("@/lib/api", () => ({ useCommercialSale: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

const source = "Área Externa · linha 57 · F57 G57 I57 · Política.xlsx · p. 12 · v3";
const unit: CommercialLot = {
  id: "unit-59",
  geometryId: "indumoveis:external:lot:59",
  code: "EXT-59",
  environmentId: null,
  areaM2: 227,
  areaPending: false,
  segmentKey: "automobile",
  status: "disponivel",
  cornerState: "regular",
  pricingState: "priced",
  pricingBasis: "fixed",
  grossCents: 385900,
  policyVersion: 3,
  policySource: source,
  physical: {
    number: 59,
    street: "Rua Brasil",
    plan: source,
    page: 1,
    sha256: "abc",
    areaEvidence: source,
    measurements: (["frontage", "side"] as const).map((axis) => ({
      axis,
      value: axis === "frontage" ? 11.3 : 20.1,
      part: 1,
      status: "confirmed",
      source,
      locator: source,
      evidence: source,
      revision: 1,
      verifiedAt: "2026-12-21",
    })),
  },
  control: {
    row: 57,
    codes: [59],
    area: 227,
    rateCents: 1700,
    quotedCents: 385900,
    source,
    sheet: "Área Externa",
    sha256: "abc",
    formula: "=F57*H57",
  },
};

function display(lot: CommercialLot) {
  const startWithLot = vi.fn();
  const { container } = render(
    <SaleModeContext.Provider
      value={{
        active: false,
        canUse: true,
        selectedIds: new Set(),
        startWithLot,
        toggleMode: vi.fn(),
        toggleLot: vi.fn(),
        resumeSale: vi.fn(),
      }}
    >
      <CommercialUnitSummary lot={lot} location="Rua Brasil" onSelect={vi.fn()} />
    </SaleModeContext.Provider>,
  );
  const panel = within(container);
  const summary = container.querySelector("details > summary");
  if (summary) fireEvent.click(summary);
  const text = container.textContent ?? "";
  expect(text).not.toMatch(
    /\b[FGHIJN]\d+\b|versão|política do cadastro|\.xlsx|\.pdf|linha \d|referência do bloco|p\. \d|v3/i,
  );
  return { panel, text, startWithLot, summary };
}

describe("ficha externa", () => {
  it("mostra uma única vez cada medida, a rua e os valores coincidentes com os dois rótulos", () => {
    const { panel, text, startWithLot, summary } = display(unit);
    expect(panel.getByRole("heading", { level: 2 })).toHaveTextContent("Lote 59");
    for (const fact of [
      "227 m²",
      "11,3 m",
      "20,1 m",
      "Rua Brasil",
      "3.859,00",
      "Valor oficial",
      "Orçamento",
    ])
      expect(text.split(fact), fact).toHaveLength(2);
    fireEvent.keyDown(summary!, { key: "Escape" });
    expect(summary!.parentElement).not.toHaveAttribute("open");
    expect(summary).toHaveFocus();
    fireEvent.click(panel.getByRole("button", { name: "Adicionar à venda" }));
    expect(startWithLot).toHaveBeenCalledWith(unit);
  });
  it("preserva orçamento distinto, bloqueios e ausência de tarifa", () => {
    const { text, panel } = display({ ...unit, grossCents: null, pricingState: "no_tariff" });
    expect(text).toContain("Valor oficialA confirmar");
    expect(text).toContain("Orçamento");
    expect(text).toContain("3.859,00");
    expect(text).toContain("Nova venda bloqueada");
    expect(panel.queryByRole("button", { name: "Adicionar à venda" })).toBeNull();
  });
  it("não apresenta valor mascarado nem referência ambígua como medida", () => {
    const { text } = display({
      ...unit,
      grossCents: undefined,
      referenceCents: 385900,
      physical: {
        ...unit.physical!,
        measurements: unit.physical!.measurements!.map((m) => ({
          ...m,
          status: "block_reference",
        })),
      },
    });
    expect(text).not.toMatch(/11,3 m|20,1 m|3\.859|Valor oficial|Orçamento/);
    expect(text.match(/A confirmar/g)).toHaveLength(2);
  });
  it("mantém contrato, empresa e valor negociado sem expor a origem da venda nos detalhes", () => {
    const sale: CommercialSale = {
      id: "sale",
      lots: [unit],
      companyName: "Empresa",
      companyId: null,
      contractId: null,
      contractNumber: "924/2027",
      areaM2: 227,
      documentState: "signed",
      origin: "guided",
      quotedCents: 385900,
      spaceCents: 360000,
      contractCents: 368000,
      feesCents: 8000,
      conditionText: source,
      priceChoices: [
        {
          code: unit.code,
          choice: { id: "v3", label: source, source, amountCents: 385900 },
          agreedCents: 360000,
        },
      ],
      discount: {
        version: 3,
        modality: "cash_full",
        evidence: source,
        condition: source,
        basisPoints: 1000,
      },
    };
    vi.mocked(useCommercialSale).mockReturnValue({ data: sale } as ReturnType<
      typeof useCommercialSale
    >);
    const { text } = display({
      ...unit,
      status: "vendido",
      deal: { id: "sale", status: "contratada", companyName: "Empresa", spacePriceCents: 360000 },
    });
    for (const fact of [
      "227 m²",
      "Empresa",
      "924/2027",
      "Valor negociado",
      "3.859,00",
      "3.600,00",
      "3.680,00",
      "R$\u00a080,00",
      "Espaço menos orçamento",
    ])
      expect(text.split(fact), fact).toHaveLength(2);
  });
  it("mantém orçamento e área de conjunto separados e não deduz uma taxa zero de um histórico vazio", () => {
    const other = { ...unit, id: "unit-60", code: "EXT-60" };
    const sale: CommercialSale = {
      id: "group",
      origin: "historical",
      documentState: "pending_document",
      companyId: null,
      companyName: null,
      contractNumber: null,
      contractId: null,
      areaM2: 454,
      lots: [unit, other],
      spaceCents: 700000,
      quotedCents: 771800,
      feesCents: 0,
      fees: {},
    };
    vi.mocked(useCommercialSale).mockReturnValue({ data: sale } as ReturnType<
      typeof useCommercialSale
    >);
    const { text } = display({
      ...unit,
      status: "vendido",
      deal: { id: "group", status: "contratada" },
      control: {
        row: 57,
        codes: [59, 60],
        area: 454,
        rateCents: 1700,
        quotedCents: 771800,
        members: [unit, other].map((m) => ({
          id: m.id,
          code: m.code,
          area: 227,
          grossCents: 385900,
        })),
        source,
        sheet: "Área Externa",
        sha256: "abc",
        formula: "=F57*H57",
        spaceCents: 700000,
      },
    });
    expect(text).toContain("Orçamento do conjunto");
    expect(text).toContain("Valor negociado no conjunto");
    expect(text).not.toMatch(/Taxas e despesas|Orçamento da venda/);
    for (const fact of ["227 m²", "454 m²", "7.718,00", "7.000,00"])
      expect(text.split(fact), fact).toHaveLength(2);
  });
});
