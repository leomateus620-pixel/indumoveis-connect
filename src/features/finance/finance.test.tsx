import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FinanceWorkspace } from "./FinanceWorkspace";
import {
  areaKey,
  firstPlan,
  line,
  matches,
  parseCents,
  receiptPreview,
  scheduleIssue,
  searchRows,
  summarize,
  type FinanceContract,
  type FinanceInstallment,
} from "./model";

const action = vi.hoisted(() => ({ schedule: vi.fn(), receipt: vi.fn() }));
vi.mock("@/lib/api", () => ({
  useCan: () => ({ read: true, write: true }),
  useFinanceSchedule: () => ({ mutate: action.schedule }),
  useFinanceReceipt: () => ({ mutate: action.receipt }),
}));
vi.mock("@/components/app/shared", () => ({ RelatedLink: () => null, useProfileName: () => "" }));
vi.mock("@/components/app/documents/AttachedDocuments", () => ({ AttachedDocuments: () => null }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const today = "2026-12-21";
const item: FinanceInstallment = {
  id: "i1",
  number: 1,
  dueOn: "2026-12-20",
  amountCents: 1_000_000,
  status: "aberta",
  payments: [],
  discountCents: 0,
  discountedOn: null,
  rule: null,
};
const sale: FinanceContract = {
  id: "c1",
  number: "Teste",
  company: "Móveis de ensaio",
  source: "historical",
  kind: "sale",
  grossCents: 10_000_000,
  spaceCents: 9_900_000,
  fees: { ppci: 55_000, financeira: 45_000 },
  rule: "full_installment_2027_v1",
  agreedFees: null,
  condition: null,
  scheduleEvidence: null,
  units: [{ id: "s", code: "43", segment: "automobile", sector: null, allocatedCents: 9_900_000 }],
  limits: { max: 10, start: "2026-01-01", end: "2027-12-31" },
  installments: Array.from({ length: 10 }, (_, k) => ({
    ...item,
    id: "i" + (1 + k),
    number: k + 1,
    dueOn: k ? "2027-0" + k + "-20" : item.dueOn,
  })),
};
const unscheduled = { ...sale, installments: [] };
const payment = {
  id: "p1",
  paidOn: "2026-12-18",
  amountCents: 900_000,
  method: null,
  note: null,
  createdAt: "",
  createdBy: null,
};

describe("Carteira financeira por venda", () => {
  it("distingue bruto, líquido e saldo em cada quitação sem alterar o contrato", () => {
    for (let n = 0; n <= 10; n++) {
      const installments = sale.installments.map((i, k): FinanceInstallment =>
        k < n ? { ...i, status: "paga", discountCents: 100_000, payments: [payment] } : i,
      );
      const row = line({ ...sale, installments }, today);
      expect(row).toMatchObject({
        paidCount: n,
        received: 900_000 * n,
        discount: 100_000 * n,
        net: 10_000_000 - 100_000 * n,
        remaining: 10_000_000 - 1_000_000 * n,
      });
      expect(matches(row, "vencidas")).toBe(n === 0);
      expect(matches(row, "abertas")).toBe(n < 10);
    }
    expect(sale.grossCents).toBe(10_000_000);
  });
  it("separa falta de cronograma, restrição e venda fora do mapa, sem duplicar contratos de várias áreas", () => {
    const row = line({ ...unscheduled, units: [] }, today);
    expect(matches(row, "sem")).toBe(true);
    expect(matches(row, "vencidas")).toBe(false);
    expect(areaKey({ ...sale, units: null })).toBe("restricted");
    const mix = line(
      {
        ...sale,
        units: [
          ...sale.units!,
          { id: "s2", code: "22", segment: "external", sector: null, allocatedCents: 0 },
        ],
      },
      today,
    );
    expect(searchRows([row, mix], "moveis", "mixed")).toEqual([mix]);
    expect(searchRows([row, mix], "salao")).toEqual([mix]);
    const total = summarize([
      row,
      mix,
      line({ ...sale, kind: "cancelled" }, today),
      line({ ...sale, kind: "other" }, today),
    ]);
    expect(total).toMatchObject({
      gross: 20_000_000,
      count: 2,
      open: 20_000_000,
      unscheduled: 10_000_000,
      overdue: 1_000_000,
    });
    expect(total.areas.map((a) => a.key)).toEqual(["other", "mixed"]);
  });
  it("deduz somente na quitação pontual, inclusive após pagamento parcial e com centavo arredondado", () => {
    const part = { ...item, amountCents: 10_005, payments: [{ ...payment, amountCents: 2000 }] };
    expect(receiptPreview(sale, part, today, item.dueOn)).toMatchObject({
      discount: 1001,
      received: 7004,
      issue: undefined,
    });
    expect(receiptPreview(sale, part, today, item.dueOn, "5,50")).toMatchObject({
      discount: 0,
      received: 550,
    });
    expect(receiptPreview(sale, part, today, today)).toMatchObject({ discount: 0, received: 8005 });
    expect(receiptPreview(sale, part, today, "2026-12-17").issue).toBeTruthy();
    expect(receiptPreview(sale, part, today, "2026-12-22").issue).toBeTruthy();
    for (const rule of ["other", "outside", "applied"] as const) {
      expect(receiptPreview({ ...sale, rule }, part, today, item.dueOn).discount).toBe(0);
    }
  });
  it("mantém os centavos no parcelamento e rejeita soma, limites ou datas inválidos", () => {
    const irregular = { ...unscheduled, grossCents: 10001 };
    const lines = firstPlan(irregular, 3, "2026-01-31");
    expect(lines.map((l) => l.dueOn)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(lines.map((l) => l.amountCents)).toEqual([3333, 3333, 3335]);
    expect(scheduleIssue(irregular, lines, today)).toBeUndefined();
    expect(scheduleIssue(unscheduled, lines, today)).toBeTruthy();
    expect(scheduleIssue(irregular, [...lines].reverse(), today)).toBeTruthy();
    expect(scheduleIssue({ ...irregular, source: "guided" }, lines, today)).toBeTruthy();
    expect(firstPlan(unscheduled, 11, "2026-01-31")).toEqual([]);
    expect(parseCents("1.234,56")).toBe(123456);
    expect(parseCents("1,234")).toBeNull();
  });
});

function show(c: FinanceContract, canWrite = true) {
  render(
    <FinanceWorkspace
      ledger={{ today, contracts: [c] }}
      selected={c.id}
      canWrite={canWrite}
      admin
      onSelect={vi.fn()}
      onFilter={vi.fn()}
      onRefresh={vi.fn()}
      refreshing={false}
    />,
  );
}
describe("Conferência de venda", () => {
  it("mostra a base integral antes de confirmar e propõe a baixa correta pela data efetiva", () => {
    show(sale);
    fireEvent.click(screen.getByRole("button", { name: "Conferir pagamento da parcela 1" }));
    expect(screen.getByText("Após o vencimento · sem desconto")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Data do pagamento"), { target: { value: item.dueOn } });
    expect(
      screen.getByText("Base integral da parcela, incluindo taxas e PPCI."),
    ).toBeInTheDocument();
    expect(screen.getByText("Saldo da venda após a baixa").nextSibling).toHaveTextContent(
      /90.000,00/,
    );
    expect(action.receipt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar baixa" }));
    expect(action.receipt).toHaveBeenCalledTimes(1);
    expect(action.receipt.mock.calls[0][0]).toMatchObject({
      installmentId: item.id,
      paidOn: item.dueOn,
      discount: 100_000,
      received: 900_000,
      expectedPaid: 0,
    });
  });
  it("não cria um cronograma quando se abre a venda", () => {
    show(unscheduled);
    expect(screen.getByText("PPCI")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Organizar parcelas" }));
    expect(screen.getByRole("button", { name: "Confirmar parcelas" })).toBeDisabled();
    expect(action.schedule).not.toHaveBeenCalled();
  });
  it("oculta a ação de pagamento sem escrita", () => {
    show(sale, false);
    expect(screen.queryByRole("button", { name: /Conferir pagamento/ })).not.toBeInTheDocument();
  });
});
