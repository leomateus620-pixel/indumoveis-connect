/* eslint-disable @typescript-eslint/no-explicit-any */
// Camada única de acesso a dados. Todas as telas usam estas consultas/mutações.
// Autorização efetiva: RLS + funções transacionais no banco (can_read/can_write).
import { useEffect, useMemo } from "react";
import {
  combinePeople,
  presentAssignments,
  splitAssignees,
  type Directory,
  type AgendaPerson,
} from "./ecosystem";
export type { AgendaPerson } from "./ecosystem";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { activitySources, type ActivitySource } from "./agenda";
import { errMsg } from "./format";
import { readAgendaPages } from "./agenda-pages";
import { mimeFor, validateDocFile } from "./documents";
import type { PavilionInteriorPlan as PavilionPlan } from "@/features/pavilion-interior/data";
import type { CommercialCornerReview } from "@/features/commercial-pricing/cornerReview";
import type {
  CommercialDetails,
  CommercialLot,
  CommercialOverview,
  CommercialSale,
  CommercialSegmentKey,
  ContractPricingTerms,
  HistoricalSalePending,
} from "./commercial";

import type { UnitTerminologyRow } from "./terminology";
import type { CompanyUnit, CompanyUnitTotals } from "./company-units";
import { GuidedSaleAttachmentRetry } from "./guided-sales";
import { saleDocMime, validateSaleFile, type SaleDocKind } from "./sale-documents";
import type { SummaryField, SummaryStatus } from "./document-summary";
import type {
  CompleteGuidedSaleInput,
  GuidedSaleCompany,
  GuidedSaleQuote,
  GuidedSaleQuoteInput,
  GuidedSaleResult,
  GuidedSaleView,
  SaveGuidedSaleInput,
} from "./guided-sales";

import type { Identity, Context, Command, Roster, Result } from "./people";
const db = supabase as any;

async function run<T>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export const qk = {
  me: (userId: string | undefined) => ["db", "me", userId],
  edition: ["db", "edition"],
  list: (name: string, ...args: unknown[]) => ["db", name, ...args],
};

// ---------- Sessão / perfil ----------
export type Me = {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  identity?: Identity;
  roles: string[];
  perms: Record<string, { read: boolean; write: boolean }>;
};

export function useMe(userId?: string) {
  return useQuery({
    queryKey: qk.me(userId),
    enabled: true,
    retry: 1,
    queryFn: async (): Promise<Me | null> => {
      const { data: u, error: authError } = await supabase.auth.getUser();
      if (authError || !u.user || (userId && u.user.id !== userId))
        throw new Error("Não foi possível confirmar a sessão.");
      await run(db.rpc("ensure_profile"));
      const roles = (
        await run<any[]>(db.from("user_roles").select("role").eq("user_id", u.user.id))
      ).map((r) => r.role as string);
      const rp = roles.length
        ? await run<any[]>(db.from("role_permissions").select("*").in("role", roles))
        : [];
      const perms: Me["perms"] = {};
      const admin = roles.includes("admin");
      for (const m of [
        "dashboard",
        "mapa",
        "comercial",
        "empresas",
        "contratos",
        "vistorias",
        "financeiro",
        "agenda",
        "ecossistema",
        "contatos_ecossistema",
        "documentos",
        "admin",
      ]) {
        const rows = rp.filter((r) => r.module === m);
        perms[m] = {
          read: admin || rows.some((r) => r.can_read || r.can_write),
          write: admin || rows.some((r) => r.can_write),
        };
      }
      const [prof] = await run<Identity[]>(db.rpc("get_identities", { p_module: "self" }));
      return {
        id: u.user.id,
        email: u.user.email ?? null,
        name: prof?.full_name ?? (u.user.user_metadata?.full_name as string) ?? null,
        avatarUrl: prof?.personId
          ? null
          : (prof?.avatar_url ??
            (typeof u.user.user_metadata?.avatar_url === "string"
              ? u.user.user_metadata.avatar_url
              : null)),
        identity: prof,
        roles,
        perms,
      };
    },
    staleTime: 60_000,
    refetchInterval: 60000,
  });
}

export function useIsAdmin() {
  const { data } = useMe();
  return data?.roles.includes("admin") === true;
}

export function useCan(module: string) {
  const { data } = useMe();
  return { read: !!data?.perms[module]?.read, write: !!data?.perms[module]?.write };
}

// ---------- Edição ----------
export type Edition = {
  id: string;
  name: string;
  year: number;
  starts_on: string | null;
  ends_on: string | null;
  is_historical?: boolean;
  venue: string | null;
  is_active: boolean;
  reservation_hold_days: number | null;
  reservation_expiry_action: string | null;
  contract_template: string | null;
  timezone: string;
  /** Ausente enquanto a migração não for aplicada; nulo enquanto não confirmado. */
  opening_time?: string | null;
};
export function useEdition() {
  return useQuery({
    queryKey: qk.edition,
    queryFn: async ({ signal }) => {
      // O shell pode continuar montado durante a saída. Não consultar o inventário
      // como anônimo nesse intervalo nem recorrer a uma edição desativada.
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session || signal.aborted) return null;
      const rows = await run<Edition[]>(
        db
          .from("editions")
          .select("*")
          .eq("is_active", true)
          .order("year", { ascending: false })
          .limit(1)
          .abortSignal(signal),
      );
      return rows[0] ?? null;
    },
  });
}
export function useEditionId() {
  return useEdition().data?.id;
}

// Role-sensitive data must not be reused from an administrator's cache after
// demotion, even if the user keeps permission to open the operational menu.
function useDataVisibilityKey() {
  const { data } = useMe();
  return [data?.id, data?.roles.includes("admin")] as const;
}

// ---------- Leitura genérica ----------
function useList<T = any>(
  name: string,
  fn: (context: { signal: AbortSignal }) => PromiseLike<{ data: any; error: any }>,
  deps: unknown[] = [],
  enabled = true,
  options: { retry?: number } = {},
) {
  const visibility = useDataVisibilityKey();
  return useQuery<T[]>({
    queryKey: qk.list(name, ...deps, ...visibility),
    queryFn: (context) => run(fn(context)) as Promise<T[]>,
    enabled,
    ...options,
  });
}
function useOne<T = any>(
  name: string,
  id: string | undefined,
  fn: () => PromiseLike<{ data: any; error: any }>,
) {
  const visibility = useDataVisibilityKey();
  return useQuery<T | null>({
    queryKey: qk.list(name, id, ...visibility),
    queryFn: () => run(fn()) as Promise<T | null>,
    enabled: !!id,
  });
}

export const useCompanies = () =>
  useList("companies", () =>
    db.from("companies").select("*, contacts(id,name,email,phone,is_primary)").order("trade_name"),
  );
export const useCompany = (id?: string) =>
  useOne("company", id, () =>
    db
      .from("companies")
      .select("*, contacts(*), company_participations(*, editions(name))")
      .eq("id", id)
      .maybeSingle(),
  );

// O contexto do menu Empresas é local à URL, sem alterar a edição ativa do sistema.
export const useCompanyEditions = () =>
  useList<Edition>("company-editions", () =>
    db.from("editions").select("*").order("year", { ascending: false }),
  );

export type CompanyRegistration = {
  id: string;
  legal_name: string;
  trade_name: string;
  tax_id: string | null;
  tax_id_type?: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  street?: string | null;
  address_number?: string | null;
  neighborhood?: string | null;
  postal_code?: string | null;
  address_complement?: string | null;
  representative_name?: string | null;
  website?: string | null;
  segment?: string | null;
  notes?: string | null;
  updated_at: string;
};
export type CompanyOccupation = {
  id: string;
  edition_id: string;
  participation_id: string;
  area_label: string;
  module_codes: string[];
  module_count: number;
  area_total: number | null;
  kind: "historical" | "declared";
};
export type CompanyEditionSummary = {
  id: string;
  company_id: string;
  participation_id: string;
  edition_id: string;
  trade_name: string;
  legal_name: string;
  tax_id?: string | null;
  city?: string | null;
  state?: string | null;
  area_labels: string[];
  occupation_count: number;
  total_area: number | null;
  module_count: number;
};
export type CompanyParticipationDetail = {
  company: CompanyRegistration;
  participation: {
    id: string;
    company_id: string;
    edition_id: string;
    status: string;
    version: number;
    snapshot_locked: boolean;
    registration_snapshot: Partial<CompanyRegistration> & { contacts?: any[] };
  } | null;
  occupations: CompanyOccupation[];
  contacts: {
    id: string;
    name: string;
    role: string | null;
    email: string | null;
    phone: string | null;
    is_primary: boolean;
  }[];
};
/** Identidades globais para reaproveitar cadastros sem participação, somente sob demanda. */
export type CompanyCandidate = Pick<
  CompanyRegistration,
  "id" | "trade_name" | "legal_name" | "tax_id" | "city" | "state"
>;
export function useCompanyCandidates(enabled = false) {
  const visibility = useDataVisibilityKey();
  const can = useCan("empresas");
  return useQuery<CompanyCandidate[]>({
    queryKey: qk.list("company-candidates", ...visibility),
    enabled: enabled && can.read,
    staleTime: 60_000,
    queryFn: ({ signal }) =>
      run<CompanyCandidate[]>(
        db
          .from("companies")
          .select("id,trade_name,legal_name,tax_id,city,state")
          .order("trade_name")
          .abortSignal(signal),
      ),
  });
}
export function useEditionCompanies(editionId?: string, enabled = true) {
  const visibility = useDataVisibilityKey();
  const can = useCan("empresas");
  return useQuery<CompanyEditionSummary[]>({
    queryKey: qk.list("company-exhibitors", editionId, ...visibility),
    enabled: enabled && !!editionId && can.read,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const rows = await run<CompanyEditionSummary[]>(
        db
          .from("company_exhibitors_v")
          .select("*")
          .eq("edition_id", editionId)
          .order("trade_name")
          .abortSignal(signal),
      );
      return rows.map((row) => ({ ...row, company_id: row.id }));
    },
  });
}
export function useUnitTerminology(editionId?: string) {
  const visibility = useDataVisibilityKey();
  return useQuery<UnitTerminologyRow[]>({
    queryKey: qk.list("unit-terminology", editionId ?? "all", ...visibility),
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => {
      let q = db.from("unit_terminology").select("*").order("segment_key");
      if (editionId) q = q.eq("edition_id", editionId);
      return run<UnitTerminologyRow[]>(q.abortSignal(signal));
    },
  });
}
export function useCompanyUnits(editionId?: string, companyId?: string, enabled = true) {
  const visibility = useDataVisibilityKey();
  const can = useCan("empresas");
  return useQuery<CompanyUnit[]>({
    queryKey: qk.list("company-units", editionId, companyId ?? "all", ...visibility),
    enabled: enabled && !!editionId && can.read,
    staleTime: 60_000,
    queryFn: ({ signal }) =>
      run<CompanyUnit[]>(
        db
          .rpc("get_company_units", { p_edition_id: editionId, p_company_id: companyId ?? null })
          .abortSignal(signal),
      ),
  });
}
export function useCompanyUnitTotals(editionId?: string) {
  const visibility = useDataVisibilityKey();
  const can = useCan("empresas");
  return useQuery<CompanyUnitTotals[]>({
    queryKey: qk.list("company-unit-totals", editionId, ...visibility),
    enabled: !!editionId && can.read,
    staleTime: 60_000,
    queryFn: ({ signal }) =>
      run<CompanyUnitTotals[]>(
        db.rpc("get_company_unit_totals", { p_edition_id: editionId }).abortSignal(signal),
      ),
  });
}
export function useCompanyParticipation(companyId?: string, editionId?: string, enabled = true) {
  const visibility = useDataVisibilityKey();
  const can = useCan("empresas");
  return useQuery<CompanyParticipationDetail | null>({
    queryKey: qk.list("company-participation", companyId, editionId, ...visibility),
    enabled: enabled && !!companyId && !!editionId && can.read,
    staleTime: 60_000,
    gcTime: 30 * 60_000,
    queryFn: ({ signal }) =>
      run<CompanyParticipationDetail | null>(
        db
          .rpc("get_company_participation", { p_company_id: companyId, p_edition_id: editionId })
          .abortSignal(signal),
      ),
  });
}
export function useCompanyDeals(companyId?: string, editionId?: string, enabled = true) {
  const can = useCan("comercial");
  return useList(
    "company-deals",
    () =>
      db
        .from("deals")
        .select(DEAL_SELECT)
        .eq("company_id", companyId)
        .eq("edition_id", editionId)
        .order("updated_at", { ascending: false }),
    [companyId, editionId],
    enabled && !!companyId && !!editionId && can.read,
  );
}
export function useCompanyContracts(companyId?: string, editionId?: string, enabled = true) {
  const can = useCan("contratos");
  return useList(
    "company-contracts",
    () =>
      db
        .from("contracts")
        .select(CONTRACT_SELECT)
        .eq("company_id", companyId)
        .eq("edition_id", editionId)
        .order("created_at", { ascending: false }),
    [companyId, editionId],
    enabled && !!companyId && !!editionId && can.read,
  );
}
export function useCompanyActivities(companyId?: string, editionId?: string, enabled = true) {
  const can = useCan("agenda");
  return useList(
    "company-activities",
    () =>
      db
        .from("activities")
        .select("id,title,status,start_at,due_at")
        .eq("related_type", "company")
        .eq("related_id", companyId)
        .eq("edition_id", editionId)
        .order("start_at"),
    [companyId, editionId],
    enabled && !!companyId && !!editionId && can.read,
  );
}

export type SaveCompanyParticipationInput = {
  companyId?: string | null;
  editionId?: string | null;
  company: Record<string, unknown>;
  occupations?:
    { area_label: string; module_codes: string[]; area_total: number | string | null }[] | null;
  expectedCompanyUpdatedAt?: string | null;
  expectedParticipationVersion?: number | null;
  idempotencyKey: string;
};

export const useSpaces = () => {
  const ed = useEditionId();
  return useList(
    "spaces",
    () => db.from("space_status_v").select("*").eq("edition_id", ed).order("code"),
    [ed],
    !!ed,
  );
};

function useCommercialQueryContext(enabled: boolean) {
  const editionId = useEditionId();
  const map = useCan("mapa");
  const commercial = useCan("comercial");
  const finance = useCan("financeiro");
  const contracts = useCan("contratos");
  const companies = useCan("empresas");
  const { data: me } = useMe();
  return {
    editionId,
    enabled: enabled && !!editionId && map.read && !!me,
    admin: me?.roles.includes("admin") === true && commercial.read,
    companies: companies.read,
    contracts: contracts.read,
    // Identidade e permissões no cache; o RPC decide o que efetivamente retorna.
    scope: [
      me?.id,
      me?.roles.includes("admin"),
      map.read,
      commercial.read,
      finance.read,
      contracts.read,
      companies.read,
    ],
  };
}

export function useCommercialOverview(enabled = true) {
  const ctx = useCommercialQueryContext(enabled);
  return useQuery({
    queryKey: qk.list("commercial-overview", ctx.editionId, ...ctx.scope),
    enabled: ctx.enabled && ctx.admin,
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) =>
      run<CommercialOverview>(
        db.rpc("get_commercial_overview", { p_edition_id: ctx.editionId }).abortSignal(signal),
      ),
  });
}

export function useCommercialLots(
  segment?: CommercialSegmentKey,
  enabled = true,
  mapPresentation = false,
) {
  const ctx = useCommercialQueryContext(enabled);
  return useQuery({
    queryKey: qk.list("commercial-lots", ctx.editionId, segment, ...ctx.scope, mapPresentation),
    enabled: ctx.enabled,
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: mapPresentation ? "always" : true,
    queryFn: ({ signal }) =>
      run<CommercialLot[]>(
        db
          .rpc("get_reconciled_lots", {
            p_map: mapPresentation,
            p_edition_id: ctx.editionId,
            p_segment: segment ?? null,
          })
          .abortSignal(signal),
      ),
  });
}

export function useCommercialDetails(segment?: CommercialSegmentKey, enabled = true) {
  const ctx = useCommercialQueryContext(enabled);
  return useQuery({
    queryKey: qk.list("commercial-details", ctx.editionId, segment, ...ctx.scope),
    enabled: ctx.enabled && ctx.admin,
    retry: 1,
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) =>
      run<CommercialDetails>(
        db
          .rpc("get_commercial_details", {
            p_edition_id: ctx.editionId,
            p_segment: segment ?? null,
          })
          .abortSignal(signal),
      ),
  });
}

export function useCommercialSale(dealId: string, enabled = true) {
  const ctx = useCommercialQueryContext(enabled);
  return useQuery({
    queryKey: qk.list("commercial-sale", ctx.editionId, dealId, ...ctx.scope),
    enabled: ctx.enabled && ctx.admin && ctx.contracts && !!dealId,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    queryFn: ({ signal }) =>
      run<CommercialSale | null>(
        db
          .rpc("get_reconciled_sale", { p_edition_id: ctx.editionId, p_deal_id: dealId })
          .abortSignal(signal),
      ),
  });
}

export function useHistoricalSalePending(enabled = true) {
  const ctx = useCommercialQueryContext(enabled);
  return useQuery({
    queryKey: qk.list("historical-sale-pending", ctx.editionId, ...ctx.scope),
    enabled: ctx.enabled && ctx.admin && ctx.contracts && ctx.companies,
    retry: 1,
    queryFn: ({ signal }) =>
      run<HistoricalSalePending[]>(
        db.rpc("get_historical_sale_pending", { p_edition_id: ctx.editionId }).abortSignal(signal),
      ),
  });
}

export function useGuidedSale(dealId?: string, enabled = true) {
  const { data: me } = useMe();
  const admin = me?.roles.includes("admin") === true;
  return useQuery({
    queryKey: qk.list("guided-sale", dealId, me?.id, admin),
    enabled: !!dealId && admin && enabled,
    retry: false,
    queryFn: ({ signal }) =>
      run<GuidedSaleView | null>(
        db.rpc("get_guided_sale", { p_deal_id: dealId }).abortSignal(signal),
      ),
  });
}

export function useGuidedSaleCompanies(enabled = true) {
  const { data: me } = useMe();
  const admin = me?.roles.includes("admin") === true;
  return useList<GuidedSaleCompany>(
    "guided-sale-companies",
    () =>
      db
        .from("companies")
        .select("id,trade_name,legal_name,tax_id")
        .eq("is_demo", false)
        .order("trade_name"),
    [me?.id, admin],
    enabled && admin,
  );
}

function quoteArguments(input: GuidedSaleQuoteInput) {
  return {
    p_edition_id: input.editionId,
    p_space_ids: input.spaceIds,
    p_agreed_overrides: input.agreedOverrides ?? {},
    p_payment: input.payment ?? null,
  };
}

export function useContractPricingTerms(contractId: string, enabled = true) {
  const { data: me } = useMe();
  const finance = useCan("financeiro");
  const contracts = useCan("contratos");
  return useQuery({
    queryKey: qk.list("contract-pricing-terms", contractId, me?.id, finance.read, contracts.read),
    enabled: enabled && !!contractId && contracts.read,
    retry: 1,
    queryFn: ({ signal }) =>
      run<ContractPricingTerms | null>(
        db.rpc("get_contract_pricing_terms", { p_contract_id: contractId }).abortSignal(signal),
      ),
  });
}

export function useCommercialCornerReview(editionId?: string, spaceId?: string, enabled = true) {
  const map = useCan("mapa");
  const commercial = useCan("comercial");
  const { data: me } = useMe();
  return useQuery({
    queryKey: qk.list(
      "commercial-corner-review",
      editionId,
      spaceId,
      me?.id,
      map.read,
      commercial.read,
    ),
    enabled: enabled && !!editionId && !!spaceId && map.read && commercial.read,
    retry: 1,
    queryFn: ({ signal }) =>
      run<CommercialCornerReview | null>(
        db
          .rpc("get_commercial_corner_review", {
            p_edition_id: editionId,
            p_space_id: spaceId,
          })
          .abortSignal(signal),
      ),
  });
}

export type MapDealSpaces = {
  id: string;
  edition_id: string;
  deal_spaces: { space_id: string }[];
};
export function useMapDealSpaces(dealId?: string, enabled = true) {
  const ctx = useCommercialQueryContext(enabled);
  const { editionId } = ctx;
  return useQuery<MapDealSpaces | null>({
    queryKey: qk.list("deal", "commercial-map", editionId, dealId, ...ctx.scope),
    enabled: ctx.enabled && ctx.admin && !!dealId,
    retry: 1,
    queryFn: ({ signal }) =>
      run<MapDealSpaces | null>(
        db
          .from("deals")
          .select("id, edition_id, deal_spaces(space_id)")
          .eq("edition_id", editionId)
          .eq("id", dealId)
          .abortSignal(signal)
          .maybeSingle(),
      ),
  });
}

/** A persisted revision from the active edition. Geometry is never fabricated on read failure. */
export type PavilionInteriorPlan = PavilionPlan & {
  editionId: string;
  databasePlanId: string;
  revisionId: string;
};
export type PavilionInteriorCommercial = Record<string, { status: string; exhibitor?: string }>;

export function usePavilionInteriorPlan(enabled = true, pavilionNumber = 1) {
  const editionId = useEditionId();
  const map = useCan("mapa");
  const current = useQuery<{ id: string; revision: number } | null>({
    queryKey: qk.list("pavilion-interior-current", editionId, pavilionNumber, map.read),
    enabled: enabled && !!editionId && map.read,
    retry: 1,
    queryFn: ({ signal }) =>
      run(
        supabase
          .from("pavilion_plan_revisions")
          .select("id,revision")
          .eq("edition_id", editionId!)
          .eq("pavilion_number", pavilionNumber)
          .eq("is_current", true)
          .abortSignal(signal)
          .maybeSingle(),
      ),
  });
  const plan = useQuery<PavilionInteriorPlan | null>({
    queryKey: qk.list(
      "pavilion-interior",
      editionId,
      pavilionNumber,
      current.data?.revision,
      current.data?.id,
      map.read,
    ),
    enabled: enabled && !!editionId && !!current.data && map.read,
    retry: 1,
    queryFn: async ({ signal }) => {
      const result = await run(
        supabase
          .rpc("get_pavilion_interior", {
            p_edition_id: editionId!,
            p_pavilion_number: pavilionNumber,
            p_revision: current.data!.revision,
          })
          .abortSignal(signal),
      );
      const data = result as unknown as PavilionInteriorPlan | null;
      if (
        data &&
        (data.editionId !== editionId ||
          data.revisionId !== current.data?.id ||
          data.pavilionNumber !== pavilionNumber)
      )
        throw new Error("A planta não pertence à edição, ao pavilhão e à revisão selecionados.");
      return data;
    },
  });
  return {
    ...plan,
    isPending: current.isPending || (!!current.data && plan.isPending),
    isError: current.isError || plan.isError,
    error: current.error ?? plan.error,
    refetch: () => (current.isError || !current.data ? current.refetch() : plan.refetch()),
  };
}

export function usePavilionInteriorCommercial(
  planId?: string,
  revision?: number,
  enabled = true,
  pavilionNumber = 1,
) {
  const visibility = useDataVisibilityKey();
  const editionId = useEditionId();
  const map = useCan("mapa");
  const commercial = useCan("comercial");
  const companies = useCan("empresas");
  const permitted = map.read && commercial.read;
  return useQuery<PavilionInteriorCommercial>({
    queryKey: qk.list(
      "spaces",
      "pavilion-interior",
      editionId,
      pavilionNumber,
      planId,
      revision,
      permitted,
      companies.read,
      ...visibility,
    ),
    enabled: enabled && !!editionId && !!planId && !!revision && permitted,
    retry: 1,
    queryFn: async ({ signal }) => {
      const result = await run(
        supabase
          .rpc("get_pavilion_interior_commercial", {
            p_edition_id: editionId!,
            p_floor_plan_id: planId!,
            p_revision: revision!,
            p_pavilion_number: pavilionNumber,
          })
          .abortSignal(signal),
      );
      return result as unknown as PavilionInteriorCommercial;
    },
  });
}

export const useFloorPlans = () => {
  const ed = useEditionId();
  return useList(
    "floor_plans",
    () => db.from("floor_plans").select("*").eq("edition_id", ed).order("created_at"),
    [ed],
    !!ed,
  );
};

const DEAL_SELECT =
  "*, companies(id, trade_name, legal_name), deal_spaces(space_id, price_cents, spaces(id, code, area_m2, sector))";
export const useDeals = () => {
  const ed = useEditionId();
  return useList(
    "deals",
    () =>
      db
        .from("deals")
        .select(DEAL_SELECT)
        .eq("edition_id", ed)
        .order("updated_at", { ascending: false }),
    [ed],
    !!ed,
  );
};
export const useDeal = (id?: string) =>
  useOne("deal", id, () =>
    db
      .from("deals")
      .select(DEAL_SELECT + ", deal_events(*)")
      .eq("id", id)
      .maybeSingle(),
  );

const CONTRACT_SELECT =
  "*, companies(id, trade_name, legal_name, tax_id), contract_spaces(space_id, spaces(id, code, area_m2)), deals(id, status, conditions, company_id, total_cents, deal_spaces(space_id, price_cents))";
export const useContracts = () => {
  const ed = useEditionId();
  return useList(
    "contracts",
    () =>
      db
        .from("contracts")
        .select(CONTRACT_SELECT)
        .eq("edition_id", ed)
        .order("created_at", { ascending: false }),
    [ed],
    !!ed,
  );
};
export const useContract = (id?: string) =>
  useOne("contract", id, () =>
    db
      .from("contracts")
      .select(CONTRACT_SELECT + ", contract_versions(id, version, created_at, created_by)")
      .eq("id", id)
      .maybeSingle(),
  );

export const useInstallments = (enabled = true, options?: { retry?: number }) => {
  const ed = useEditionId();
  return useList(
    "installments",
    ({ signal }) =>
      readAgendaPages(signal, (from, to) =>
        db
          .from("installments")
          .select(
            "*, payments(*), contracts(id, number, status, company_id, companies(trade_name))",
            { count: "exact" },
          )
          .eq("edition_id", ed)
          .order("due_date")
          .order("id")
          .range(from, to)
          .abortSignal(signal),
      ),
    [ed],
    !!ed && enabled,
    options,
  );
};

export const useInspections = (enabled = true, options?: { retry?: number }) => {
  const ed = useEditionId();
  return useList(
    "inspections",
    ({ signal }) =>
      readAgendaPages(signal, (from, to) =>
        db
          .from("inspections")
          .select("*, spaces(id, code), companies(id, trade_name), contracts(id, number)", {
            count: "exact",
          })
          .eq("edition_id", ed)
          .order("scheduled_for", { ascending: true })
          .order("id")
          .range(from, to)
          .abortSignal(signal),
      ),
    [ed],
    !!ed && enabled,
    options,
  );
};
export const useInspection = (id?: string) =>
  useOne("inspection", id, () =>
    db
      .from("inspections")
      .select(
        "*, spaces(id, code, area_m2, sector), companies(id, trade_name), contracts(id, number), inspection_items(*)",
      )
      .eq("id", id)
      .maybeSingle(),
  );

export function useEcosystem() {
  const ed = useEditionId(),
    visibility = useDataVisibilityKey(),
    eco = useCan("ecossistema"),
    contact = useCan("contatos_ecossistema"),
    agenda = useCan("agenda");
  return useQuery({
    queryKey: qk.list(
      "ecosystem",
      ed,
      ...visibility,
      eco.read,
      eco.write,
      contact.read,
      contact.write,
      agenda.read,
    ),
    enabled: !!ed && !!visibility[0] && eco.read,
    refetchInterval: 30000,
    gcTime: 0,
    retry: 1,
    queryFn: ({ signal }) =>
      run<Directory>(db.rpc("get_ecosystem", { p_edition_id: ed }).abortSignal(signal)),
  });
}
export function useEcoPortrait(id: string | null, detail: boolean, visible: boolean) {
  const ed = useEditionId(),
    visibility = useDataVisibilityKey();
  return useQuery({
    queryKey: qk.list("eco-portrait", ed, ...visibility, id, detail),
    enabled: !!ed && !!visibility[0] && !!id && visible,
    gcTime: 0,
    retry: false,
    staleTime: 300000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from("eco-portraits")
        .download(id + (detail ? "/detail.webp" : "/thumb.webp"));
      if (error) throw error;
      return data;
    },
  });
}
function useAttendees() {
  const ed = useEditionId(),
    visibility = useDataVisibilityKey(),
    eco = useCan("ecossistema"),
    agenda = useCan("agenda");
  return useQuery({
    queryKey: qk.list("eco-attendees", ed, ...visibility, eco.read, agenda.read),
    staleTime: 30000,
    gcTime: 0,
    enabled: !!ed && !!visibility[0] && agenda.read,
    refetchInterval: 30000,
    retry: 1,
    queryFn: ({ signal }) =>
      run<AgendaPerson[]>(db.rpc("get_eco_attendees", { p_edition_id: ed }).abortSignal(signal)),
  });
}
export const useActivities = () => {
  const attendees = useAttendees();
  const { data: authors } = useProfiles("agenda");
  const ed = useEditionId();
  const visibility = useDataVisibilityKey();
  const agenda = useCan("agenda");
  const project = useMemo(() => {
    const people = new Map((attendees.data ?? []).map((p) => [p.personId!, p]));
    const byProfile = new Map(authors?.map((x) => [x.id as string, x]));
    return (activities: any[]) =>
      activities.map((a) =>
        presentAssignments(
          {
            ...a,
            activity_assignees: a.activity_assignees?.map((row: { profile_id: string }) => ({
              ...row,
              profiles: byProfile.get(row.profile_id),
            })),
          },
          people,
        ),
      );
  }, [attendees.data, authors]);
  const eco = useCan("ecossistema");
  const query = useQuery<any[]>({
    queryKey: qk.list("activities", ed, ...visibility, agenda.read, agenda.write, eco.read),
    select: project,
    enabled: !!ed && !!visibility[0] && agenda.read,
    // A instalação não precisa publicar as tabelas de Agenda no Realtime.
    // O observador só existe enquanto a tela está montada e a aba visível.
    refetchOnWindowFocus: "always",
    refetchOnMount: "always",
    refetchInterval: 30_000,
    retry: 0,
    queryFn: ({ signal }) =>
      run<any[]>(
        readAgendaPages(signal, (from, to) =>
          db
            .from("activities")
            .select(
              "*, activity_categories(id,name), activity_people(person_id,is_primary), activity_assignees(profile_id,is_primary), activity_commissions(commission_id,commissions(id,name,is_coordinating)), activity_versions(id,version,created_at)",
              { count: "exact" },
            )
            .eq("edition_id", ed)
            .order("start_at", { ascending: true, nullsFirst: false })
            .order("id")
            .range(from, to)
            .abortSignal(signal),
        ),
      ),
  });
  const { refetch, isEnabled } = query;
  const account = visibility[0];
  useEffect(() => {
    if (!isEnabled) return;
    // A janela pode voltar ao foco sem um visibilitychange (duas janelas lado a lado).
    const refresh = () => void refetch({ cancelRefetch: false });
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refetch, isEnabled, ed, account]);
  return query;
};

export const useActivityCategories = () => {
  const ed = useEditionId();
  return useList(
    "activity_categories",
    () => db.from("activity_categories").select("*").eq("edition_id", ed).order("name"),
    [ed],
    !!ed,
  );
};

export const useCommissions = () => {
  const ed = useEditionId();
  return useList(
    "commissions",
    () => db.from("commissions").select("*").eq("edition_id", ed).order("name"),
    [ed],
    !!ed,
  );
};

export function useAgendaPeople() {
  const attendees = useAttendees();
  const ed = useEditionId();
  const visibility = useDataVisibilityKey();
  const agenda = useCan("agenda");
  const profiles = useQuery({
    queryKey: qk.list("agenda_people", ed, ...visibility, agenda.read, agenda.write),
    refetchInterval: 30000,
    enabled: !!ed && !!visibility[0] && agenda.read,
    queryFn: ({ signal }) => run<AgendaPerson[]>(db.rpc("get_agenda_people").abortSignal(signal)),
  });
  const data = useMemo(
    () => combinePeople(profiles.data ?? [], attendees.data ?? []),
    [profiles.data, attendees.data],
  );
  return { ...profiles, data, directoryError: attendees.isError };
}

export type ActivityOrigin = { id: string; label: string; detail: string | null };
export function useActivityOrigins(kind: ActivitySource, query: string, id?: string) {
  const ed = useEditionId();
  const { data: me } = useMe();
  // As junções também podem trazer razão social, códigos e referências.
  const scope = Object.values(activitySources).map((source) => !!me?.perms[source.module]?.read);
  const enabled =
    !!ed && !!me?.perms.agenda?.write && !!me.perms[activitySources[kind]?.module]?.read;
  return useQuery({
    queryKey: qk.list(
      "activity_origins",
      ed,
      me?.id,
      me?.roles.includes("admin"),
      scope,
      enabled,
      kind,
      query,
      id,
    ),
    enabled,
    queryFn: ({ signal }) =>
      run<ActivityOrigin[]>(
        db
          .rpc("search_activity_origins", {
            p_edition_id: ed,
            p_kind: kind,
            p_query: query,
            p_id: id ?? null,
          })
          .abortSignal(signal),
      ),
  });
}

export function saveActivity({ includePeople, ...args }: Record<string, unknown>) {
  const parts = splitAssignees(
    String(args.p_primary_assignee ?? ""),
    args.p_assignee_ids as string[],
  );
  if (includePeople) return api.rpc<string>("save_activity_v2", { ...args, ...parts });
  return api.rpc<string>("save_activity", {
    ...args,
    p_primary_assignee: parts.p_primary_assignee,
    p_assignee_ids: parts.p_assignee_ids,
  });
}
export const addEcoEmail = (args: {
  p_edition_id: string;
  p_person: string;
  p_revision: number;
  p_email: string;
}) => api.rpc("eco_add_email", args);
export async function ecoInvitation(args: {
  p_edition_id: string;
  p_person: string;
  p_revision: number;
  p_action: "request" | "approve" | "cancel";
}) {
  if (args.p_action !== "approve") return api.rpc("eco_invitation", args);
  const { approveInvitation } = await import("./ecosystem.functions");
  return approveInvitation({ data: args });
}
export const setActivityStatus = (
  id: string,
  status: "aberta" | "concluida" | "cancelada",
  version: number,
) =>
  api.rpc<number>("set_activity_status", {
    p_activity_id: id,
    p_status: status,
    p_expected_version: version,
  });

// ---------- Documentos ----------
export type DocSearch = {
  scope: "edition" | "general" | "all";
  editionId?: string | null;
  q?: string;
  category?: string;
  collection?: "all" | "recent" | "unlinked";
  linkType?: string;
  uploader?: string;
  from?: string;
  to?: string;
  sort?: "recent" | "name" | "category";
  limit?: number;
  offset?: number;
  entityType?: string;
  entityId?: string;
};
export type DocSearchResult = {
  rows: any[];
  total: number;
  facets: { all: number; recent: number; unlinked: number; categories: Record<string, number> };
};
function searchDocs(p: DocSearch) {
  return run<DocSearchResult>(
    db.rpc("search_documents", {
      p_scope: p.scope,
      p_edition_id: p.editionId ?? null,
      p_q: p.q || null,
      p_category: p.category || null,
      p_collection: p.collection || "all",
      p_link_type: p.linkType || null,
      p_uploader: p.uploader || null,
      p_from: p.from || null,
      p_to: p.to || null,
      p_sort: p.sort || "recent",
      p_limit: p.limit ?? 25,
      p_offset: p.offset ?? 0,
      p_entity_type: p.entityType ?? null,
      p_entity_id: p.entityId ?? null,
    }),
  );
}
export function useDocumentSearch(p: DocSearch, enabled = true) {
  const visibility = useDataVisibilityKey();
  return useQuery({
    queryKey: qk.list("documents", ...visibility, p),
    queryFn: () => searchDocs(p),
    enabled: enabled && (p.scope !== "edition" || !!p.editionId),
    placeholderData: (prev, query) =>
      query?.queryKey[2] === visibility[0] && query?.queryKey[3] === visibility[1]
        ? prev
        : undefined,
  });
}
/** Anexos de um registro: somente a versão vigente de cada documento (mesma regra da central). */
export const useEntityDocuments = (type: string, id?: string, editionId?: string) => {
  const visibility = useDataVisibilityKey();
  return useQuery({
    queryKey: qk.list("documents", "entity", type, id, editionId, ...visibility),
    enabled: !!id,
    queryFn: async () =>
      (
        await searchDocs({
          scope: editionId ? "edition" : "all",
          editionId,
          entityType: type,
          entityId: id,
          limit: 100,
        })
      ).rows,
  });
};
/** Versão vigente de uma cadeia (para seleção fora da página atual). */
export const useCurrentDocument = (rootId?: string) => {
  const visibility = useDataVisibilityKey();
  return useQuery({
    queryKey: qk.list("documents", "current", rootId, ...visibility),
    enabled: !!rootId,
    queryFn: async () => {
      const rows = await run<any[]>(
        db
          .from("documents")
          .select("*, document_links(*)")
          .eq("root_id", rootId)
          .eq("is_current", true)
          .eq("status", "ativo")
          .limit(1),
      );
      return rows[0] ?? null;
    },
  });
};
export const useDocumentLinks = (rootId?: string) => {
  const visibility = useDataVisibilityKey();
  return useQuery({
    queryKey: qk.list("documents", "links", rootId, ...visibility),
    enabled: !!rootId,
    queryFn: async () => {
      const links = await run<any[]>(
        db.from("document_links").select("*").eq("document_id", rootId),
      );
      const labels = await Promise.all(
        links.map((l) =>
          run<string | null>(
            db.rpc("doc_entity_label", { _type: l.entity_type, _id: l.entity_id }),
          ).catch(() => null),
        ),
      );
      return links.map((l, i) => ({ type: l.entity_type, id: l.entity_id, label: labels[i] }));
    },
  });
};
export const useDocumentVersions = (rootId?: string) => {
  const visibility = useDataVisibilityKey();
  return useQuery({
    queryKey: qk.list("documents", "versions", rootId, ...visibility),
    enabled: !!rootId,
    queryFn: () =>
      run<any[]>(
        db
          .from("documents")
          .select("*")
          .eq("root_id", rootId)
          .eq("status", "ativo")
          .order("version", { ascending: false }),
      ),
  });
};
export const updateDocumentMeta = (v: {
  rootId: string;
  title: string;
  description: string;
  category: string;
}) =>
  api.rpc("update_document_meta", {
    p_root_id: v.rootId,
    p_title: v.title,
    p_description: v.description,
    p_category: v.category,
  });
export const linkDocument = (docId: string, type: string, id: string) =>
  api.rpc("link_document", { p_doc_id: docId, p_type: type, p_entity_id: id });
export const unlinkDocument = (docId: string, type: string, id: string) =>
  api.rpc("unlink_document", { p_doc_id: docId, p_type: type, p_entity_id: id });

export function useProfiles(module: Context) {
  const visibility = useDataVisibilityKey(),
    ed = useEditionId(),
    can = useCan(module);
  return useQuery({
    queryKey: qk.list("profiles", module, ed, ...visibility, can.read, can.write),
    enabled: !!visibility[0] && can.read,
    queryFn: ({ signal }) =>
      run<Identity[]>(db.rpc("get_identities", { p_module: module }).abortSignal(signal)),
    staleTime: 20000,
    refetchInterval: 30000,
    gcTime: 0,
  });
}
export type OrganizationChange = {
  task: "position" | "preview" | "confirm" | "end";
  info: Record<string, string | number | null>;
};
type OrganizationView = Pick<Directory, "relations" | "leadership"> & {
  history: {
    id: string;
    evidence: string;
    since: string;
    end?: string;
    parent: string;
    child: string;
  }[];
};
export function useOrganization() {
  const ed = useEditionId(),
    visibility = useDataVisibilityKey();
  return useQuery({
    queryKey: qk.list("organization", ed, ...visibility),
    enabled: !!ed && visibility[1],
    gcTime: 0,
    refetchInterval: 30000,
    queryFn: () =>
      run<OrganizationView>(db.rpc("manage_ecosystem", { ed, task: "view", info: {} })),
  });
}
export function changeOrganization(ed: string, input: OrganizationChange) {
  return api.rpc("manage_ecosystem", { ed, ...input });
}
export function useCentral() {
  const visibility = useDataVisibilityKey(),
    ed = useEditionId();
  return useQuery({
    queryKey: qk.list("central", ed, ...visibility),
    enabled: !!ed && visibility[1],
    refetchInterval: 30000,
    gcTime: 0,
    queryFn: ({ signal }) => run<Roster>(db.rpc("person_directory", { ed }).abortSignal(signal)),
  });
}
export function useDelivery() {
  const admin = useIsAdmin();
  return useQuery({
    queryKey: qk.list("vault", admin),
    enabled: admin,
    queryFn: async () => (await import("./people.functions")).deliveryAvailability(),
    retry: false,
  });
}
export async function personCommand(data: Command): Promise<Result> {
  return (await import("./people.functions")).peopleCommand({ data });
}
export function linkProfile(
  p_edition_id: string,
  p_person: import("./people").PersonId,
  p_revision: number,
  p_profile: import("./people").ProfileId,
  p_evidence: string,
) {
  return api.rpc("eco_link_profile", { p_edition_id, p_person, p_revision, p_profile, p_evidence });
}
export async function requestPasswordRecovery(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: new URL("/portal", location.origin).href,
  });
  if (error) throw Error("Recuperação indisponível.");
}
export async function updateAccess(value: { email: string } | { password: string }) {
  const { error } = await supabase.auth.updateUser(value);
  if (error) throw Error("Alteração recusada. Verifique o endereço ou a política de senha.");
}
export async function pickup() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error("Sessão ausente.");
  const res = await fetch("/api/retirada", {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: { Authorization: "Bearer " + data.session.access_token, "x-confirm-pickup": "1" },
  });
  if (!res.ok) throw Error("Retirada indisponível.");
  return res.text();
}
export function useIdentitySync() {
  const qc = useQueryClient();
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("identidades");
    ch.onmessage = () => {
      void qc.invalidateQueries({
        queryKey: ["db"],
        predicate: (q) =>
          [
            "me",
            "profiles",
            "central",
            "organization",
            "ecosystem",
            "eco-attendees",
            "activities",
            "agenda_people",
          ].includes(String(q.queryKey[1])),
      });
    };
    return () => ch.close();
  }, [qc]);
}
export function identityChanged() {
  if (typeof BroadcastChannel !== "undefined") {
    const ch = new BroadcastChannel("identidades");
    ch.postMessage("refresh");
    ch.close();
  }
}
export const useUserRoles = () => useList("user_roles", () => db.from("user_roles").select("*"));
export const usePermissions = () =>
  useList("role_permissions", () => db.from("role_permissions").select("*"));
export const useTemplates = () =>
  useList("checklist_templates", () =>
    db.from("checklist_templates").select("*").order("created_at"),
  );
export const useAudit = () =>
  useList("audit", () =>
    db.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200),
  );

// ---------- Mutação padronizada ----------
// Após gravação confirmada, invalida todas as consultas do banco: dashboard, mapa e detalhes
// refletem a mesma informação persistida.
export function useDbMutation<V, R = unknown>(
  fn: (v: V) => Promise<R>,
  opts?: { success?: string; onSuccess?: (r: R, v: V) => void },
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: ["db"] });
      // A origem dos expositores deriva das mesmas vendas, mas tem chave própria.
      qc.invalidateQueries({ queryKey: ["origem-expositores"] });
      if (opts?.success) toast.success(opts.success);
      opts?.onSuccess?.(r, v);
    },
    onError: (e) => toast.error("Não foi salvo: " + errMsg(e)),
  });
}

export const api = {
  saveUnitTerminology: async (rows: UnitTerminologyRow[]) =>
    run(
      db.from("unit_terminology").upsert(
        rows.map((r) => ({
          edition_id: r.edition_id,
          segment_key: r.segment_key,
          singular: r.singular.trim(),
          plural: r.plural.trim(),
          article: r.article,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: "edition_id,segment_key" },
      ),
    ),
  previewGuidedSale: (input: GuidedSaleQuoteInput) =>
    run<GuidedSaleQuote>(db.rpc("preview_guided_sale", quoteArguments(input))),
  saveGuidedSale: (input: SaveGuidedSaleInput) =>
    run<GuidedSaleResult>(
      db.rpc("save_guided_sale", {
        ...quoteArguments(input),
        p_quote_fingerprint: input.quoteFingerprint,
        p_company_id: input.companyId ?? null,
        p_company: input.company ?? null,
        p_idempotency_key: input.idempotencyKey,
        p_signature_note: input.signatureNote ?? null,
        p_attachment_id: input.attachmentId ?? null,
      }),
    ),
  completeGuidedSale: (input: CompleteGuidedSaleInput) =>
    run<GuidedSaleResult>(
      db.rpc("complete_guided_sale", {
        p_deal_id: input.dealId,
        p_signature_note: input.signatureNote,
        p_attachment_id: input.attachmentId ?? null,
        p_payment: input.payment ?? null,
      }),
    ),
  attachGuidedSaleContract: (dealId: string, attachmentId: string) =>
    run(
      db.rpc("attach_guided_sale_contract", { p_deal_id: dealId, p_attachment_id: attachmentId }),
    ),
  attestHistoricalSale: (
    dealId: string,
    attachmentId: string | null,
    signedOn: string,
    note: string,
  ) =>
    run<GuidedSaleResult>(
      db.rpc("attest_historical_sale", {
        p_deal_id: dealId,
        p_attachment_id: attachmentId,
        p_signed_on: signedOn,
        p_note: note,
      }),
    ),

  saveCompanyParticipation: (input: SaveCompanyParticipationInput) =>
    run<{
      id: string;
      company_id: string;
      participation_id: string | null;
      version: number | null;
    }>(
      db.rpc("save_company_participation", {
        p_company_id: input.companyId ?? null,
        p_edition_id: input.editionId ?? null,
        p_company: input.company,
        p_occupations: input.occupations ?? null,
        p_expected_company_updated_at: input.expectedCompanyUpdatedAt ?? null,
        p_expected_participation_version: input.expectedParticipationVersion ?? null,
        p_idempotency_key: input.idempotencyKey,
      }),
    ),
  insert: (table: string, row: any) => run<any>(db.from(table).insert(row).select().single()),
  update: (table: string, id: string, patch: any) =>
    run<any>(db.from(table).update(patch).eq("id", id).select().single()),
  remove: (table: string, id: string) => run(db.from(table).delete().eq("id", id)),
  rpc: <T = any>(name: string, args: Record<string, unknown>) => run<T>(db.rpc(name, args)),
  raw: db,
};

// ---------- Arquivos ----------
// Envio em duas fases: o banco reserva o registro pendente e define o caminho; o arquivo é
// enviado ao armazenamento; só então o banco confere o objeto e ativa o documento.
// Em falha antes da ativação, o envio é compensado (objeto e registro pendente próprios).
type Reserved = { id: string; storage_path: string; status: string; version?: number };

function putObject(path: string, file: File, token: string, onProgress?: (p: number) => void) {
  const base = import.meta.env.VITE_SUPABASE_URL as string;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const url = `${base}/storage/v1/object/documents/${path.split("/").map(encodeURIComponent).join("/")}`;
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("apikey", key);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Content-Type", mimeFor(file.name));
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      // 409/400 "Duplicate" = objeto já enviado numa tentativa anterior do mesmo envio.
      if (xhr.status < 300 || /Duplicate|already exists/i.test(xhr.responseText)) resolve();
      else {
        let msg = `Falha no envio (${xhr.status})`;
        try {
          msg = JSON.parse(xhr.responseText).message || msg;
        } catch {
          /* resposta não-JSON */
        }
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error("Conexão interrompida durante o envio."));
    xhr.onabort = () => reject(new Error("Envio cancelado."));
    xhr.send(file);
  });
}

async function completeUpload(r: Reserved, file: File, onProgress?: (p: number) => void) {
  if (r.status === "ativo") return r;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entre novamente.");
  try {
    await putObject(r.storage_path, file, token, onProgress);
  } catch (e) {
    await compensate(r);
    throw e;
  }
  try {
    await api.rpc("finalize_document_upload", { p_id: r.id });
  } catch {
    // Uma nova tentativa de finalização antes de compensar (falha de rede transitória).
    try {
      await api.rpc("finalize_document_upload", { p_id: r.id });
    } catch (e2) {
      await compensate(r);
      throw e2;
    }
  }
  return { ...r, status: "ativo" };
}

async function compensate(r: Reserved) {
  await supabase.storage
    .from("documents")
    .remove([r.storage_path])
    .catch(() => {});
  await api.rpc("cancel_document_upload", { p_id: r.id }).catch(() => {});
}

export async function uploadDocument(args: {
  file: File;
  category: string;
  editionId?: string | null;
  links: { type: string; id: string }[];
  title?: string;
  description?: string;
  idempotencyKey?: string;
  onProgress?: (p: number) => void;
}) {
  const v = validateDocFile(args.file);
  if (v) throw new Error(v);
  const r = await api.rpc<Reserved>("begin_document_upload", {
    p_edition_id: args.editionId ?? null,
    p_name: args.file.name,
    p_title: args.title ?? null,
    p_description: args.description ?? null,
    p_category: args.category,
    p_mime: mimeFor(args.file.name),
    p_size: args.file.size,
    p_links: args.links,
    p_idempotency_key: args.idempotencyKey ?? crypto.randomUUID(),
  });
  return completeUpload(r, args.file, args.onProgress);
}

export async function uploadGuidedSaleAttachment(args: {
  editionId: string;
  file: File;
  idempotencyKey: string;
  onProgress?: (p: number) => void;
}) {
  const issue = validateDocFile(args.file);
  if (issue) throw new Error(issue);
  if (
    !args.file.name.toLowerCase().endsWith(".pdf") ||
    (await args.file.slice(0, 5).text()) !== "%PDF-"
  )
    throw new Error("Anexe um PDF válido.");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entre novamente.");
  const begin = () =>
    api.rpc<Reserved>("begin_guided_sale_attachment", {
      p_edition_id: args.editionId,
      p_name: args.file.name,
      p_mime: "application/pdf",
      p_size: args.file.size,
      p_idempotency_key: args.idempotencyKey,
    });
  const transportFailure = (error: unknown) =>
    !error ||
    typeof error !== "object" ||
    !("code" in error) ||
    !error.code ||
    ["PGRST000", "PGRST001", "PGRST002", "PGRST003"].includes(String(error.code));
  let staged: Reserved;
  try {
    staged = await begin();
  } catch (first) {
    if (!transportFailure(first)) throw first;
    try {
      staged = await begin();
    } catch (second) {
      if (transportFailure(second)) throw new GuidedSaleAttachmentRetry();
      throw second;
    }
  }
  if (staged.status === "ativo") return staged;
  try {
    await putObject(staged.storage_path, args.file, token, args.onProgress);
  } catch (err) {
    // Remove only this upload attempt; its DB row remains pending until the
    // signed/unsigned transaction promotes it.
    try {
      await cancelGuidedSaleAttachment(staged);
    } catch {
      throw new GuidedSaleAttachmentRetry();
    }
    throw err;
  }
  return staged;
}

// ---------- Anexos de venda no menu Contratos (contrato e notas fiscais) ----------
// Reserva por tipo no banco (limite de 10 por venda e tipo), envio ao armazenamento e
// vinculação atômica; em falha antes do vínculo, compensa o próprio envio pendente.
export async function uploadSaleDocument(args: {
  dealId: string;
  kind: SaleDocKind;
  file: File;
  idempotencyKey: string;
  onProgress?: (p: number) => void;
}) {
  const issue = await validateSaleFile(args.file, args.kind);
  if (issue) throw new Error(issue);
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entre novamente.");
  const staged = await api.rpc<Reserved>("begin_guided_sale_document", {
    p_deal_id: args.dealId,
    p_kind: args.kind,
    p_name: args.file.name,
    p_mime: saleDocMime(args.file.name),
    p_size: args.file.size,
    p_idempotency_key: args.idempotencyKey,
  });
  if (staged.status !== "ativo") {
    try {
      await putObject(staged.storage_path, args.file, token, args.onProgress);
    } catch (err) {
      await cancelGuidedSaleAttachment(staged).catch(() => {});
      throw err;
    }
  }
  try {
    return await api.rpc<{ id: string; kind: SaleDocKind }>("attach_guided_sale_document", {
      p_deal_id: args.dealId,
      p_attachment_id: staged.id,
    });
  } catch (err) {
    await cancelGuidedSaleAttachment(staged).catch(() => {});
    throw err;
  }
}

export type SaleAttachmentCount = { deal_id: string; contracts: number; invoices: number };
export function useSaleAttachmentCounts(enabled = true) {
  const { data: me } = useMe();
  const editionId = useEdition().data?.id;
  const admin = me?.roles.includes("admin") === true;
  return useQuery({
    queryKey: qk.list("sale-attachment-counts", editionId, me?.id),
    enabled: enabled && admin && !!editionId,
    queryFn: ({ signal }) =>
      run<SaleAttachmentCount[]>(
        db.rpc("get_sale_attachment_counts", { p_edition_id: editionId }).abortSignal(signal),
      ),
  });
}

export type DocumentSummaryRow = {
  root_id: string;
  kind: "contrato" | "nota_fiscal";
  status: SummaryStatus;
  model: string | null;
  fields: Record<string, SummaryField>;
  warnings: string[];
  error: string | null;
  generated_at: string | null;
  updated_at: string;
};
export function useDocumentSummary(rootId?: string, enabled = true) {
  return useQuery<DocumentSummaryRow | null>({
    queryKey: qk.list("document-summary", rootId),
    enabled: !!rootId && enabled,
    refetchInterval: (q) => {
      const s = (q.state.data as DocumentSummaryRow | null | undefined)?.status;
      return s === "lendo" || s === "fila" ? 3000 : false;
    },
    queryFn: async ({ signal }) =>
      (await run<DocumentSummaryRow | null>(
        db
          .from("document_summaries")
          .select("*")
          .eq("root_id", rootId)
          .abortSignal(signal)
          .maybeSingle(),
      )) ?? null,
  });
}

export async function cancelGuidedSaleAttachment(staged: Pick<Reserved, "id" | "storage_path">) {
  await supabase.storage.from("documents").remove([staged.storage_path]);
  return api.rpc("cancel_guided_sale_attachment", { p_attachment_id: staged.id });
}

export async function uploadDocumentVersion(args: {
  rootId: string;
  expectedVersion: number;
  file: File;
  idempotencyKey?: string;
  onProgress?: (p: number) => void;
}) {
  const v = validateDocFile(args.file);
  if (v) throw new Error(v);
  const r = await api.rpc<Reserved>("begin_document_version", {
    p_root_id: args.rootId,
    p_expected_version: args.expectedVersion,
    p_name: args.file.name,
    p_mime: mimeFor(args.file.name),
    p_size: args.file.size,
    p_idempotency_key: args.idempotencyKey ?? crypto.randomUUID(),
  });
  return completeUpload(r, args.file, args.onProgress);
}

/** URL temporária gerada sob demanda; nunca persistida. */
export async function signedUrl(path: string, seconds = 300, download?: string) {
  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(path, seconds, download ? { download } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

// ===== Notificações da Agenda (push + Google Agenda) =====
export function useGoogleCalendarStatus(enabled = true) {
  return useQuery({
    queryKey: ["db", "google-calendar-status"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_google_calendar_status");
      if (error) throw error;
      return (data as any[])?.[0] ?? null;
    },
    refetchInterval: (q) => {
      const s = (q.state.data as any)?.status;
      return s === "synchronizing" || s === "preparing_calendar" || s === "waiting_authorization"
        ? 3000
        : false;
    },
  });
}

export const notificationsApi = {
  isPushActive: async (token: string) => {
    const active = await run<boolean>(db.rpc("get_my_agenda_push_active", { p_token: token }));
    return active === true;
  },
  registerPushDevice: async (token: string, platform: string) => {
    const { error } = await supabase.rpc("register_push_device", {
      p_token: token,
      p_platform: platform,
      p_user_agent: navigator.userAgent,
    });
    if (error) throw error;
  },
  revokePushDevice: async (token: string, signal?: AbortSignal) => {
    const query = supabase.rpc("revoke_push_device", { p_token: token });
    const { error } = await (signal ? query.abortSignal(signal) : query);
    if (error) throw error;
  },
};

// Financeiro operacional. A projeção já sai filtrada do banco por edição, perfil e módulos.
export function useFinanceLedger() {
  const edition = useEditionId();
  const { data: me } = useMe();
  const scope = ["financeiro", "contratos", "empresas", "mapa", "comercial"].map(
    (k) => !!me?.perms[k]?.read,
  );
  return useQuery({
    queryKey: qk.list("finance-ledger", edition, me?.id, me?.roles.includes("admin"), ...scope),
    enabled: !!edition && !!me && scope[0],
    retry: 1,
    gcTime: 0,
    refetchOnMount: "always",
    refetchInterval: 60_000,
    queryFn: ({ signal }) =>
      run<import("@/features/finance/model").FinanceLedger>(
        db.rpc("get_finance_ledger", { p_edition_id: edition }).abortSignal(signal),
      ),
  });
}

export function useFinanceSchedule() {
  const edition = useEditionId();
  return useDbMutation(
    (input: import("@/features/finance/model").ScheduleCommand) =>
      run<string>(
        db.rpc("finance_schedule_sale", {
          p_edition_id: edition,
          p_contract_id: input.contractId,
          p_request_id: input.requestId,
          p_schedule: input.schedule,
          p_evidence: input.evidence,
        }),
      ),
    { success: "Parcelas lançadas" },
  );
}
export function useFinanceReceipt() {
  const edition = useEditionId();
  return useDbMutation(
    (input: import("@/features/finance/model").ReceiptCommand) =>
      run<string>(
        db.rpc("finance_receive_installment", {
          p_edition_id: edition,
          p_installment_id: input.installmentId,
          p_request_id: input.requestId,
          p_paid_on: input.paidOn,
          p_expected_paid: input.expectedPaid,
          p_received: input.received,
          p_discount: input.discount,
          p_method: input.method,
          p_note: input.note,
        }),
      ),
    { success: "Recebimento conferido" },
  );
}
