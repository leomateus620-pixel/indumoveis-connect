import { ControlSummary } from "./ControlSummary";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, Layers3 } from "lucide-react";
import { ErrorBox, NativeSelect, Restricted } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCommercialDetails, useCommercialOverview, useEdition, useMe } from "@/lib/api";
import type { CommercialSegmentKey } from "@/lib/commercial";
import type { CommercialDashboardSearch } from "@/routes/_authenticated/_app/dashboard-comercial";
import { dashboardRows, canFilterIssue, moveToResults, unitIssues } from "./presentation";
import { SalesHistory, SegmentComparison } from "./DashboardCharts";
import { DashboardLots } from "./DashboardLots";
import { DashboardImportReview, DashboardSales } from "./DashboardSales";
import { DashboardMetrics, Movement, QualityLinks, type UnitJump } from "./DashboardMetrics";
import "./commercial-dashboard.css";

function DashboardLoading() {
  return (
    <div className="cd-loading" role="status" aria-label="Carregando indicadores comerciais">
      <span className="sr-only">Carregando indicadores comerciais</span>
    </div>
  );
}

export function CommercialDashboard({
  search,
  onSearch,
}: {
  search: CommercialDashboardSearch;
  onSearch: (patch: Partial<CommercialDashboardSearch>, replace?: boolean) => void;
}) {
  const me = useMe();
  const edition = useEdition();
  const perms = me.data?.perms;
  const allowed = !!(
    me.data?.roles.includes("admin") &&
    perms?.mapa?.read &&
    perms?.comercial?.read
  );
  const overview = useCommercialOverview(allowed);
  const details = useCommercialDetails(search.segmento, allowed);
  const snapshot = overview.data;
  const segments = snapshot?.segments ?? [];
  const segment = segments.find((s) => s.key === search.segmento);
  const aggregate = search.segmento ? segment : snapshot?.overall;
  const financial = !!(snapshot?.financial && perms?.financeiro?.read);
  const contracts = !!perms?.contratos?.read;
  const companies = !!perms?.empresas?.read;
  const title = useRef<HTMLHeadingElement>(null);
  const explorer = useRef<HTMLHeadingElement>(null);
  const data = useMemo(
    () => dashboardRows(details.data, companies, contracts),
    [details.data, companies, contracts],
  );
  const issues = useMemo(() => (data ? unitIssues(data.lots, financial) : {}), [data, financial]);
  const canReview = companies && contracts && !!data?.sales;
  const issue =
    search.pendencia && canFilterIssue(search.pendencia, financial) ? search.pendencia : undefined;
  const requested = search.venda
    ? "vendas"
    : search.lote
      ? "unidades"
      : (search.aba ?? (search.situacao || issue ? "unidades" : "vendas"));
  const tab =
    (!data?.sales && requested === "vendas") || (requested === "conciliacao" && !canReview)
      ? "unidades"
      : requested;
  const scope = segment?.label ?? "Todos os segmentos";
  const [jump, setJump] = useState(0);
  const requestedFocus = useRef<"unidades" | "vendas" | null>(null);
  useLayoutEffect(() => {
    if (!requestedFocus.current || !data || tab !== requestedFocus.current || !explorer.current)
      return;
    moveToResults(explorer.current);
    requestedFocus.current = null;
  }, [jump, tab, data]);
  const reset = { lote: undefined, venda: undefined };
  function changeSegment(segmento?: CommercialSegmentKey) {
    requestedFocus.current = null;
    onSearch({ ...reset, segmento });
    requestAnimationFrame(() => moveToResults(title.current));
  }
  const units: UnitJump = (situacao, pendencia) => {
    requestedFocus.current = "unidades";
    setJump((v) => v + 1);
    onSearch({ ...reset, aba: "unidades", situacao, pendencia });
  };
  function sales(importadas?: boolean) {
    requestedFocus.current = "vendas";
    setJump((v) => v + 1);
    onSearch({ ...reset, aba: "vendas", importadas });
  }

  if (me.isError) return <ErrorBox error={me.error} onRetry={() => void me.refetch()} />;
  if (me.isPending) return <DashboardLoading />;
  if (!allowed) return <Restricted />;
  if (edition.isError)
    return <ErrorBox error={edition.error} onRetry={() => void edition.refetch()} />;
  if (edition.isSuccess && !edition.data) return <Restricted text="Nenhuma edição ativa." />;
  if (overview.isError && !snapshot)
    return <ErrorBox error={overview.error} onRetry={() => void overview.refetch()} />;
  if (!snapshot) return <DashboardLoading />;

  return (
    <div className="cd-page">
      <header className="cd-heading">
        <h1 ref={title} tabIndex={-1}>
          {segment?.label ?? "Panorama de vendas"}
        </h1>
        <label className="cd-segment-filter">
          <Layers3 size={18} aria-hidden="true" />
          <NativeSelect
            id="cd-segment-filter"
            aria-label="Segmento"
            value={search.segmento ?? ""}
            onChange={(e) => changeSegment(segments.find((s) => s.key === e.target.value)?.key)}
          >
            <option value="">Todos os segmentos</option>
            {segments.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        {!!aggregate?.total && (
          <Button type="button" className="cd-jump" onClick={() => units()}>
            Ver unidades <ArrowDown aria-hidden="true" />
          </Button>
        )}
      </header>
      {overview.isError && (
        <ErrorBox error={overview.error} onRetry={() => void overview.refetch()} />
      )}
      {aggregate?.total ? (
        <>
          <DashboardMetrics
            data={aggregate}
            financial={financial}
            contracts={contracts}
            totals={data?.totals}
            pending={details.isPending}
            onUnits={units}
            onSales={data?.sales ? () => sales() : undefined}
            sales={data?.sales?.length}
          />
          <QualityLinks issues={issues} onUnits={units} />
          {data && tab !== "unidades" && (
            <ControlSummary lots={data.lots} financial={financial} unlinked={data.unlinked} />
          )}
        </>
      ) : (
        <div className="cd-no-inventory" role="status">
          <strong>Sem inventário comercial confirmado</strong>
          <span>A ocupação fica em aberto até a confirmação das unidades.</span>
          {search.segmento && (
            <button className="cd-text-button" type="button" onClick={() => changeSegment()}>
              <ArrowLeft size={17} aria-hidden="true" /> Ver toda a edição
            </button>
          )}
        </div>
      )}
      {details.isError && <ErrorBox error={details.error} onRetry={() => void details.refetch()} />}
      <SegmentComparison segments={segments} selected={search.segmento} onSelect={changeSegment} />
      {!!aggregate?.total && financial && (
        <Movement data={aggregate} totals={data?.totals} contracts={contracts} />
      )}
      {snapshot.activity && data && !!aggregate?.total && (
        <SalesHistory
          events={data.events}
          onImported={
            data.sales?.some((s) => s.origin === "historical") ? () => sales(true) : undefined
          }
        />
      )}
      {details.isPending && <DashboardLoading />}
      {data && (!!aggregate?.total || canReview || search.lote || search.venda) && (
        <section className="cd-explorer" aria-labelledby="cd-results-title">
          <h2 ref={explorer} id="cd-results-title" tabIndex={-1}>
            {tab === "vendas" ? "Vendas" : tab === "unidades" ? "Unidades" : "Conciliação"} ·{" "}
            {scope}
          </h2>
          <Tabs
            value={tab}
            onValueChange={(value) =>
              onSearch({ ...reset, aba: value as CommercialDashboardSearch["aba"] })
            }
          >
            <TabsList aria-label="Explorar dados comerciais">
              {data.sales && (
                <TabsTrigger value="vendas">
                  Vendas <span>{data.sales.length}</span>
                </TabsTrigger>
              )}
              <TabsTrigger value="unidades">
                Unidades <span>{data.lots.length}</span>
              </TabsTrigger>
              {canReview && <TabsTrigger value="conciliacao">Conciliação</TabsTrigger>}
            </TabsList>
            {data.sales && (
              <TabsContent value="vendas">
                <DashboardSales
                  key={`${scope}-${jump}`}
                  sales={data.sales}
                  lots={data.lots}
                  financial={financial && contracts}
                  companies={companies}
                  contracts={contracts}
                  selected={search.venda}
                  imported={search.importadas}
                  onImported={(importadas) => onSearch({ importadas })}
                  onSelect={(venda) => onSearch({ venda, lote: undefined, aba: "vendas" }, !venda)}
                />
              </TabsContent>
            )}
            <TabsContent value="unidades">
              <DashboardLots
                unlinked={data.unlinked}
                key={`${scope}-${jump}`}
                lots={data.lots}
                segments={segments}
                status={search.situacao}
                issue={issue}
                selected={search.lote}
                financial={financial}
                onFilter={(situacao, pendencia) =>
                  onSearch({ ...reset, situacao, pendencia, aba: "unidades" })
                }
                onSelect={(lote) => onSearch({ lote, venda: undefined, aba: "unidades" }, !lote)}
              />
            </TabsContent>
            {canReview && (
              <TabsContent value="conciliacao">
                <p>Dados de área, preço e classificação no recorte selecionado.</p>
                {Object.values(issues).some(Boolean) ? (
                  <QualityLinks issues={issues} onUnits={units} />
                ) : (
                  <p>Sem pendências de cadastro neste recorte.</p>
                )}
                <DashboardImportReview />
              </TabsContent>
            )}
          </Tabs>
        </section>
      )}
    </div>
  );
}
