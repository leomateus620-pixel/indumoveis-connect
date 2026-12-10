import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Files, Search } from "lucide-react";
import { DirectoryFilter } from "@/components/app/DirectoryFilter";
import { CompanyLogo } from "@/components/app/companies/CompanyLogo";
import "@/components/app/companies/companies.css";
import { ContractStateIcon } from "@/components/app/contracts/ContractStateIcon";
import { ContractSpaces } from "@/components/app/contracts/ContractSpaces";
import { useAppHeaderCommands } from "@/components/app/AppHeaderContext";
import { Input } from "@/components/ui/input";
import { EmptyState, Loading, ErrorBox, Restricted, StatusBadge } from "@/components/app/ui";
import {
  useCommercialDetails,
  useContracts,
  useCan,
  useEdition,
  useSaleAttachmentCounts,
} from "@/lib/api";
import { SaleDocumentsBlock } from "@/components/app/contracts/SaleDocuments";
import { useCommercialSaleMode } from "@/features/guided-sales/sale-mode-context";
import { CONTRACT_STATUS, brl, fmtDate } from "@/lib/format";
import { companySearchText } from "@/lib/company-exhibitors";

export const Route = createFileRoute("/_authenticated/_app/contratos/")({
  head: () => ({
    meta: [
      { title: "Contratos — Sistema Indumóveis" },
      { name: "description", content: "Rascunhos, emissão, versões e assinaturas." },
      { property: "og:title", content: "Contratos — Sistema Indumóveis" },
      { property: "og:description", content: "Rascunhos, emissão, versões e assinaturas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContratosPage,
});

const filters = [
  ["", "Todos"],
  ["elaboracao", "Em elaboração"],
  ["emitido", "Emitido"],
  ["assinado", "Assinado"],
  ["cancelado", "Cancelado"],
] as const;

function ContratosPage() {
  const can = useCan("contratos");
  const edition = useEdition().data;
  const documents = useCan("documentos");
  const saleMode = useCommercialSaleMode();
  const query = useContracts();
  const contracts = query.data ?? [];
  const records = useCommercialDetails(
    undefined,
    can.read &&
      documents.read &&
      !!saleMode?.canUse &&
      contracts.some((c) => c.current_version === 0 && c.status === "elaboracao"),
  );
  const counts = useSaleAttachmentCounts(documents.read && !!saleMode?.canUse);
  const countMap = new Map(counts.data?.map((r) => [r.deal_id, r]));
  const documentStates = new Map(records.data?.sales?.map((sale) => [sale.id, sale.documentState]));
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const term = companySearchText(q.trim());
  const rows = contracts.filter(
    (c) =>
      (!status || c.status === status) &&
      [c.number ?? "Venda coletiva", c.companies?.trade_name, c.companies?.legal_name].some(
        (value) => value && companySearchText(value).includes(term),
      ),
  );
  useAppHeaderCommands({
    route: "/contratos",
    layout: "page",
    commands: (
      <div className="directory-toolbar">
        <div className="directory-title-row">
          <h1 className="directory-heading">Contratos</h1>
          {can.read && query.isSuccess && (
            <span role="status" className="directory-count">
              {rows.length} {rows.length === 1 ? "contrato" : "contratos"}
            </span>
          )}
        </div>
        {can.read && (
          <div className="directory-filter-row">
            <div className="directory-search">
              <Search aria-hidden />
              <Input
                type="search"
                aria-label="Buscar por empresa ou número"
                placeholder="Empresa ou número do contrato"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="directory-filter-group" role="group" aria-label="Situação do contrato">
              {filters.map(([key, label]) => (
                <DirectoryFilter
                  key={key}
                  label={label}
                  icon={key ? <ContractStateIcon state={key} /> : <Files aria-hidden />}
                  selected={status === key}
                  onClick={() => setStatus(key)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    ),
  });
  if (!can.read) return <Restricted />;
  if (query.isLoading) return <Loading />;
  if (query.isError) return <ErrorBox error={query.error} onRetry={() => void query.refetch()} />;
  if (!rows.length)
    return (
      <EmptyState
        title="Nenhum contrato encontrado"
        text={
          q || status
            ? "Ajuste a busca ou a situação selecionada."
            : "Os contratos preparados em Comercialização aparecem aqui."
        }
      />
    );
  return (
    <>
      <div className="contract-register" aria-label="Contratos encontrados">
        <div className="contract-head" aria-hidden>
          <span>Empresa e contrato</span>
          <span>Espaços</span>
          <span>Valor e criação</span>
          <span>Situação</span>
        </div>
        {rows.map((c) => {
          const imported = c.status === "elaboracao" && c.current_version === 0;
          const state = documents.read && documentStates.get(c.deal_id);
          const known = state === "pending_document" || state === "document_review";
          const hasFile = state === "document_review";
          return (
            <article key={c.id} className="contract-entry">
              <div className="contract-owner">
                <CompanyLogo identity={c.companies} year={edition?.year} />
                <div>
                  <Link
                    aria-label={`Abrir contrato ${c.number ?? "da venda coletiva"} de ${c.companies?.trade_name || c.companies?.legal_name || "empresa"}`}
                    to="/contratos/$id"
                    params={{ id: c.id }}
                  >
                    {c.companies?.trade_name || c.companies?.legal_name || "Ver contrato"}
                  </Link>
                  <span className="contract-ref">{c.number ?? "Venda coletiva"}</span>
                </div>
              </div>
              <ContractSpaces spaces={c.contract_spaces ?? []} />
              <div className="contract-metric">
                {brl(c.total_cents)}
                <small>{fmtDate(c.created_at)}</small>
              </div>
              <div className="contract-docs-cell">
                <div className="contract-status">
                  {imported && known ? (
                    <>
                      <span className="contract-status-label">
                        {hasFile ? "Em conferência" : "Documento pendente"}
                      </span>
                    </>
                  ) : (
                    <StatusBadge map={CONTRACT_STATUS} value={c.status} />
                  )}
                </div>
                {documents.read &&
                  saleMode?.canUse &&
                  counts.isSuccess &&
                  (imported || countMap.has(c.deal_id)) && (
                    <>
                      <SaleDocumentsBlock
                        compact
                        dealId={c.deal_id}
                        kind="contrato"
                        label={c.companies?.trade_name || c.number || undefined}
                        count={countMap.get(c.deal_id)?.contracts ?? 0}
                        canAttach={c.status !== "cancelado"}
                      />
                      <SaleDocumentsBlock
                        compact
                        dealId={c.deal_id}
                        kind="nota_fiscal"
                        label={c.companies?.trade_name || c.number || undefined}
                        count={countMap.get(c.deal_id)?.invoices ?? 0}
                        canAttach={c.status !== "cancelado"}
                      />
                    </>
                  )}
              </div>
            </article>
          );
        })}
      </div>
      {records.isError && <ErrorBox error={records.error} onRetry={() => void records.refetch()} />}
    </>
  );
}
