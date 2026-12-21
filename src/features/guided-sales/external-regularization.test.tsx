import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { hasOfficialSpacePrice, type CommercialLot } from "@/lib/commercial";
import { priceReason } from "@/lib/commercial-reconciliation";
import type { GuidedSaleFeeOption, GuidedSalePayment } from "@/lib/guided-sales";
import { splitInstallments } from "@/lib/journey";
import { CommercialEvidence } from "../commercial-map/CommercialEvidence";
import { SaleCharges, SalePaymentFields } from "./SaleFormFields";
import { agreedPrices, priceChoices, saleCharges } from "./sale-form";
import { saleLotProblem } from "./selection";

vi.mock("@/lib/api", () => ({}));
vi.mock("@/lib/use-unit-terms", () => ({ useUnitTerms: () => ({ map: {} }) }));

const base = {
  segmentKey: "automobile",
  environmentId: null,
  areaPending: false,
  status: "disponivel",
  policyVersion: 1,
  policySource: "Política 2027.pdf",
} as const;
/** EXT-58: esquina, 227 m², preço oficial R$ 3.859,00 por espaço, sem tarifa por m². */
const ext58: CommercialLot = {
  ...base,
  id: "288678bd-0255-4621-9d07-b77bb2af200a",
  code: "58",
  geometryId: "indumoveis:external:lot:58",
  areaM2: 227,
  pricingState: "priced",
  pricingBasis: "fixed",
  cornerState: "corner",
  cornerReviewed: false,
  tariffCents: null,
  grossCents: 385900,
  saleBlock: null,
  priceSource: { name: "Controle Espaços Indumóveis 2027 (2).xlsx", sha256: "198e", page: 56 },
};
const ext59: CommercialLot = {
  ...ext58,
  id: "ff8264c3-e2b8-44f5-8850-a6fe83af7940",
  code: "59",
  geometryId: "indumoveis:external:lot:59",
  cornerState: "regular",
  cornerReviewed: undefined,
  priceSource: { ...ext58.priceSource!, page: 57 },
};
/** EXT-16: tarifa por m² já publicada (203 m² × R$ 17,00). */
const ext16: CommercialLot = {
  ...base,
  segmentKey: "external",
  id: "a3c9ec58-e68e-426f-a66c-dc696da8e643",
  code: "16",
  geometryId: "indumoveis:external:lot:16",
  areaM2: 203,
  pricingState: "priced",
  pricingBasis: "per_m2",
  cornerState: "regular",
  tariffCents: 1700,
  grossCents: 345100,
  saleBlock: null,
};
/** EXT-09: linha conjunta "9 e 10", esquina com alcance pendente e sem valor por unidade. */
const ext09: CommercialLot = {
  ...ext16,
  id: "f6aae1a9-de23-456e-a441-6e22b5e66909",
  code: "09",
  status: "vendido",
  pricingState: "scope_pending",
  cornerState: "corner",
  cornerReviewed: true,
  tariffCents: null,
  grossCents: null,
  pendingScope: true,
  saleBlock: "scope_pending",
};
/** Lote do Salão ainda sem valor oficial (linha conjunta 43 e 44). */
const ext43: CommercialLot = {
  ...ext58,
  id: "dd18f965-b191-454d-9d3b-a84ac21ffbbb",
  code: "43",
  pricingState: "no_tariff",
  pricingBasis: "per_m2",
  grossCents: null,
  saleBlock: "no_tariff",
  priceSource: null,
};
const feeOptions: GuidedSaleFeeOption[] = [
  { key: "external_cleaning", label: "Administração e limpeza externa", amountCents: 55000 },
  { key: "external_ppci", label: "PPCI externo", amountCents: 55000 },
  { key: "provisional_license", label: "Alvará provisório", amountCents: 36000 },
];
const payment: GuidedSalePayment = {
  method: "boleto",
  mode: "parcelado",
  installmentCount: 3,
  firstDueOn: "2026-12-22",
  intervalMonths: 1,
};

describe("Área Externa com preço oficial por espaço", () => {
  it("libera EXT-58 e EXT-59 com 227 m² e R$ 3.859,00 sem tarifa por m²", () => {
    for (const lot of [ext58, ext59]) {
      expect(hasOfficialSpacePrice(lot)).toBe(true);
      expect(lot.areaM2).toBe(227);
      expect(lot.grossCents).toBe(385900);
      expect(saleLotProblem(lot)).toBeNull();
      expect(priceReason(lot)).toBeUndefined();
      expect(priceChoices(lot)).toEqual([
        {
          id: "policy",
          label: "Preço oficial do espaço",
          source: "Controle Espaços Indumóveis 2027 (2).xlsx",
          amountCents: 385900,
        },
      ]);
    }
    expect(agreedPrices([ext58, ext59], {})).toEqual({
      overrides: {},
      agreedCents: 771800,
      issue: null,
    });
  });

  it("não mostra tarifa pendente, esquina sem revisão nem venda bloqueada na ficha", () => {
    const html = renderToStaticMarkup(<CommercialEvidence lot={ext58} />);
    expect(html).toContain("Preço oficial do espaço");
    expect(html).toContain("3.859,00");
    expect(html).toContain("Área Externa, linha 56");
    expect(html).not.toMatch(/Nova venda bloqueada|Tabela pendente|sem revisão formal|Pendente/);
    // Classe pendente também não bloqueia quem tem preço e área oficiais.
    const pendingClass = { ...ext58, cornerState: "pending", pricingState: "priced" };
    expect(saleLotProblem(pendingClass)).toBeNull();
    expect(priceReason(pendingClass)).toBeUndefined();
  });

  it("preserva o lote já precificado por m²", () => {
    expect(hasOfficialSpacePrice(ext16)).toBe(false);
    expect(saleLotProblem(ext16)).toBeNull();
    expect(priceChoices(ext16)[0]).toMatchObject({ label: "Política 1", amountCents: 345100 });
  });

  it("mantém os impedimentos reais", () => {
    expect(saleLotProblem(ext09)).toMatch(/Unidade 09/);
    expect(priceReason({ ...ext09, status: "disponivel" })).toBe(
      "Alcance da tarifa de esquina em revisão",
    );
    expect(saleLotProblem(ext43)).toMatch(/Tabela pendente de tarifa/);
    expect(
      agreedPrices([ext43], { [ext43.id]: { amount: "100,00", reason: "Ata" } }).issue,
    ).toMatch(/aguarda tabela autorizada/);
    // Mesmo com preço fixo, o bloqueio informado pelo servidor e a esquina sem revisão valem.
    expect(saleLotProblem({ ...ext58, saleBlock: "area_conflict" })).not.toBeNull();
    expect(saleLotProblem({ ...ext58, status: "reservado" })).toMatch(/Unidade 58/);
    expect(saleLotProblem({ ...ext58, areaPending: true })).toMatch(/metragem/);
    expect(
      saleLotProblem({ ...ext16, cornerState: "corner", cornerReviewed: false }),
    ).not.toBeNull();
  });
});

describe("Encargos no pagamento", () => {
  it("soma PPCI e limpeza externa uma vez no contrato de dois lotes e parcela o total", () => {
    const space = agreedPrices([ext58, ext59], {}).agreedCents;
    const charges = saleCharges(space, ["external_ppci", "external_cleaning"], feeOptions);
    expect(charges).toMatchObject({
      spaceCents: 771800,
      feesTotalCents: 110000,
      totalCents: 881800,
    });
    expect(charges.fees).toHaveLength(2);
    const schedule = splitInstallments(charges.totalCents!, 3, "2026-12-22", 1);
    expect(schedule.map((row) => row.amount_cents)).toEqual([293933, 293933, 293934]);
    expect(schedule.reduce((total, row) => total + row.amount_cents, 0)).toBe(881800);
  });

  it("nunca duplica a mesma taxa nem cobra sem seleção", () => {
    expect(saleCharges(771800, ["external_ppci", "external_ppci"], feeOptions).feesTotalCents).toBe(
      55000,
    );
    expect(saleCharges(771800, undefined, feeOptions)).toMatchObject({
      fees: [],
      feesTotalCents: 0,
      totalCents: 771800,
    });
    // Taxa sem valor oficial conhecido não entra em total estimado.
    expect(saleCharges(771800, ["internal_cleaning"], feeOptions).totalCents).toBeNull();
  });

  it("apresenta as taxas com valor oficial fora de áreas recolhidas", () => {
    const onChange = vi.fn();
    render(
      <SalePaymentFields payment={payment} external feeOptions={feeOptions} onChange={onChange} />,
    );
    const group = screen.getByRole("group", { name: "Taxas e encargos" });
    expect(group.closest("details")).toBeNull();
    const ppci = within(group).getByRole("checkbox", { name: /PPCI externo/ });
    expect(
      within(group).getByRole("checkbox", { name: /Administração e limpeza externa/ }),
    ).not.toBeChecked();
    expect(within(group).getAllByText(/550,00/)).toHaveLength(2);
    expect(within(group).queryByText(/limpeza interna/)).toBeNull();
    fireEvent.click(ppci);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ feeKeys: ["external_ppci"] }));
  });

  it("mantém as taxas gravadas ao reabrir o pagamento", () => {
    const saved = {
      ...payment,
      feeKeys: ["external_cleaning", "external_ppci"],
      feeEvidence: "Cláusula 4",
    };
    const onChange = vi.fn();
    render(
      <SalePaymentFields payment={saved} external feeOptions={feeOptions} onChange={onChange} />,
    );
    expect(screen.getByRole("checkbox", { name: /PPCI externo/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Administração e limpeza externa/ })).toBeChecked();
    expect(screen.getByLabelText(/Evidência das taxas/)).toHaveValue("Cláusula 4");
    // Marcar de novo uma taxa já presente não a duplica.
    fireEvent.click(screen.getByRole("checkbox", { name: /Alvará provisório/ }));
    expect(onChange.mock.calls[0][0].feeKeys).toEqual([
      "external_cleaning",
      "external_ppci",
      "provisional_license",
    ]);
  });

  it("separa valor do espaço, taxas, total e não mistura os encargos ao espaço", () => {
    const html = renderToStaticMarkup(
      <SaleCharges {...saleCharges(771800, ["external_ppci", "external_cleaning"], feeOptions)} />,
    );
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toMatch(/Valor do espaço R\$\s7\.718,00/);
    expect(text).toMatch(/Taxas e encargos R\$\s1\.100,00/);
    expect(text).toMatch(/PPCI externo R\$\s550,00/);
    expect(text).toMatch(/Total R\$\s8\.818,00/);
  });
});
