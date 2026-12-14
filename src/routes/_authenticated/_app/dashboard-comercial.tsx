import { createFileRoute } from "@tanstack/react-router";
import {
  commercialSegmentKeys,
  type CommercialLotStatus,
  type CommercialSegmentKey,
} from "@/lib/commercial";

import type { UnitIssue } from "@/features/commercial-dashboard/presentation";

export type CommercialDashboardSearch = {
  segmento?: CommercialSegmentKey;
  situacao?: CommercialLotStatus;
  aba?: "vendas" | "unidades" | "conciliacao";
  pendencia?: UnitIssue;
  importadas?: boolean;
  lote?: string;
  venda?: string;
};

const tabs = ["vendas", "unidades", "conciliacao"] as const;
const issues = ["metragem", "preco", "disponivel", "esquina"] as const;
const lotStatuses = ["vendido", "reservado", "em_negociacao", "disponivel", "bloqueado"] as const;

function id(value: unknown) {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
    ? value.toLowerCase()
    : undefined;
}

export const Route = createFileRoute("/_authenticated/_app/dashboard-comercial")({
  validateSearch: (search: Record<string, unknown>): CommercialDashboardSearch => ({
    segmento: commercialSegmentKeys.find((key) => key === search.segmento),
    situacao: lotStatuses.find((status) => status === search.situacao),
    aba: tabs.find((tab) => tab === search.aba),
    pendencia: issues.find((issue) => issue === search.pendencia),
    importadas: search.importadas === true || search.importadas === "true" ? true : undefined,
    lote: id(search.venda) ? undefined : id(search.lote),
    venda: id(search.venda),
  }),
  head: () => ({
    meta: [
      { title: "Dashboard Comercial — Sistema Indumóveis" },
      {
        name: "description",
        content: "Acompanhe vendas, disponibilidade e valores por segmento da edição.",
      },
    ],
  }),
});
