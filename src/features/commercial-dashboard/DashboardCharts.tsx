import { useState } from "react";
import {
  ArrowDownWideNarrow,
  Building2,
  CarFront,
  Check,
  ChevronRight,
  ListOrdered,
  Map,
  Table2,
} from "lucide-react";
import { NativeSelect } from "@/components/app/ui";
import {
  formatCommercialPercent as percent,
  type CommercialSalesEvent,
  type CommercialSegmentAggregate,
  type CommercialSegmentKey,
} from "@/lib/commercial";
import { fmtDate } from "@/lib/format";
import { count, sortSegments, statusSeries, type SegmentOrder } from "./presentation";

function SegmentMeter({ row }: { row: CommercialSegmentAggregate }) {
  return (
    <span className="cd-meter">
      <span className="cd-track" aria-hidden="true">
        {statusSeries.map(
          ({ status, field }) =>
            row[field] > 0 && (
              <span
                key={status}
                data-status={status}
                style={{ width: `${(100 * row[field]) / row.total}%` }}
              />
            ),
        )}
      </span>
      <span className="cd-breakdown" aria-hidden="true">
        {statusSeries.map(({ status, field, label }) => (
          <span key={field}>
            <i data-status={status} />
            {label}{" "}
            <b>
              {count(row[field])} de {count(row.total)}
            </b>
          </span>
        ))}
      </span>
    </span>
  );
}

export function SegmentComparison({
  segments,
  selected,
  onSelect,
}: {
  segments: CommercialSegmentAggregate[];
  selected?: CommercialSegmentKey;
  onSelect: (segment?: CommercialSegmentKey) => void;
}) {
  const [order, setOrder] = useState<SegmentOrder>("padrao");
  const [counts, setCounts] = useState(false);
  return (
    <section aria-labelledby="cd-comparison-title" className="cd-comparison">
      <div className="cd-section-heading">
        <div>
          <h2 id="cd-comparison-title">Ocupação por segmento</h2>
          <ul className="cd-legend" aria-label="Situações comerciais">
            {statusSeries.map(({ status, label }) => (
              <li key={status}>
                <i data-status={status} />
                {label}
              </li>
            ))}
          </ul>
        </div>
        <div className="cd-matrix-options">
          <button
            className="cd-counts"
            type="button"
            aria-pressed={counts}
            aria-controls="cd-matrix"
            onClick={() => setCounts(!counts)}
          >
            <ListOrdered aria-hidden="true" size={18} /> Contagens
          </button>
          <label className="cd-order">
            <ArrowDownWideNarrow aria-hidden="true" size={18} />
            <NativeSelect
              aria-label="Ordenar segmentos"
              value={order}
              onChange={(e) => setOrder(e.target.value as SegmentOrder)}
            >
              <option value="padrao">Por segmento</option>
              <option value="disponibilidade">Mais disponíveis</option>
              <option value="ocupacao">Maior ocupação</option>
              <option value="nome">Por nome</option>
            </NativeSelect>
          </label>
        </div>
      </div>
      <div className="cd-matrix" id="cd-matrix" data-counts={counts}>
        <div className="cd-matrix-row cd-matrix-head" aria-hidden="true">
          <span>Segmento</span>
          <span className="cd-scale">
            {[0, 25, 50, 75, 100].map((n) => (
              <span key={n}>{n}%</span>
            ))}
          </span>
          <span>Vendidos / total</span>
          <span>Disponíveis</span>
          <span>Vendidos (%)</span>
        </div>
        {sortSegments(segments, order).map((row) => {
          const Icon = row.pavilionNumber ? Building2 : row.key === "automobile" ? CarFront : Map;
          const active = selected === row.key;
          return (
            <button
              type="button"
              key={row.key}
              className="cd-matrix-row"
              aria-pressed={active}
              aria-description={
                row.total
                  ? [
                      ...statusSeries.map(
                        ({ field, label }) =>
                          `${label} ${count(row[field])} de ${count(row.total)}`,
                      ),
                      `${percent(row.soldPercent)} vendidos`,
                    ].join(". ")
                  : undefined
              }
              onClick={() => onSelect(active ? undefined : row.key)}
            >
              <span className="cd-name">
                <Icon aria-hidden="true" size={20} strokeWidth={1.7} />
                <span>
                  <strong>{row.label}</strong>
                  <small>{row.description}</small>
                </span>
              </span>
              {row.total ? (
                <>
                  <SegmentMeter row={row} />
                  <span className="cd-fraction">
                    <b>{count(row.sold)}</b> / {count(row.total)} <small>vendidos</small>
                  </span>
                  <span className="cd-available">
                    <b>{count(row.available)}</b>
                    <small> disponíveis</small>
                  </span>
                  <strong className="cd-ratio">{percent(row.soldPercent)}</strong>
                </>
              ) : (
                <span className="cd-missing">Sem inventário comercial confirmado</span>
              )}
              {active ? (
                <Check aria-hidden="true" size={18} />
              ) : (
                <ChevronRight aria-hidden="true" size={18} />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function HistorySeries({ events }: { events: CommercialSalesEvent[] }) {
  const [selected, setSelected] = useState(events.length - 1);
  const index = Math.min(selected, events.length - 1);
  const current = events[index];
  const times = events.map((e) => Date.parse(e.date));
  const peak = Math.max(1, ...events.flatMap((e) => [e.signed, e.cancelled]));
  const x = (i: number) =>
    times.length === 1
      ? 50
      : 2 + ((times[i] - times[0]) * 96) / Math.max(1, times[times.length - 1] - times[0]);
  const selectAt = (position: number) =>
    setSelected(
      events.reduce(
        (best, _, i) => (Math.abs(x(i) - position) < Math.abs(x(best) - position) ? i : best),
        0,
      ),
    );
  return (
    <div className="cd-series">
      <div className="cd-reading" aria-live="polite">
        <b>{fmtDate(current.date)}</b>
        <span>
          Assinaturas <b>{current.signed}</b>
        </span>
        <span>
          Cancelamentos <b>{current.cancelled}</b>
        </span>
      </div>
      <div
        className="cd-plot"
        role="slider"
        aria-label="Unidades por data. Use as setas para percorrer o histórico."
        tabIndex={0}
        aria-valuemin={1}
        aria-valuenow={index + 1}
        aria-valuemax={events.length}
        aria-valuetext={`${fmtDate(current.date)}, ${current.signed} assinaturas e ${current.cancelled} cancelamentos`}
        onKeyDown={(e) => {
          const position = (
            {
              Home: 0,
              End: events.length - 1,
              ArrowLeft: index - 1,
              ArrowRight: index + 1,
              ArrowDown: index - 1,
              ArrowUp: index + 1,
            } as Record<string, number>
          )[e.key];
          if (position == null) return;
          e.preventDefault();
          setSelected(Math.max(0, Math.min(events.length - 1, position)));
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          selectAt(((e.clientX - rect.left) * 100) / rect.width);
        }}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          selectAt(((e.clientX - rect.left) * 100) / rect.width);
        }}
      >
        <span className="cd-peak" aria-hidden="true">
          {peak}
        </span>
        <span className="cd-zero" aria-hidden="true">
          0
        </span>
        {events.map((e, i) => (
          <span
            key={e.date}
            className="cd-timepoint"
            data-active={i === index}
            style={{ left: `${x(i)}%` }}
            aria-hidden="true"
          >
            <i style={{ height: `${(100 * e.signed) / peak}%` }} />
            <i style={{ height: `${(100 * e.cancelled) / peak}%` }} />
          </span>
        ))}
      </div>
      <div className="cd-ends">
        <span>{fmtDate(events[0].date)}</span>
        {events.length > 1 && <span>{fmtDate(events[events.length - 1].date)}</span>}
      </div>
      <details>
        <summary>
          <Table2 size={18} aria-hidden="true" /> Ver tabela por data
        </summary>
        <table>
          <caption className="sr-only">Unidades por transição comercial registrada</caption>
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Assinaturas</th>
              <th scope="col">Cancelamentos</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.date}>
                <th scope="row">{fmtDate(e.date)}</th>
                <td>{e.signed}</td>
                <td>{e.cancelled}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export function SalesHistory({
  events,
  onImported,
}: {
  events: CommercialSalesEvent[];
  onImported?: () => void;
}) {
  return (
    <section className="cd-history" aria-labelledby="cd-sales-history">
      <h2 id="cd-sales-history">Assinaturas e cancelamentos por data</h2>
      {events.length ? (
        <>
          <p>Unidades com transições registradas. As datas de importação não entram na série.</p>
          <HistorySeries events={events} />
        </>
      ) : onImported ? (
        <p>
          Há vendas importadas neste recorte. A evolução usa datas de assinatura e cancelamento
          registradas.{" "}
          <button className="cd-text-button" type="button" onClick={onImported}>
            Ver vendas importadas
          </button>
        </p>
      ) : (
        <p>Não há assinaturas ou cancelamentos com data registrada neste recorte.</p>
      )}
    </section>
  );
}
