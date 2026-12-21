export const commercialSegmentKeys = [
  "p1",
  "p3",
  "p8",
  "p12",
  "p13",
  "p14",
  "external",
  "automobile",
] as const;

export type CommercialSegmentKey = (typeof commercialSegmentKeys)[number];
export type CommercialLotStatus =
  "vendido" | "reservado" | "em_negociacao" | "disponivel" | "bloqueado" | "indisponivel";

export type CommercialAggregate = {
  total: number;
  sold: number;
  reserved: number;
  negotiating: number;
  available: number;
  blocked: number;
  soldPercent: number | null;
  knownAreaM2: number | null;
  soldAreaM2: number | null;
  areaKnownCount: number;
  soldAreaKnownCount: number;
  soldAreaPercent: number | null;
  pricedCount?: number;
  grossCents?: number | null;
  availableGrossCents?: number | null;
  availablePricedCount?: number;
};

export type CommercialSegmentAggregate = CommercialAggregate & {
  key: CommercialSegmentKey;
  pavilionNumber: number | null;
  label: string;
  description: string;
};

export type CommercialOverview = {
  overall: CommercialAggregate;
  segments: CommercialSegmentAggregate[];
  financial: boolean;
  activity: boolean;
};

export type CommercialOption = {
  id: string;
  label: string;
  source: string;
  amountCents: number;
  rateCents?: number | null;
  validFrom?: string;
  validUntil?: string | null;
  evidence?: string;
};
export type ControlReference = {
  source: string;
  sheet: string;
  row: number;
  sha256: string;
  area: number;
  rateCents: number;
};
export type UnlinkedReference = ControlReference & {
  code: string;
  quotedCents: null;
  calculatedCents: number;
  planSha256: string;
};
export type ControlQuote =
  | { conflict: true }
  | {
      conflict?: false;
      row: number;
      codes: number[];
      edition?: string;
      literal?: string;
      members?: { id: string; code: string; area: number | null; grossCents: number | null }[];
      closed?: number | null;
      spaceCents?: number | null;
      contractCents?: number | null;
      physicalArea?: number | null;
      physicalBudgetCents?: number | null;
      area: number;
      rateCents: number | null;
      quotedCents: number;
      source: string;
      sheet: string;
      sha256: string;
      formula: string | null;
    };
export type PhysicalMeasure = {
  axis: "frontage" | "side" | "area";
  part: number;
  value: number | null;
  status: "confirmed" | "conflicting" | "pending" | "block_reference";
  source: string;
  locator: string;
  evidence: string;
  revision: number;
  verifiedAt: string;
};
export type CommercialLot = {
  physical?: {
    number: number;
    plan: string;
    page: number;
    sha256: string;
    street: string | null;
    areaEvidence: string;
    measurements: PhysicalMeasure[] | null;
  };
  control?: ControlQuote | null;
  areaReference?: (ControlReference & { literal: string; quotedCents: number }) | null;
  unitBudgetCents?: number | null;
  pendingArea?: boolean;
  pendingScope?: boolean;
  saleBlock?: string | null;
  holdEvidence?: string;
  scenarioCents?: number | null;
  cornerEvidence?: string;
  cornerRevision?: number | null;
  regularCents?: number | null;
  cornerCents?: number | null;
  cornerReviewed?: boolean;
  priceOptions?: CommercialOption[];
  id: string;
  segmentKey: CommercialSegmentKey;
  code: string;
  environmentId: string | null;
  geometryId: string | null;
  areaM2: number | null;
  areaPending: boolean;
  status: CommercialLotStatus;
  pricingState: string;
  cornerState: string | null;
  tariffCents?: number | null;
  /** Optional for previously stored quotes and older API responses. */
  pricingBasis?: "fixed" | "per_m2";
  priceSource?: CommercialPriceSource | null;
  grossCents?: number | null;
  referenceCents?: number | null;
  policyVersion?: number | null;
  policySource?: string | null;
  saleGroupKey?: string | null;
  deal?: {
    id: string;
    status: string;
    companyName?: string | null;
    spacePriceCents?: number | null;
  } | null;
};

export type CommercialPriceSource = {
  name: string;
  sha256: string;
  page: number | null;
};

/** Preço oficial por espaço confirmado: dispensa tarifa por m² e revisão de esquina. */
export function hasOfficialSpacePrice(
  lot: Pick<CommercialLot, "pricingBasis" | "pricingState" | "grossCents">,
) {
  return lot.pricingBasis === "fixed" && lot.pricingState === "priced" && (lot.grossCents ?? 0) > 0;
}

export function commercialPriceLabel(lot: Pick<CommercialLot, "pricingBasis">) {
  return lot.pricingBasis === "fixed" ? "Preço por espaço" : "Tarifa por m²";
}

export function commercialUnitPrice(lot: CommercialLot) {
  return lot.pricingBasis === "fixed" ? lot.grossCents : lot.tariffCents;
}

export type CommercialSalesEvent = { date: string; signed: number; cancelled: number };
export type CommercialFinancialTotals = {
  contractedCents: number | null;
  spaceCents?: number | null;
  feesCents?: number | null;
  negotiatingCents: number | null;
  receivedCents: number | null;
  openCents: number | null;
  mixedDealsExcluded?: number;
  installmentCount?: number;
  openInstallmentCount?: number;
  paymentCount?: number;
  negotiationCount?: number;
};

export type CommercialDetails = {
  unlinked?: UnlinkedReference[] | null;
  lots: CommercialLot[];
  events: CommercialSalesEvent[];
  totals: CommercialFinancialTotals | null;
  sales?: CommercialSaleSummary[];
};

export const commercialDocumentStates = {
  pending_document: "Venda importada · documento pendente",
  document_review: "PDF anexado · assinatura em conferência",
  attested: "Assinatura atestada",
  signed: "Assinatura registrada",
} as const;

export type CommercialSaleSummary = {
  id: string;
  companyName: string | null;
  contractNumber: string | null;
  documentState: keyof typeof commercialDocumentStates;
  lotCount: number;
  origin?: "historical" | "guided" | null;
  collective?: boolean;
  completeScope?: boolean;
  attributedCents?: number | null;
  contractCents?: number | null;
};

export type CommercialSale = Omit<CommercialSaleSummary, "lotCount"> & {
  companyId: string | null;
  contractId: string | null;
  origin: "historical" | "guided" | null;
  areaM2: number | null;
  lots: {
    id: string;
    code: string;
    segmentKey: CommercialSegmentKey | null;
    allocatedCents?: number | null;
    referenceCents?: number | null;
    originalCents?: number | null;
  }[];
  priceChoices?: { code: string; choice: CommercialOption; agreedCents: number }[] | null;
  discount?: {
    modality: string;
    evidence: string;
    basisPoints: number;
    condition: string;
    version: number;
    application?: {
      state: "conditional" | "agreed" | "applied";
      proof?: string;
      baseCents?: number;
      amountCents?: number;
    } | null;
  } | null;
  occupants?: { code: string; buyer: string; sourceCode: string }[] | null;
  spaceCents?: number | null;
  feesCents?: number | null;
  fees?: Record<string, number> | null;
  originalCents?: number | null;
  quotedCents?: number | null;
  conditionText?: string | null;
};

export type HistoricalSalePending = {
  id: string;
  sheet: string;
  row: number;
  buyer: string;
  reference: string | null;
  lots: string;
  reason: string | null;
};

const commercialPercent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});

export function formatCommercialPercent(value: number | null) {
  if (value == null) return "—";
  if (value > 0 && value < 0.1) return "<0,1%";
  if (value < 100 && value > 99.9) return ">99,9%";
  return commercialPercent.format(value / 100);
}

export type ContractPricingTerms = {
  policy_version: number;
  installment_limit: number;
  first_due: string;
  last_due: string;
  today: string;
  scope: "internal" | "external" | "mixed" | "unknown";
  discount_rules?: {
    modality: string;
    basis_points: number;
    eligibility: string;
    application_condition: string;
  }[];
  fee_rules?: {
    fee_key: string;
    scope: string;
    amount_cents: number;
    application_condition: string;
  }[];
  recorded_terms?: {
    version: number;
    discount_modality: string | null;
    discount_evidence: string | null;
    fee_keys: string[];
    fee_evidence: string | null;
    mixed_treatment: string | null;
    matches_contract: boolean;
  } | null;
};

export function soldGroupKey(lot?: CommercialLot) {
  return lot?.status === "vendido" ? (lot.saleGroupKey ?? lot.deal?.id) : undefined;
}

export function formatSaleLotCodes(codes: string[]) {
  const spans: string[] = [];
  let start: string | undefined;
  let end: string | undefined;
  for (const code of codes) {
    if (
      start &&
      end &&
      /^\d+$/.test(end) &&
      /^\d+$/.test(code) &&
      Number(code) === Number(end) + 1
    ) {
      end = code;
      continue;
    }
    if (start) spans.push(start === end ? start : `${start}–${end}`);
    start = end = code;
  }
  if (start) spans.push(start === end ? start : `${start}–${end}`);
  return spans.join(" / ");
}
