import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  Loader2,
  Lock,
  MapPin,
  Search,
  X,
} from "lucide-react";
import { useCan, useCompanyEditions } from "@/lib/api";
import { editionLabel } from "@/lib/company-exhibitors";
import {
  armCompaniesScroll,
  companiesReturnSearch,
  formatCnpj,
  ORIGIN_STATUS_LABEL,
  type OriginCompany,
  type OriginOverview,
  type OriginPoint,
  type OriginSearch,
} from "./model";
import { OriginMap, type OriginLayers } from "./OriginMap";
import { ParkArrival } from "./ParkArrival";
import { useOriginCompanies, useOriginOverview, useOriginRoutes } from "./queries";
import type { OriginRoute } from "./routes";
import { BASEMAP_SOURCE } from "./basemap";
import "./origin.css";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const percent = (part: number, total: number) =>
  `${((part / total) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const km = (value: number) => `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;

export function OriginPage({
  search,
  onSearch,
}: {
  search: OriginSearch;
  onSearch: (patch: Partial<OriginSearch>) => void;
}) {
  const companies = useCan("empresas");
  const commercial = useCan("comercial");
  const allowed = companies.read && commercial.read;
  const editionsQuery = useCompanyEditions();
  const editions = useMemo(() => editionsQuery.data ?? [], [editionsQuery.data]);
  const edition =
    editions.find((item) => item.id === search.edition) ??
    (!search.edition ? (editions.find((item) => item.is_active) ?? editions[0]) : undefined);
  const signedOnly = !!search.assinadas;
  const overviewQuery = useOriginOverview(allowed ? edition?.id : undefined, signedOnly);
  const overview = overviewQuery.data;
  const [layers, setLayers] = useState<OriginLayers>({
    municipios: true,
    conexoes: true,
    rotas: false,
  });
  const routesQuery = useOriginRoutes(
    allowed ? edition?.id : undefined,
    signedOnly,
    layers.rotas && !!overview?.points.some((point) => !point.isHost),
  );
  const routes = routesQuery.data?.routes ?? [];
  const selected = overview?.points.find((point) => point.ibge === search.m);
  const target = selected
    ? { ibge: selected.ibge }
    : search.fila
      ? ({ queue: true } as const)
      : null;
  const listQuery = useOriginCompanies(allowed ? edition?.id : undefined, signedOnly, target);

  const [sheet, setSheet] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = (patch: Partial<OriginSearch>) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSheet(true);
    onSearch(patch);
  };
  const close = () => {
    onSearch({ m: undefined, fila: undefined });
    const back = opener.current;
    requestAnimationFrame(() => (back?.isConnected ? back : heading.current)?.focus());
  };
  const detail = !!target;
  useEffect(() => {
    if (detail) heading.current?.focus();
  }, [detail, search.m, search.fila]);

  const back = companiesReturnSearch({ ...search, edition: edition?.id });
  const queueTotal = overview?.queue.reduce((sum, item) => sum + item.count, 0) ?? 0;

  return (
    <div className="ox" data-sheet={sheet || undefined}>
      <header className="ox-head">
        <Link to="/empresas" search={back} className="ox-back" onClick={armCompaniesScroll}>
          <ArrowLeft aria-hidden /> Empresas
        </Link>
        <div className="ox-title">
          <p className="ox-eyebrow">Empresas / Expositores</p>
          <h1>Origem dos expositores</h1>
        </div>
        <div className="ox-controls">
          <label className="ox-select">
            <span className="sr-only">Edição</span>
            <select
              value={edition?.id ?? ""}
              disabled={!editions.length}
              onChange={(event) =>
                onSearch({ edition: event.target.value, m: undefined, fila: undefined })
              }
            >
              {!edition && <option value="">Selecione a edição</option>}
              {editions.map((item) => (
                <option key={item.id} value={item.id}>
                  {editionLabel(item)}
                </option>
              ))}
            </select>
          </label>
          <div className="ox-segment" role="group" aria-label="Recorte comercial">
            <button
              type="button"
              aria-pressed={!signedOnly}
              onClick={() => onSearch({ assinadas: undefined, m: undefined, fila: undefined })}
            >
              Vendas registradas
            </button>
            <button
              type="button"
              aria-pressed={signedOnly}
              onClick={() => onSearch({ assinadas: true, m: undefined, fila: undefined })}
            >
              Somente assinadas
            </button>
          </div>
        </div>
      </header>

      {!allowed ? (
        <div className="ox-state" role="alert">
          <Lock aria-hidden />
          <div>
            <strong>Acesso restrito</strong>
            <p>
              A origem dos expositores exige leitura de Empresas e do Comercial. Fale com um
              administrador se precisar deste acesso.
            </p>
          </div>
        </div>
      ) : overviewQuery.isError ? (
        <div className="ox-state" role="alert">
          <CircleAlert aria-hidden />
          <div>
            <strong>Não foi possível carregar a origem dos expositores.</strong>
            <p>{overviewQuery.error instanceof Error ? overviewQuery.error.message : ""}</p>
            <button
              type="button"
              className="ox-button"
              onClick={() => void overviewQuery.refetch()}
            >
              Tentar novamente
            </button>
          </div>
        </div>
      ) : !overview ? (
        <div className="ox-state" role="status">
          <Loader2 className="ox-spin" aria-hidden /> Carregando origens…
        </div>
      ) : (
        <>
          <Summary overview={overview} />
          <Kpis overview={overview} />
          <div className="ox-body">
            <section className="ox-map" aria-label="Mapa analítico">
              <div className="ox-layers" role="group" aria-label="Camadas do mapa">
                {(
                  [
                    ["municipios", "Municípios"],
                    ["conexoes", "Conexões"],
                    ["rotas", "Rotas rodoviárias"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="switch"
                    aria-checked={layers[key]}
                    data-layer={key}
                    onClick={() => setLayers((current) => ({ ...current, [key]: !current[key] }))}
                  >
                    <i aria-hidden /> {label}
                  </button>
                ))}
              </div>
              <OriginMap
                points={overview.points}
                host={overview.host}
                selected={selected?.ibge}
                layers={layers}
                routes={routes}
                onSelect={(ibge) => open({ m: ibge, fila: undefined })}
              />
              <LayerNotes
                layers={layers}
                loading={routesQuery.isFetching}
                failed={routesQuery.isError || !!routesQuery.data?.unavailable}
                routes={routes}
                attribution={routesQuery.data?.attribution}
                onRetry={() => void routesQuery.refetch()}
              />
              <p className="ox-credit">
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                  © OpenStreetMap contributors
                </a>
                <span>
                  Municípios: {overview.municipalSource ?? "IBGE · sedes municipais"} · Base:{" "}
                  {BASEMAP_SOURCE}
                </span>
              </p>
            </section>

            <aside className="ox-panel" aria-label="Municípios de origem">
              <button
                type="button"
                className="ox-sheet-handle"
                aria-expanded={sheet}
                onClick={() => setSheet((value) => !value)}
              >
                <ChevronUp aria-hidden />
                {selected
                  ? `${selected.name}/${selected.state}`
                  : search.fila
                    ? "Sem origem confirmada"
                    : plural(overview.points.length, "município", "municípios")}
              </button>
              <div className="ox-panel-body">
                {selected ? (
                  <Detail
                    point={selected}
                    hostKnown={!!overview.host}
                    route={routes.find((route) => route.ibge === selected.ibge)}
                    routesOn={layers.rotas}
                    routesBusy={routesQuery.isFetching}
                    rows={listQuery.data}
                    loading={listQuery.isPending}
                    error={listQuery.isError}
                    onRetry={() => void listQuery.refetch()}
                    onClose={close}
                    heading={heading}
                    back={back}
                  />
                ) : search.fila ? (
                  <Queue
                    overview={overview}
                    rows={listQuery.data}
                    loading={listQuery.isPending}
                    error={listQuery.isError}
                    onRetry={() => void listQuery.refetch()}
                    onClose={close}
                    heading={heading}
                    back={back}
                  />
                ) : (
                  <Ranking
                    overview={overview}
                    queueTotal={queueTotal}
                    onSelect={(ibge) => open({ m: ibge, fila: undefined })}
                    onQueue={() => open({ fila: true, m: undefined })}
                  />
                )}
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function Summary({ overview }: { overview: OriginOverview }) {
  if (overview.evidence === "none")
    return (
      <p className="ox-summary" role="status">
        <strong>Ausência de evidência comercial.</strong> A edição {overview.edition.year} não tem
        vendas comparáveis registradas no sistema. Isso não significa zero expositores: apenas não
        há registros para localizar.
      </p>
    );
  return (
    <p className="ox-summary" role="status">
      <strong className="tnum">
        {plural(overview.registered, "venda registrada", "vendas registradas")}
      </strong>
      {" · "}
      <span className="tnum">{overview.draft}</span> em elaboração
      {overview.edition.historical || overview.draft ? " (importação histórica)" : ""}
      {" · "}
      <span className="tnum">{overview.signed}</span>{" "}
      {overview.signed === 1 ? "assinada" : "assinadas"} com assinatura confirmada
      {overview.restricted > 0 && (
        <>
          {" · "}
          {plural(overview.restricted, "venda restrita", "vendas restritas")} ao administrador fora
          desta visão
        </>
      )}
      {overview.evidence === "unsigned" && (
        <>
          <br />
          <strong>Nenhuma venda com assinatura confirmada nesta edição.</strong> O recorte "Somente
          assinadas" está sem evidência; contratos em elaboração não são promovidos a assinados.
        </>
      )}
    </p>
  );
}

function Kpis({ overview }: { overview: OriginOverview }) {
  const ok = overview.evidence === "ok";
  const none = "—";
  const items = [
    {
      label: "Municípios",
      value: ok ? String(overview.points.length) : none,
      note: ok ? plural(overview.uniqueCnpjs, "CNPJ único", "CNPJs únicos") : "Sem evidência",
    },
    {
      label: "Santa Rosa",
      value: ok ? String(overview.hostSales) : none,
      note:
        ok && overview.resolved
          ? `${percent(overview.hostSales, overview.resolved)} das localizadas`
          : "Sem evidência",
      host: true,
    },
    {
      label: "Fora de Santa Rosa",
      value: ok ? String(overview.outsideSales) : none,
      note: ok
        ? plural(overview.points.filter((point) => !point.isHost).length, "município", "municípios")
        : "Sem evidência",
    },
    {
      label: "UFs",
      value: ok ? String(overview.states.length) : none,
      note: ok ? overview.states.join(" · ") || "Nenhuma localizada" : "Sem evidência",
    },
    {
      label: "Cobertura",
      value: ok ? percent(overview.resolved, overview.eligible) : none,
      note: ok
        ? `${overview.resolved} de ${plural(overview.eligible, "venda elegível", "vendas elegíveis")}`
        : "Sem vendas elegíveis",
    },
  ];
  return (
    <dl className="ox-kpis">
      {items.map((item) => (
        <div key={item.label} data-host={item.host || undefined}>
          <dt>{item.label}</dt>
          <dd className="tnum">{item.value}</dd>
          <dd className="ox-kpi-note">{item.note}</dd>
        </div>
      ))}
    </dl>
  );
}

function LayerNotes({
  layers,
  loading,
  failed,
  routes,
  attribution,
  onRetry,
}: {
  layers: OriginLayers;
  loading: boolean;
  failed: boolean;
  routes: OriginRoute[];
  attribution?: string | undefined;
  onRetry: () => void;
}) {
  const ok = routes.filter((route) => route.status === "ok").length;
  const none = routes.filter((route) => route.status === "sem_rota").length;
  return (
    <div className="ox-notes">
      {layers.conexoes && (
        <p>
          <i className="ox-key ox-key-link" aria-hidden /> <strong>Conexões:</strong> traços
          ilustrativos em linha reta (distância geodésica) até a sede de Santa Rosa. Não representam
          estrada.
        </p>
      )}
      {layers.rotas && (
        <p role="status">
          <i className="ox-key ox-key-road" aria-hidden /> <strong>Rotas rodoviárias:</strong>{" "}
          {loading ? (
            "calculando trajetos estimados…"
          ) : failed && !ok ? (
            <>
              serviço de rotas indisponível no momento. Nenhuma distância rodoviária é exibida.{" "}
              <button type="button" className="ox-inline" onClick={onRetry}>
                Tentar novamente
              </button>
            </>
          ) : (
            <>
              {plural(ok, "trajeto estimado", "trajetos estimados")} da sede municipal ao acesso do
              parque
              {none > 0 &&
                ` · ${plural(none, "município sem rota calculada", "municípios sem rota calculada")}`}
              {failed && (
                <>
                  {" · parte indisponível "}
                  <button type="button" className="ox-inline" onClick={onRetry}>
                    Tentar novamente
                  </button>
                </>
              )}
              {attribution ? ` · ${attribution}` : ""}
            </>
          )}
        </p>
      )}
    </div>
  );
}

function Ranking({
  overview,
  queueTotal,
  onSelect,
  onQueue,
}: {
  overview: OriginOverview;
  queueTotal: number;
  onSelect: (ibge: string) => void;
  onQueue: () => void;
}) {
  const [term, setTerm] = useState("");
  const rows = overview.points.filter((point) =>
    fold(`${point.name} ${point.state}`).includes(fold(term.trim())),
  );
  const max = Math.max(1, ...overview.points.map((point) => point.sales));
  return (
    <>
      <h2 className="ox-panel-title">Ranking por município</h2>
      <label className="ox-search">
        <Search aria-hidden />
        <span className="sr-only">Buscar município</span>
        <input
          type="search"
          placeholder="Buscar município"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
      </label>
      {overview.evidence !== "ok" ? (
        <p className="ox-empty">
          {overview.evidence === "none"
            ? "Sem evidência comercial nesta edição: não há municípios para listar."
            : "Sem vendas com assinatura confirmada: não há municípios para listar."}
        </p>
      ) : !rows.length ? (
        <p className="ox-empty">
          {overview.points.length
            ? "Nenhum município encontrado."
            : "Nenhuma origem confirmada ainda."}
        </p>
      ) : (
        <ol className="ox-rank">
          {rows.map((point) => (
            <li key={point.ibge}>
              <button
                type="button"
                onClick={() => onSelect(point.ibge)}
                data-host={point.isHost || undefined}
              >
                <span className="ox-rank-pos tnum">{overview.points.indexOf(point) + 1}</span>
                <span className="ox-rank-name">
                  {point.name}
                  <small>
                    {point.state} · {plural(point.cnpjs, "CNPJ", "CNPJs")}
                    {point.geodesicKm != null && ` · ${point.geodesicKm} km em linha reta`}
                  </small>
                  <span className="ox-rank-bar" aria-hidden>
                    <i style={{ width: `${(point.sales / max) * 100}%` }} />
                  </span>
                </span>
                <span className="ox-rank-count tnum">
                  {point.sales}
                  <small>{point.sales === 1 ? "venda" : "vendas"}</small>
                </span>
                <ChevronRight aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
      {queueTotal > 0 && (
        <button type="button" className="ox-queue-entry" onClick={onQueue}>
          <span>
            <strong>Sem origem confirmada</strong>
            <small>
              {overview.queue
                .map((item) => `${item.count} ${ORIGIN_STATUS_LABEL[item.status].toLowerCase()}`)
                .join(" · ")}
            </small>
          </span>
          <b className="tnum">{queueTotal}</b>
          <ChevronRight aria-hidden />
        </button>
      )}
    </>
  );
}

type ListProps = {
  rows: OriginCompany[] | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onClose: () => void;
  heading: React.RefObject<HTMLHeadingElement | null>;
  back: ReturnType<typeof companiesReturnSearch>;
};

function Detail({
  point,
  hostKnown,
  route,
  routesOn,
  routesBusy,
  ...list
}: ListProps & {
  point: OriginPoint;
  hostKnown: boolean;
  route: OriginRoute | undefined;
  routesOn: boolean;
  routesBusy: boolean;
}) {
  return (
    <>
      <PanelHead
        title={`${point.name}/${point.state}`}
        subtitle={`IBGE ${point.ibge} · ${plural(point.sales, "venda", "vendas")} · ${plural(point.cnpjs, "CNPJ único", "CNPJs únicos")}`}
        host={point.isHost}
        onClose={list.onClose}
        heading={list.heading}
      />
      {point.isHost ? (
        <p className="ox-distance">
          <MapPin aria-hidden /> Sede do evento. Não há conexão nem rota de Santa Rosa para Santa
          Rosa.
        </p>
      ) : (
        <dl className="ox-distance-grid">
          <div>
            <dt>Distância geodésica</dt>
            <dd className="tnum">
              {hostKnown && point.geodesicKm != null ? `${point.geodesicKm} km` : "—"}
            </dd>
            <dd>linha reta até a sede de Santa Rosa</dd>
          </div>
          <div>
            <dt>Rota rodoviária estimada</dt>
            <dd className="tnum">
              {route?.status === "ok" && route.distanceKm != null ? km(route.distanceKm) : "—"}
            </dd>
            <dd>
              {!routesOn
                ? "ative a camada Rotas rodoviárias"
                : routesBusy
                  ? "calculando…"
                  : route?.status === "ok"
                    ? `sede municipal → acesso do parque${route.durationMin ? ` · ~${route.durationMin} min` : ""}`
                    : route?.status === "sem_rota"
                      ? "sem rota calculada na malha viária"
                      : "serviço de rotas indisponível"}
            </dd>
          </div>
        </dl>
      )}
      <CompanyList {...list} empty="Nenhuma empresa localizada neste município." />
      <ParkArrival />
    </>
  );
}

function Queue({ overview, ...list }: ListProps & { overview: OriginOverview }) {
  const total = overview.queue.reduce((sum, item) => sum + item.count, 0);
  return (
    <>
      <PanelHead
        title="Sem origem confirmada"
        subtitle={`${total} de ${plural(overview.eligible, "venda elegível", "vendas elegíveis")} fora do mapa e dos indicadores`}
        onClose={list.onClose}
        heading={list.heading}
      />
      <ul className="ox-queue-summary">
        {overview.queue.map((item) => (
          <li key={item.status} data-status={item.status}>
            <b className="tnum">{item.count}</b> {ORIGIN_STATUS_LABEL[item.status]}
          </li>
        ))}
      </ul>
      <CompanyList {...list} queue empty="Nenhuma venda aguardando origem." />
    </>
  );
}

function PanelHead({
  title,
  subtitle,
  host,
  onClose,
  heading,
}: {
  title: string;
  subtitle: string;
  host?: boolean;
  onClose: () => void;
  heading: React.RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <div className="ox-detail-head" data-host={host || undefined}>
      <div>
        <h2 ref={heading} tabIndex={-1} className="ox-panel-title">
          {title}
        </h2>
        <p>{subtitle}</p>
      </div>
      <button
        type="button"
        className="ox-close"
        aria-label="Fechar e voltar ao ranking"
        onClick={onClose}
      >
        <X aria-hidden />
      </button>
    </div>
  );
}

function CompanyList({
  rows,
  loading,
  error,
  onRetry,
  back,
  queue,
  empty,
}: ListProps & { queue?: boolean; empty: string }) {
  if (error)
    return (
      <p className="ox-empty" role="alert">
        Não foi possível carregar as empresas.{" "}
        <button type="button" className="ox-inline" onClick={onRetry}>
          Tentar novamente
        </button>
      </p>
    );
  if (loading || !rows)
    return (
      <p className="ox-empty" role="status">
        <Loader2 className="ox-spin" aria-hidden /> Carregando empresas…
      </p>
    );
  if (!rows.length) return <p className="ox-empty">{empty}</p>;
  return (
    <ul className="ox-companies">
      {rows.map((row) => (
        <li key={row.dealId}>
          <div className="ox-company-main">
            <Link
              to="/empresas/$id"
              params={{ id: row.companyId }}
              search={back}
              className="ox-company-name"
            >
              {row.tradeName}
            </Link>
            {queue && (
              <span className="ox-badge" data-status={row.status}>
                {ORIGIN_STATUS_LABEL[row.status]}
              </span>
            )}
          </div>
          <p className="ox-company-doc tnum">
            {row.cnpj ? `CNPJ ${formatCnpj(row.cnpj)}` : "CNPJ não confirmado"}
          </p>
          {row.legalName && <p className="ox-company-legal">{row.legalName}</p>}
          <p className="ox-company-meta">
            {row.contractNumbers.length
              ? `Contrato ${row.contractNumbers.join(", ")}`
              : "Sem número de contrato"}
            {" · "}
            {row.saleState === "assinada" ? "assinada" : "em elaboração"}
            {" · "}
            {plural(row.unitCount, "unidade", "unidades")}
          </p>
          {row.rfbLegalName && row.rfbLegalName !== row.legalName && (
            <p className="ox-company-meta">Razão social na Receita: {row.rfbLegalName}</p>
          )}
          {row.reason && <p className="ox-company-reason">{row.reason}</p>}
          {row.candidate && (
            <p className="ox-company-candidate">
              Candidato:{" "}
              <span className="tnum">
                {row.candidate.cnpj
                  ? formatCnpj(row.candidate.cnpj)
                  : "CNPJ visível só para quem edita Empresas"}
              </span>{" "}
              · {row.candidate.city}
              {row.candidate.conflict && <b> · conflito com outro cadastro</b>}
            </p>
          )}
          {row.occupants.length > 0 && (
            <div className="ox-occupants">
              <p>Ocupante na origem — não titular da venda coletiva</p>
              <ul>
                {row.occupants.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
