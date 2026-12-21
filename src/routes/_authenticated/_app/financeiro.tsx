import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loading, Restricted, ErrorBox } from "@/components/app/ui";
import { useCan, useFinanceLedger, useIsAdmin } from "@/lib/api";
import { FinanceWorkspace } from "@/features/finance/FinanceWorkspace";

export const Route = createFileRoute("/_authenticated/_app/financeiro")({
  validateSearch: (s: Record<string, unknown>): { view?: string; contract?: string } => ({
    view: typeof s.view === "string" ? s.view : undefined,
    contract: typeof s.contract === "string" ? s.contract : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Financeiro Operacional — Sistema Indumóveis" },
      { name: "description", content: "Parcelas, vencimentos e pagamentos registrados." },
      { property: "og:title", content: "Financeiro Operacional — Sistema Indumóveis" },
      { property: "og:description", content: "Parcelas, vencimentos e pagamentos registrados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FinanceiroPage,
});

function FinanceiroPage() {
  const can = useCan("financeiro");
  const admin = useIsAdmin();
  const { view, contract } = Route.useSearch();
  const navigate = useNavigate({ from: "/financeiro" });
  const query = useFinanceLedger();
  if (!can.read)
    return (
      <Restricted text="Informações financeiras são visíveis apenas para perfis autorizados." />
    );
  if (query.isError) return <ErrorBox error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  return (
    <FinanceWorkspace
      ledger={query.data}
      view={view}
      selected={contract}
      admin={admin}
      canWrite={can.write}
      onSelect={(id) =>
        void navigate({
          to: ".",
          search: (prev) => ({ ...prev, contract: id }),
          replace: !!contract,
        })
      }
      onFilter={(filter) =>
        void navigate({
          to: ".",
          search: (prev) => ({ ...prev, view: filter, contract: undefined }),
          replace: true,
        })
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isFetching}
    />
  );
}
