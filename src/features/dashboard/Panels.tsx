import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import * as m from "motion/react-m";
import { AnimatePresence } from "motion/react";
import {
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  LayoutGrid,
  ReceiptText,
  Tag,
} from "lucide-react";
import type {
  CommercialFinancialTotals,
  CommercialLot,
  CommercialSaleSummary,
} from "@/lib/commercial";
import { brl, fmtDate } from "@/lib/format";
import type { UnitTerms } from "@/lib/use-unit-terms";
import type { SegmentKey } from "@/lib/terminology";
import {
  count,
  daysBetween,
  NOT_LAUNCHED,
  percent,
  type ActionRow,
  type InstallmentSummary,
  type Inventory,
} from "./model";
import { spring } from "./motion";
import {
  actionLink,
  agendaLink,
  commercialLink,
  mapLink,
  Money,
  Progress,
  type Wrap,
} from "./parts";

export function SectionHead({
  icon,
  id,
  title,
  aside,
}: {
  icon: ReactNode;
  id: string;
  title: string;
  aside?: ReactNode;
}) {
  return (
    <header className="dx-section-head">
      <span className="dx-glyph" aria-hidden="true">
        {icon}
      </span>
      <div className="dx-section-title">
        <h2 id={id}>{title}</h2>
      </div>
      {aside && <div className="dx-section-aside">{aside}</div>}
    </header>
  );
}

// ---------- Ocupação por segmento ----------
export function SegmentBars({
  inventory,
  terms,
  canMap,
}: {
  inventory: Inventory;
  terms: UnitTerms;
  canMap: boolean;
}) {
  const withStock = inventory.segments;
  const lowest = withStock.reduce<number | null>(
    (min, s) =>
      s.percent != null && s.percent < 100 && (min == null || s.percent < min) ? s.percent : min,
    null,
  );
  const taken = inventory.source === "commercial" ? "vendidos" : "indisponíveis";
  return (
    <section className="dx-cell dx-segments" aria-labelledby="dx-seg-title">
      <SectionHead
        icon={<LayoutGrid size={16} />}
        id="dx-seg-title"
        title="Ocupação por pavilhão"
        aside={<span>{taken} / total</span>}
      />
      {withStock.length ? (
        <ul className="dx-bars" style={{ ["--dx-avg" as string]: `${inventory.percent ?? 0}%` }}>
          {withStock.map((s, i) => {
            const low = lowest != null && s.percent === lowest;
            const wrap: Wrap =
              inventory.source === "commercial"
                ? commercialLink({ segmento: s.key })
                : canMap
                  ? mapLink()
                  : ({ className, children }) => <div className={className}>{children}</div>;
            return (
              <li key={s.key} data-low={low || undefined}>
                {wrap({
                  className: "dx-bar",
                  children: (
                    <>
                      <span className="dx-bar-pct tnum">{percent(s.percent)}</span>
                      <span className="dx-bar-track" aria-hidden="true">
                        <i
                          style={{
                            ["--dx-v" as string]: `${s.percent ?? 0}%`,
                            animationDelay: `${i * 60}ms`,
                          }}
                        />
                      </span>
                      <span className="dx-bar-name" title={s.label}>
                        {s.short}
                        <span className="sr-only"> ({s.label})</span>
                      </span>
                      <span className="dx-bar-count tnum">
                        {count(s.taken)}/{count(s.total)}{" "}
                        <em>{terms.heading([s.key as SegmentKey]).toLowerCase()}</em>
                      </span>
                    </>
                  ),
                })}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="dx-empty">Sem inventário comercial confirmado.</p>
      )}
      {inventory.percent != null && withStock.length > 0 && (
        <p className="dx-legend">
          <i aria-hidden="true" /> Linha pontilhada: ocupação da edição,{" "}
          {percent(inventory.percent)}
        </p>
      )}
    </section>
  );
}

// ---------- Financeiro ----------
export function FinanceStrip({
  totals,
  monetary,
  inventory,
  breakdown,
  availableLine,
  installments,
  installmentsPending,
}: {
  totals?: CommercialFinancialTotals | null;
  monetary: boolean;
  inventory: Inventory;
  breakdown: string | null;
  availableLine: string | null;
  installments: InstallmentSummary;
  installmentsPending: boolean;
}) {
  const showContracted = monetary && totals?.contractedCents != null;
  const showPotential = inventory.availableGrossCents != null;
  return (
    <section className="dx-row dx-finance" aria-labelledby="dx-fin-title">
      <SectionHead
        icon={<CircleDollarSign size={16} />}
        id="dx-fin-title"
        title="Financeiro"
        aside={
          <Link to="/financeiro" search={{}} className="dx-link">
            Abrir financeiro <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        }
      />
      <div className="dx-finance-grid">
        {showContracted && (
          <div className="dx-fin">
            <span>Contratado</span>
            <strong className="tnum">
              <Money cents={totals!.contractedCents!} />
            </strong>
            {breakdown && <small>{breakdown}</small>}
          </div>
        )}
        {showPotential && (
          <div className="dx-fin">
            <span>Potencial disponível</span>
            <strong className="tnum">
              <Money cents={inventory.availableGrossCents!} />
            </strong>
            <small>
              {availableLine}
              {inventory.grossCents != null &&
                ` · potencial bruto de tabela ${brl(inventory.grossCents)}`}
            </small>
          </div>
        )}
        {installmentsPending ? (
          <div className="dx-fin dx-fin-wide" role="status">
            <span>Parcelas</span>
            <span className="dx-skeleton-line" />
          </div>
        ) : installments.count === 0 ? (
          <div className="dx-fin dx-fin-wide dx-fin-empty">
            <ReceiptText size={20} aria-hidden="true" />
            <div>
              <strong>{NOT_LAUNCHED}</strong>
              <small>
                Previsto, recebido, em aberto e vencido aparecem aqui quando as parcelas dos
                contratos forem lançadas.
              </small>
            </div>
          </div>
        ) : (
          <div className="dx-fin dx-fin-wide">
            <span>Parcelas · {count(installments.count)} lançadas</span>
            <dl className="dx-installments">
              {(
                [
                  ["Previsto", installments.forecastCents, false],
                  ["Recebido", installments.receivedCents, false],
                  ["Em aberto", installments.openCents, false],
                  ["Vencido", installments.overdueCents, installments.overdueCount > 0],
                ] as const
              ).map(([label, cents, alert]) => (
                <div key={label} data-alert={alert || undefined}>
                  <dt>{label}</dt>
                  <dd className="tnum">{brl(cents)}</dd>
                </div>
              ))}
            </dl>
            <Progress
              label={`${brl(installments.receivedCents)} recebidos de ${brl(installments.forecastCents)} previstos`}
              parts={[
                {
                  value: installments.forecastCents
                    ? (installments.receivedCents / installments.forecastCents) * 100
                    : 0,
                },
                {
                  value: installments.forecastCents
                    ? (installments.overdueCents / installments.forecastCents) * 100
                    : 0,
                  tone: "alert",
                },
              ]}
            />
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Painel executivo ----------
const saleState: Record<CommercialSaleSummary["documentState"], { label: string; warn: boolean }> =
  {
    pending_document: { label: "Documento pendente", warn: false },
    document_review: { label: "Em conferência", warn: true },
    attested: { label: "Assinatura atestada", warn: false },
    signed: { label: "Assinatura registrada", warn: false },
  };
const collator = new Intl.Collator("pt-BR", { numeric: true });

function Row({
  wrap,
  alert,
  title,
  note,
  badge,
  warn,
  date,
  value,
  bar,
}: {
  wrap: Wrap;
  alert?: boolean;
  title: string;
  note?: string | undefined;
  badge: string;
  warn?: boolean;
  date?: string | undefined;
  value?: string | undefined;
  bar?: number | undefined;
}) {
  return (
    <li data-alert={alert || undefined}>
      {wrap({
        className: "dx-item",
        children: (
          <>
            <span className="dx-item-title">
              <b>{title}</b>
              {note && <em>{note}</em>}
            </span>
            <span className="dx-badge" data-warn={warn || alert || undefined}>
              {badge}
            </span>
            {date && <span className="dx-item-date tnum">{date}</span>}
            {value && <span className="dx-item-value tnum">{value}</span>}
            {bar != null && (
              <span className="dx-item-bar" aria-hidden="true">
                <i style={{ width: `${Math.max(4, Math.min(100, bar))}%` }} />
              </span>
            )}
          </>
        ),
      })}
    </li>
  );
}

export type AgendaPanel = {
  readable: boolean;
  pending: boolean;
  error: boolean;
  retry: () => void;
  metrics: {
    upcoming: number;
    open: number;
    overdue: number;
    completed: number;
    unscheduled: number;
  };
  weekCount: number;
  perDay: number[];
  today: string;
  rows: ActionRow[];
  google: { state: "loading" | "error" | "connected" | "attention" | "off"; text: string };
};

const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "narrow", timeZone: "UTC" });

function AgendaTab({ agenda, pendings }: { agenda: AgendaPanel; pendings: ActionRow[] }) {
  const rows = [
    ...agenda.rows.filter((r) => r.alert),
    ...pendings.filter((r) => r.alert),
    ...agenda.rows.filter((r) => !r.alert),
    ...pendings.filter((r) => !r.alert),
  ];
  const shown = rows.slice(0, 7);
  const peak = Math.max(...agenda.perDay, 1);
  return (
    <>
      {agenda.readable && (
        <>
          <dl className="dx-agenda-metrics">
            {(
              [
                ["Próximos 7 dias", agenda.weekCount, false],
                ["Abertas", agenda.metrics.open, false],
                ["Atrasadas", agenda.metrics.overdue, agenda.metrics.overdue > 0],
                ["Concluídas", agenda.metrics.completed, false],
                ["Sem data", agenda.metrics.unscheduled, false],
              ] as const
            ).map(([label, value, alert]) => (
              <div key={label} data-alert={alert || undefined}>
                <dt>{label}</dt>
                <dd className="tnum">{agenda.pending ? "…" : count(value)}</dd>
              </div>
            ))}
          </dl>
          {agenda.weekCount > 0 && (
            <div
              className="dx-week"
              role="img"
              aria-label={`Compromissos por dia nos próximos 7 dias: ${agenda.perDay.join(", ")}`}
            >
              {agenda.perDay.map((n, i) => {
                const d = new Date(`${agenda.today}T12:00:00Z`);
                d.setUTCDate(d.getUTCDate() + i);
                return (
                  <span key={i} data-today={i === 0 || undefined}>
                    <i
                      style={{ height: `${n ? Math.max(18, (n / peak) * 100) : 6}%` }}
                      data-empty={!n || undefined}
                    />
                    <b>{weekday.format(d).toUpperCase()}</b>
                  </span>
                );
              })}
            </div>
          )}
          <p className="dx-google" data-state={agenda.google.state}>
            <i aria-hidden="true" />
            {agenda.google.text}
          </p>
        </>
      )}
      {agenda.error && (
        <p className="dx-inline-error" role="alert">
          Não foi possível carregar a Agenda.{" "}
          <button type="button" onClick={agenda.retry}>
            Tentar novamente
          </button>
        </p>
      )}
      {shown.length ? (
        <ul className="dx-list">
          {shown.map((r) => {
            const days = r.date ? daysBetween(agenda.today, r.date) : null;
            return (
              <Row
                key={r.key}
                wrap={actionLink(r.link)}
                alert={r.alert}
                title={r.title}
                note={r.detail}
                badge={r.tag}
                date={r.date ? fmtDate(r.date) : "Sem data"}
                bar={
                  r.alert
                    ? 100
                    : days == null
                      ? undefined
                      : ((7 - Math.min(7, Math.max(0, days))) / 7) * 100
                }
              />
            );
          })}
        </ul>
      ) : (
        !agenda.pending && (
          <div className="dx-empty-state">
            <CalendarDays size={22} aria-hidden="true" />
            <strong>
              {agenda.readable
                ? "Nenhum compromisso nos próximos 7 dias"
                : "Nenhuma pendência no momento"}
            </strong>
            <span>
              {agenda.readable
                ? "Atividades, vistorias e vencimentos aparecem aqui assim que forem agendados."
                : "Nada exige ação agora."}
            </span>
            {agenda.readable &&
              agendaLink()({
                className: "dx-cta",
                children: (
                  <>
                    Abrir Agenda <ArrowUpRight size={15} aria-hidden="true" />
                  </>
                ),
              })}
          </div>
        )
      )}
      {rows.length > shown.length && (
        <p className="dx-more">+ {count(rows.length - shown.length)} itens</p>
      )}
      {agenda.readable && shown.length > 0 && (
        <p className="dx-foot">
          {agendaLink()({
            className: "dx-link",
            children: (
              <>
                Ver agenda completa <ArrowUpRight size={14} aria-hidden="true" />
              </>
            ),
          })}
        </p>
      )}
    </>
  );
}

function SalesTab({
  sales,
  lots,
  monetary,
  terms,
}: {
  sales: CommercialSaleSummary[];
  lots: CommercialLot[];
  monetary: boolean;
  terms: UnitTerms;
}) {
  const bySale = new Map<string, Map<SegmentKey, number>>();
  for (const lot of lots) {
    if (lot.status !== "vendido" || !lot.deal) continue;
    const group = bySale.get(lot.deal.id) ?? new Map<SegmentKey, number>();
    group.set(lot.segmentKey, (group.get(lot.segmentKey) ?? 0) + 1);
    bySale.set(lot.deal.id, group);
  }
  const ordered = [...sales].sort((a, b) =>
    collator.compare(b.contractNumber ?? "", a.contractNumber ?? ""),
  );
  const top = Math.max(...sales.map((s) => s.contractCents ?? 0), 1);
  return (
    <>
      <ul className="dx-list">
        {ordered.slice(0, 7).map((s) => {
          const units = bySale.get(s.id);
          const state = saleState[s.documentState];
          return (
            <Row
              key={s.id}
              wrap={commercialLink({ venda: s.id })}
              title={s.companyName ?? (s.contractNumber ? `Contrato ${s.contractNumber}` : "Venda")}
              note={[
                s.companyName && s.contractNumber ? `nº ${s.contractNumber}` : null,
                units?.size ? terms.describe([...units]) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              badge={state.label}
              warn={state.warn}
              value={monetary && s.contractCents != null ? brl(s.contractCents) : undefined}
              bar={monetary && s.contractCents != null ? (s.contractCents / top) * 100 : undefined}
            />
          );
        })}
      </ul>
      <p className="dx-foot">
        <span>Ordenadas pelo número do contrato</span>
        {commercialLink({ aba: "vendas" })({
          className: "dx-link",
          children: (
            <>
              Ver as {count(sales.length)} vendas <ArrowUpRight size={14} aria-hidden="true" />
            </>
          ),
        })}
      </p>
    </>
  );
}

export function ExecutivePanel({
  agenda,
  pendings,
  sales,
  lots,
  monetary,
  terms,
}: {
  agenda: AgendaPanel;
  pendings: ActionRow[];
  sales?: CommercialSaleSummary[] | undefined;
  lots: CommercialLot[];
  monetary: boolean;
  terms: UnitTerms;
}) {
  const [tab, setTab] = useState<"agenda" | "vendas">("agenda");
  const current = tab === "vendas" && sales?.length ? "vendas" : "agenda";
  const alerts = agenda.rows.filter((r) => r.alert).length + pendings.filter((r) => r.alert).length;
  const tabs = [
    { id: "agenda" as const, label: "Agenda & pendências", n: alerts, alert: alerts > 0 },
    ...(sales?.length
      ? [{ id: "vendas" as const, label: "Últimas vendas", n: sales.length, alert: false }]
      : []),
  ];
  return (
    <section className="dx-cell dx-exec" aria-labelledby="dx-exec-title">
      <SectionHead
        icon={<Tag size={16} />}
        id="dx-exec-title"
        title="Painel executivo"
        aside={
          <div className="dx-tabs" role="tablist" aria-label="Painel executivo">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`dx-tab-${t.id}`}
                aria-selected={current === t.id}
                aria-controls="dx-exec-panel"
                onClick={() => setTab(t.id)}
              >
                <m.span
                  className="dx-tab-line"
                  initial={false}
                  animate={{ scaleX: current === t.id ? 1 : 0, opacity: current === t.id ? 1 : 0 }}
                  transition={spring}
                />
                {t.label}
                {t.n > 0 && (
                  <span className="dx-tab-count tnum" data-alert={t.alert || undefined}>
                    {count(t.n)}
                  </span>
                )}
              </button>
            ))}
          </div>
        }
      />
      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={current}
          id="dx-exec-panel"
          role="tabpanel"
          aria-labelledby={`dx-tab-${current}`}
          className="dx-exec-body"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          {current === "vendas" && sales ? (
            <SalesTab sales={sales} lots={lots} monetary={monetary} terms={terms} />
          ) : (
            <AgendaTab agenda={agenda} pendings={pendings} />
          )}
        </m.div>
      </AnimatePresence>
    </section>
  );
}
