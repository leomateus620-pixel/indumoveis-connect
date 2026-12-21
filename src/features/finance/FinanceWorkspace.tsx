import { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  FileClock,
  RefreshCw,
  TriangleAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, NativeSelect, SearchInput } from "@/components/app/ui";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { brl, fmtDate } from "@/lib/format";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { segmentNames, isSegmentKey, termFor } from "@/lib/terminology";
import {
  areaNames,
  filters,
  line,
  matches,
  searchRows,
  summarize,
  type AreaKey,
  type Filter,
  type FinanceLedger,
  type Line,
} from "./model";
import { SaleDetail } from "./SaleDetail";
import "./finance.css";

type Props = {
  ledger: FinanceLedger;
  view?: string;
  selected?: string;
  admin: boolean;
  canWrite: boolean;
  onSelect: (id?: string) => void;
  onFilter: (filter: Filter) => void;
  onRefresh: () => void;
  refreshing: boolean;
};

function Overview({
  rows,
  segment,
  onArea,
}: {
  rows: Line[];
  segment?: AreaKey;
  onArea: (area?: AreaKey) => void;
}) {
  const [areasOpen, setAreasOpen] = useState(false);
  const all = summarize(rows);
  const totals = segment ? summarize(rows.filter((r) => r.segment === segment)) : all;
  const ratio = (value: number) =>
    totals.net > 0 ? `${Math.min(100, Math.max(0, (value / totals.net) * 100))}%` : "0%";
  return (
    <section className="fin-summary" aria-label="Posição das vendas confirmadas">
      <div className="fin-balance">
        <div className="fin-label">
          <span>{segment ? areaNames[segment] : "Todas as áreas"}</span>
          <span>
            {totals.count} {totals.count === 1 ? "venda confirmada" : "vendas confirmadas"}
          </span>
        </div>
        <div className="fin-headline">
          <div>
            <span>Vendido bruto</span>
            <strong>{brl(totals.gross)}</strong>
          </div>
          <ArrowUpRight aria-hidden="true" size={19} />
          <div>
            <span>Líquido financeiro</span>
            <strong>{brl(totals.net)}</strong>
          </div>
        </div>
        <div className="fin-track" aria-hidden="true">
          <i style={{ width: ratio(totals.received) }} />
          <i style={{ width: ratio(totals.overdue) }} />
          <i style={{ width: ratio(totals.open - totals.unscheduled - totals.overdue) }} />
        </div>
        <dl className="fin-numbers">
          <div>
            <dt>Recebido</dt>
            <dd>{brl(totals.received)}</dd>
          </div>
          <div>
            <dt>Em aberto</dt>
            <dd>{brl(totals.open)}</dd>
          </div>
          <div>
            <dt>Descontos</dt>
            <dd>{brl(totals.discount)}</dd>
          </div>
        </dl>
        <p className="fin-breakdown">
          <span>{brl(totals.unscheduled)} sem parcelas</span>
          <span data-late={!!totals.overdue}>{brl(totals.overdue)} vencidos</span>
        </p>
      </div>
      <button
        type="button"
        className="fin-toggle"
        onClick={() => setAreasOpen((o) => !o)}
        aria-expanded={areasOpen}
      >
        Vendido por área{" "}
        <span>
          {all.areas.length} {all.areas.length === 1 ? "grupo" : "grupos"}
        </span>
        <ChevronDown size={16} />
      </button>
      <div className="fin-areas" data-open={areasOpen}>
        <div className="fin-label">
          <span>Vendido por área</span>
          <span>Vendas · bruto</span>
        </div>
        {all.areas.length === 0 ? (
          <p className="fin-note">Sem vendas confirmadas neste acesso.</p>
        ) : (
          all.areas.map((a) => (
            <button
              key={a.key}
              type="button"
              aria-pressed={a.key === segment}
              onClick={() => {
                onArea(a.key === segment ? undefined : a.key);
                setAreasOpen(false);
              }}
            >
              <span>{areaNames[a.key]}</span>
              <span className="fin-bar" aria-hidden="true">
                <i
                  style={{
                    width: all.areas[0].gross ? `${(100 * a.gross) / all.areas[0].gross}%` : "0%",
                  }}
                />
              </span>
              <span>{a.count}</span>
              <b>{brl(a.gross)}</b>
            </button>
          ))
        )}
      </div>
    </section>
  );
}

function Status({ row }: { row: Line }) {
  if (row.c.kind === "cancelled")
    return (
      <span className="fin-state" data-tone="warn">
        <TriangleAlert />
        Cancelado
      </span>
    );
  if (!row.c.installments.length)
    return (
      <span className="fin-state" data-tone="plan">
        <FileClock />
        Sem parcelas
      </span>
    );
  if (!row.remaining)
    return (
      <span className="fin-state" data-tone="ok">
        <CircleCheck />
        Quitado
      </span>
    );
  if (row.overdue)
    return (
      <span className="fin-state" data-tone="late">
        <Clock3 />
        Vencida · {fmtDate(row.next).slice(0, 5)}
      </span>
    );
  return (
    <span className="fin-state">
      <Clock3 />
      {row.next ? fmtDate(row.next) : "Conferir saldo"}
    </span>
  );
}

export function UnitList({ row, compact = false }: { row: Line; compact?: boolean }) {
  const terms = useUnitTerms();
  const units = row.c.units ?? [];
  if (!units.length) return <>{areaNames[row.segment]}</>;
  if (compact && units.length > 2)
    return (
      <>
        {areaNames[row.segment]} · {units.length} unidades
      </>
    );
  const groups = new Map<AreaKey, string[]>();
  for (const unit of units) {
    const key = isSegmentKey(unit.segment) ? unit.segment : "other";
    groups.set(key, [...(groups.get(key) ?? []), unit.code]);
  }
  return (
    <>
      {[...groups]
        .map(([key, codes]) =>
          isSegmentKey(key)
            ? `${segmentNames[key]} · ${termFor(terms.map, key)[codes.length === 1 ? "singular" : "plural"].toLowerCase()} ${codes.join(", ")}`
            : `${units.find((u) => u.sector)?.sector ?? areaNames[key]} · ${codes.join(", ")}`,
        )
        .join(" / ")}
    </>
  );
}

export function FinanceWorkspace({
  ledger,
  view,
  selected,
  onSelect,
  onFilter,
  onRefresh,
  refreshing,
  admin,
  canWrite,
}: Props) {
  const focus = useRef<HTMLButtonElement | null>(null);
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState<AreaKey>();
  const rows = useMemo(() => ledger.contracts.map((c) => line(c, ledger.today)), [ledger]);
  const sales = rows.filter((r) => r.c.kind === "sale");
  const filter: Filter =
    view && Object.hasOwn(filters, view)
      ? (view as Filter)
      : !sales.length && rows.length
        ? "outros"
        : "todas";
  const options = searchRows(rows, q, segment);
  const visible = options.filter((r) => matches(r, filter));
  const current = rows.find((r) => r.c.id === selected);
  const areas = summarize(sales).areas;
  function selectArea(next?: AreaKey) {
    setSegment(next);
    if (filter === "outros") onFilter("todas");
  }
  return (
    <div className="fin-workspace">
      <header className="fin-intro">
        <div>
          <h1>Financeiro Operacional</h1>
          <p>Vendas, parcelas e recebimentos · {fmtDate(ledger.today)}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Atualizar recebimentos"
        >
          <RefreshCw className={refreshing ? "motion-safe:animate-spin" : ""} />
          <span className="hidden sm:inline">Atualizar</span>
        </Button>
      </header>
      {!admin && (
        <p className="fin-note">
          Os totais consideram somente registros autorizados. Vendas privadas exigem acesso
          administrativo.
        </p>
      )}
      <Overview rows={sales} segment={segment} onArea={selectArea} />
      <section className="fin-register" aria-label="Vendas e contratos">
        <div className="fin-tools">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Buscar empresa, contrato ou unidade"
          />
          <NativeSelect
            value={segment ?? ""}
            aria-label="Filtrar por área"
            onChange={(e) => selectArea((e.target.value || undefined) as AreaKey | undefined)}
          >
            <option value="">Todas as áreas</option>
            {areas.map((a) => (
              <option key={a.key} value={a.key}>
                {areaNames[a.key]}
              </option>
            ))}
          </NativeSelect>
          {(q || segment) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQ("");
                setSegment(undefined);
              }}
            >
              <X />
              Limpar
            </Button>
          )}
        </div>
        <div className="fin-tabs" role="group" aria-label="Situação">
          {(Object.keys(filters) as Filter[]).map((key) => {
            const count = options.filter((r) => matches(r, key)).length;
            if (key === "outros" && !count && filter !== key) return null;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={key === filter}
                onClick={() => onFilter(key)}
              >
                {filters[key]} <span>{count}</span>
              </button>
            );
          })}
        </div>
        {filter === "outros" && (
          <p className="fin-note">
            Lançamentos fora das vendas confirmadas. Recebimentos de contratos cancelados devem ser
            revisados separadamente.
          </p>
        )}
        {!visible.length ? (
          <EmptyState
            title="Nenhum resultado"
            text="Confira a área, a busca e a situação selecionada."
          />
        ) : (
          <>
            <div className="fin-cols" aria-hidden="true">
              <span>Empresa · contrato</span>
              <span>Bruto</span>
              <span>Recebido</span>
              <span>Em aberto</span>
              <span>Próxima parcela</span>
            </div>
            <ul className="fin-list">
              {visible.map((row) => (
                <li key={row.c.id}>
                  <button
                    type="button"
                    className="fin-row"
                    aria-haspopup="dialog"
                    aria-expanded={row.c.id === selected}
                    onClick={(e) => {
                      focus.current = e.currentTarget;
                      onSelect(row.c.id);
                    }}
                  >
                    <span className="fin-party">
                      <strong>{row.c.company ?? "Empresa restrita"}</strong>
                      <small>
                        {row.c.number ?? "Sem número"} · <UnitList row={row} compact />
                      </small>
                    </span>
                    <span>
                      <small>Bruto</small>
                      {brl(row.c.grossCents)}
                    </span>
                    <span>
                      <small>Recebido</small>
                      {brl(row.received)}
                    </span>
                    <span>
                      <small>Em aberto</small>
                      <b>{row.c.kind === "cancelled" ? "—" : brl(row.remaining)}</b>
                    </span>
                    <Status row={row} />
                    <ChevronRight className="fin-chevron" size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Sheet
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) onSelect();
        }}
      >
        <SheetContent
          className="fin-sheet w-full sm:max-w-[620px]"
          onCloseAutoFocus={(e) => {
            if (focus.current?.isConnected) {
              e.preventDefault();
              focus.current.focus();
            }
          }}
        >
          <SheetHeader className="fin-detail-head">
            <SheetDescription>
              {current?.c.number ? `Contrato ${current.c.number}` : "Financeiro Operacional"}
            </SheetDescription>
            <SheetTitle>
              {current ? (current.c.company ?? "Detalhes da venda") : "Venda indisponível"}
            </SheetTitle>
          </SheetHeader>
          {current ? (
            <SaleDetail
              key={current.c.id}
              row={current}
              today={ledger.today}
              canWrite={canWrite}
              units={<UnitList row={current} />}
            />
          ) : (
            <p className="fin-note">O registro não está disponível nesta edição ou neste acesso.</p>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
