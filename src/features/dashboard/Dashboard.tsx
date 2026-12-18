import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import * as m from "motion/react-m";
import {
  ArrowUpRight,
  CalendarDays,
  CircleCheck,
  CircleDollarSign,
  Grid2x2,
  Menu,
  Ruler,
  TriangleAlert,
} from "lucide-react";
import {
  useActivities,
  useCan,
  useCommercialDetails,
  useCommercialOverview,
  useContracts,
  useDeals,
  useEdition,
  useGoogleCalendarStatus,
  useInspections,
  useInstallments,
  useMe,
  useSpaces,
  type Edition,
} from "@/lib/api";
import { buildAgendaItems, dateKeyInZone } from "@/lib/agenda";
import type { CommercialDetails } from "@/lib/commercial";
import { countdownAt, formatOpeningShort, resolveOpening } from "@/lib/countdown";
import { area, brl, errMsg, fmtDate } from "@/lib/format";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { useOpenAppMenu } from "@/components/app/AppMenuContext";
import {
  agendaDigest,
  agendaRows,
  availablePriceLine,
  contractedBreakdown,
  contractsLine,
  count,
  daysBetween,
  installmentSummary,
  inventoryFromOverview,
  inventoryFromSpaces,
  pendingActions,
  percent,
  salesLine,
  type Inventory,
} from "./model";
import { CountUp, DashboardMotion, stagger } from "./motion";
import { Hero } from "./Hero";
import { ExecutivePanel, FinanceStrip, SegmentBars, type AgendaPanel } from "./Panels";
import { agendaLink, commercialLink, Kpi, mapLink, MoneyCount } from "./parts";
import "./dashboard.css";

function DashboardMenuButton() {
  const openMenu = useOpenAppMenu();
  if (!openMenu) return null;
  return (
    <button type="button" className="dx-menu md:hidden" aria-label="Abrir menu" onClick={openMenu}>
      <Menu size={22} aria-hidden="true" />
    </button>
  );
}

function Shell({
  children,
  menuInHeader = false,
}: {
  children: ReactNode;
  menuInHeader?: boolean;
}) {
  return (
    <div className="dx">
      <div className="dx-frame">
        {!menuInHeader && (
          <div className="dx-menu-fallback md:hidden">
            <DashboardMenuButton />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <Shell>
      <div className="dx-skeleton" role="status" aria-label="Carregando a Dashboard">
        <span className="sr-only">Carregando a Dashboard</span>
        <i className="dx-sk-head" />
        <div className="dx-sk-kpis">
          <i />
          <i />
          <i />
          <i />
        </div>
        <i className="dx-sk-hero" />
        <div className="dx-sk-bottom">
          <i />
          <i />
        </div>
      </div>
    </Shell>
  );
}

function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Shell>
      <div className="dx-failure" role="alert">
        <TriangleAlert size={22} aria-hidden="true" />
        <strong>Não foi possível carregar a Dashboard</strong>
        <span>{errMsg(error)}</span>
        <button type="button" className="dx-cta" onClick={onRetry}>
          Tentar novamente
        </button>
      </div>
    </Shell>
  );
}

export function Dashboard() {
  const me = useMe();
  const edition = useEdition();
  if (me.isError) return <Failure error={me.error} onRetry={() => void me.refetch()} />;
  if (edition.isError)
    return <Failure error={edition.error} onRetry={() => void edition.refetch()} />;
  if (me.isPending || edition.isPending) return <Skeleton />;
  if (!edition.data || !me.data)
    return (
      <Shell>
        <div className="dx-failure" role="status">
          <strong>Nenhuma edição ativa</strong>
          <span>Os indicadores aparecem quando houver uma edição ativa.</span>
        </div>
      </Shell>
    );
  const perms = me.data.perms;
  // Mesma regra da Dashboard Comercial: admin com leitura de mapa e comercial.
  const commercial = !!(
    me.data.roles.includes("admin") &&
    perms["mapa"]?.read &&
    perms["comercial"]?.read
  );
  return (
    <DashboardMotion>
      {commercial ? <CommercialView edition={edition.data} /> : <SafeView edition={edition.data} />}
    </DashboardMotion>
  );
}

function CommercialView({ edition }: { edition: Edition }) {
  const overview = useCommercialOverview(true);
  const details = useCommercialDetails(undefined, true);
  const fin = useCan("financeiro");
  const financial = !!(overview.data?.financial && fin.read);
  const inventory = useMemo(
    () => overview.data && inventoryFromOverview(overview.data, details.data, financial),
    [overview.data, details.data, financial],
  );
  if (overview.isError && !overview.data)
    return <Failure error={overview.error} onRetry={() => void overview.refetch()} />;
  if (!inventory || details.isPending) return <Skeleton />;
  return (
    <Board
      edition={edition}
      inventory={inventory}
      details={details.data}
      financial={financial}
      notice={
        details.isError ? (
          <p className="dx-inline-error" role="alert">
            Não foi possível carregar valores e vendas: {errMsg(details.error)}.{" "}
            <button type="button" onClick={() => void details.refetch()}>
              Tentar novamente
            </button>
          </p>
        ) : null
      }
    />
  );
}

/** Perfis sem acesso ao Comercial: só dados já liberados ao perfil, sem valores. */
function SafeView({ edition }: { edition: Edition }) {
  const spaces = useSpaces();
  const inventory = useMemo(() => spaces.data && inventoryFromSpaces(spaces.data), [spaces.data]);
  if (spaces.isError && !spaces.data)
    return <Failure error={spaces.error} onRetry={() => void spaces.refetch()} />;
  if (!inventory) return <Skeleton />;
  return <Board edition={edition} inventory={inventory} financial={false} />;
}

function Countdown({ edition, today }: { edition: Edition; today: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const opening = resolveOpening(edition);
  let days: number | null = null;
  let phase: "countdown" | "open" | "closed" = "countdown";
  let when: string | null = null;
  if (opening.status === "configured") {
    const snap = countdownAt(now, opening.openingAt, opening.closingAt);
    phase = snap.phase;
    days = snap.days;
    when = formatOpeningShort(opening.openingAt, opening.timeZone);
  } else if (edition.starts_on) {
    const diff = daysBetween(today, edition.starts_on);
    const closed = edition.ends_on ? today > edition.ends_on : diff < 0;
    phase = closed ? "closed" : diff <= 0 ? "open" : "countdown";
    days = diff;
    when = fmtDate(edition.starts_on);
  }
  if (days == null) return null;
  return (
    <div className="dx-countdown">
      {phase === "countdown" ? (
        <>
          <strong className="tnum">
            <CountUp value={days} label={count(days)} render={(n) => count(Math.round(n))} />
          </strong>
          <span>
            {days === 1 ? "dia para a abertura" : "dias para a abertura"}
            {when && <small className="tnum">{when}</small>}
          </span>
        </>
      ) : (
        <span className="dx-countdown-state">
          {phase === "open" ? "Edição em andamento" : "Edição encerrada"}
        </span>
      )}
    </div>
  );
}

const asc = (values: (number | null)[]) =>
  values.filter((v): v is number => v != null).sort((a, b) => a - b);

function Board({
  edition,
  inventory,
  details,
  financial,
  notice,
}: {
  edition: Edition;
  inventory: Inventory;
  details?: CommercialDetails | undefined;
  financial: boolean;
  notice?: ReactNode;
}) {
  const terms = useUnitTerms();
  const can = {
    agenda: useCan("agenda"),
    fin: useCan("financeiro"),
    contracts: useCan("contratos"),
    deals: useCan("comercial"),
    inspections: useCan("vistorias"),
    map: useCan("mapa"),
  };
  const commercial = inventory.source === "commercial";
  const monetary = financial && can.contracts.read;
  const totals = monetary ? details?.totals : null;
  const sales = commercial ? details?.sales : undefined;

  const contracts = useContracts();
  const deals = useDeals();
  const inspections = useInspections(can.inspections.read);
  const installments = useInstallments(can.fin.read);
  const activities = useActivities();
  const google = useGoogleCalendarStatus(can.agenda.read);

  const timeZone = edition.timezone || "America/Sao_Paulo";
  const today = dateKeyInZone(new Date(), timeZone);
  const contractRows = useMemo(
    () => (can.contracts.read ? (contracts.data ?? []) : []),
    [can.contracts.read, contracts.data],
  );
  const parcels = useMemo(
    () => installmentSummary(can.fin.read ? (installments.data ?? []) : [], today),
    [can.fin.read, installments.data, today],
  );
  const digest = useMemo(
    () =>
      agendaDigest(
        buildAgendaItems({
          activities: can.agenda.read ? (activities.data ?? []) : [],
          inspections: can.agenda.read && can.inspections.read ? (inspections.data ?? []) : [],
          installments: can.agenda.read && can.fin.read ? (installments.data ?? []) : [],
          timeZone,
        }),
        today,
      ),
    [
      activities.data,
      inspections.data,
      installments.data,
      can.agenda.read,
      can.inspections.read,
      can.fin.read,
      timeZone,
      today,
    ],
  );
  const pendings = useMemo(
    () =>
      pendingActions({
        deals: can.deals.read ? (deals.data ?? []) : [],
        contracts: contractRows,
        overdueInstallments: parcels.overdue,
        inspections: can.inspections.read ? (inspections.data ?? []) : [],
      }),
    [
      can.deals.read,
      deals.data,
      contractRows,
      parcels.overdue,
      can.inspections.read,
      inspections.data,
    ],
  );
  // Vistorias com data e parcelas vencidas já aparecem pela Agenda ou pelas pendências.
  const agendaList = useMemo(() => {
    const listed = new Set(pendings.map((p) => p.key));
    return agendaRows([...digest.overdue, ...digest.week], today).filter(
      (row) =>
        !listed.has(row.key.replace("agenda-inspection-inspection-", "vistoria-")) &&
        !listed.has(row.key.replace("agenda-installment-installment-", "parcela-")),
    );
  }, [digest, pendings, today]);

  const status = (google.data as { status?: string } | null | undefined)?.status;
  const agenda: AgendaPanel = {
    readable: can.agenda.read,
    pending: can.agenda.read && activities.isPending,
    error: can.agenda.read && activities.isError,
    retry: () => void activities.refetch(),
    metrics: digest.metrics,
    weekCount: digest.week.length,
    perDay: digest.perDay,
    today,
    rows: agendaList,
    google: google.isPending
      ? { state: "loading", text: "Verificando a conexão com o Google Agenda…" }
      : google.isError
        ? { state: "error", text: "Não foi possível ler a conexão com o Google Agenda" }
        : status === "connected"
          ? { state: "connected", text: "Google Agenda conectado" }
          : status === "synchronizing" || status === "preparing_calendar"
            ? { state: "connected", text: "Google Agenda sincronizando" }
            : status === "reconnect_required" || status === "error"
              ? { state: "attention", text: "Google Agenda precisa ser reconectado" }
              : { state: "off", text: "Google Agenda não conectado" },
  };

  const keys = inventory.segments.map((s) => s.key);
  const units = terms.heading(keys);
  const taken = commercial ? "vendidos" : "indisponíveis";
  const breakdown = contractedBreakdown(totals);
  const priceLine = availablePriceLine(inventory);
  const held = [
    inventory.reserved ? `${count(inventory.reserved)} reservados` : null,
    inventory.negotiating ? `${count(inventory.negotiating)} em negociação` : null,
    inventory.blocked ? `${count(inventory.blocked)} bloqueados` : null,
  ].filter(Boolean);
  const kpiLink = (situacao?: "vendido" | "disponivel") =>
    commercial
      ? commercialLink(situacao ? { situacao } : {})
      : can.map.read
        ? mapLink(situacao === "disponivel" ? "disponivel" : undefined)
        : undefined;
  const link = (situacao?: "vendido" | "disponivel") => {
    const wrap = kpiLink(situacao);
    return wrap ? { wrap } : {};
  };

  return (
    <Shell menuInHeader>
      <header className="dx-row dx-head">
        <div className="dx-head-title">
          <p className="dx-eyebrow">Visão geral da edição</p>
          <div className="dx-title-menu">
            <h1>{edition.name.toLocaleUpperCase("pt-BR")}</h1>
            <DashboardMenuButton />
          </div>
          {edition.starts_on && (
            <p className="dx-dates tnum">
              {fmtDate(edition.starts_on)}
              {edition.ends_on && ` a ${fmtDate(edition.ends_on)}`}
            </p>
          )}
        </div>
        <Countdown edition={edition} today={today} />
        <nav className="dx-shortcuts" aria-label="Atalhos">
          {commercial && (
            <Link to="/dashboard-comercial" search={{}} className="dx-shortcut" data-primary>
              Dashboard Comercial <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
          {can.agenda.read && (
            <Link to="/agenda" search={{}} className="dx-shortcut">
              Agenda <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </nav>
      </header>

      {notice}

      {inventory.total === 0 ? (
        <section className="dx-row dx-failure" role="status">
          <strong>Sem inventário comercial confirmado</strong>
          <span>A ocupação fica em aberto até a confirmação das unidades da edição.</span>
        </section>
      ) : (
        <>
          <m.section
            className="dx-row dx-kpis"
            aria-label="Indicadores da edição"
            variants={stagger}
            initial="hidden"
            animate="show"
          >
            {monetary && totals?.contractedCents != null ? (
              <Kpi
                icon={<CircleDollarSign size={15} aria-hidden="true" />}
                label="Contratado"
                value={<MoneyCount cents={totals.contractedCents} />}
                bars={asc(inventory.segments.map((s) => s.valueCents))}
                {...link()}
              >
                {breakdown ?? "Total dos contratos da edição"}
              </Kpi>
            ) : can.agenda.read ? (
              <Kpi
                icon={<CalendarDays size={15} aria-hidden="true" />}
                label="Agenda"
                value={
                  <CountUp
                    value={digest.metrics.open}
                    label={count(digest.metrics.open)}
                    render={(n) => count(Math.round(n))}
                  />
                }
                unit={digest.metrics.open === 1 ? "aberta" : "abertas"}
                bars={digest.perDay}
                alert={digest.metrics.overdue > 0}
                wrap={agendaLink()}
              >
                {count(digest.week.length)} nos próximos 7 dias
                {digest.metrics.overdue > 0 && (
                  <b data-alert> · {count(digest.metrics.overdue)} atrasadas</b>
                )}
              </Kpi>
            ) : (
              <Kpi
                icon={<Grid2x2 size={15} aria-hidden="true" />}
                label="Inventário"
                value={count(inventory.total)}
                bars={asc(inventory.segments.map((s) => s.total))}
                {...link()}
              >
                {units} em {count(inventory.segments.length)} segmentos
              </Kpi>
            )}
            <Kpi
              icon={<CircleCheck size={15} aria-hidden="true" />}
              label="Ocupação"
              value={
                <CountUp
                  value={inventory.percent ?? 0}
                  label={percent(inventory.percent)}
                  render={(n) => percent(inventory.percent == null ? null : n)}
                />
              }
              bars={asc(inventory.segments.map((s) => s.percent))}
              {...link("vendido")}
            >
              {count(inventory.taken)} de {count(inventory.total)} {units.toLowerCase()} {taken}
              <br />
              {[
                sales ? salesLine(sales.length) : null,
                can.contracts.read && !contracts.isPending ? contractsLine(contractRows) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Kpi>
            <Kpi
              icon={<Grid2x2 size={15} aria-hidden="true" />}
              label="Disponíveis"
              value={
                <CountUp
                  value={inventory.available}
                  label={count(inventory.available)}
                  render={(n) => count(Math.round(n))}
                />
              }
              bars={asc(inventory.segments.map((s) => s.available))}
              {...link("disponivel")}
            >
              {inventory.availableGrossCents != null ? (
                <>
                  <b>{brl(inventory.availableGrossCents)}</b> de potencial
                  {priceLine && ` · ${priceLine}`}
                  <br />
                  Potencial bruto de tabela {brl(inventory.grossCents)}
                </>
              ) : (
                `${units} livres para comercialização`
              )}
              {held.length > 0 && (
                <>
                  <br />
                  {held.join(" · ")}
                </>
              )}
            </Kpi>
            <Kpi
              icon={<Ruler size={15} aria-hidden="true" />}
              label={commercial ? "Área vendida" : "Área ocupada"}
              value={
                <CountUp
                  value={inventory.areaPercent ?? 0}
                  label={percent(inventory.areaPercent)}
                  render={(n) => percent(inventory.areaPercent == null ? null : n)}
                />
              }
              bars={asc(inventory.segments.map((s) => s.areaPercent))}
              {...link("vendido")}
            >
              {inventory.knownAreaM2 != null
                ? `${area(inventory.soldAreaM2 ?? 0)} de ${area(inventory.knownAreaM2)}`
                : "Metragem a confirmar"}
            </Kpi>
          </m.section>

          <Hero
            inventory={inventory}
            totals={totals}
            monetary={monetary}
            events={commercial ? details?.events : undefined}
            unitsLabel={units}
          />

          {can.fin.read && (
            <FinanceStrip
              totals={totals}
              monetary={monetary}
              inventory={inventory}
              breakdown={breakdown}
              availableLine={priceLine}
              installments={parcels}
              installmentsPending={installments.isPending}
            />
          )}
        </>
      )}

      <div className="dx-row dx-bottom">
        <SegmentBars inventory={inventory} terms={terms} canMap={can.map.read} />
        <ExecutivePanel
          agenda={agenda}
          pendings={pendings}
          sales={sales}
          lots={details?.lots ?? []}
          monetary={monetary}
          terms={terms}
        />
      </div>
    </Shell>
  );
}
