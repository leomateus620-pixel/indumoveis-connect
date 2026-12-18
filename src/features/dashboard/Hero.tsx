import { useMemo, useState } from "react";
import * as m from "motion/react-m";
import { TrendingUp } from "lucide-react";
import type { CommercialFinancialTotals, CommercialSalesEvent } from "@/lib/commercial";
import { brl } from "@/lib/format";
import {
  count,
  curvePath,
  percent,
  segmentSeries,
  timeSeries,
  type HeroMetric,
  type Inventory,
} from "./model";
import { CountUp, spring } from "./motion";
import { MoneyCount, Progress } from "./parts";

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean; hint?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="dx-toggle" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          disabled={o.disabled}
          title={o.hint}
          onClick={() => onChange(o.value)}
        >
          <m.span
            className="dx-toggle-pill"
            initial={false}
            animate={{ opacity: o.value === value ? 1 : 0, scale: o.value === value ? 1 : 0.9 }}
            transition={spring}
          />
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 0 });

export function Hero({
  inventory,
  totals,
  monetary,
  events,
  unitsLabel,
}: {
  inventory: Inventory;
  totals?: CommercialFinancialTotals | null;
  monetary: boolean;
  events?: CommercialSalesEvent[];
  unitsLabel: string;
}) {
  const canValue = monetary && inventory.valueBasis != null && totals?.contractedCents != null;
  const [metric, setMetric] = useState<HeroMetric>("valor");
  const [mode, setMode] = useState<"segmentos" | "tempo">("segmentos");
  const [active, setActive] = useState<number | null>(null);
  const timeline = useMemo(() => timeSeries(events), [events]);
  const byTime = mode === "tempo" && timeline.length > 0;
  const money = !byTime && canValue && metric === "valor";
  const series = useMemo(
    () => segmentSeries(inventory, money ? "valor" : "unidades"),
    [inventory, money],
  );
  const points = byTime ? timeline : series.points;
  const target = byTime ? null : series.target;
  const last = points[points.length - 1]?.cumulative ?? 0;
  const max = Math.max(target ?? 0, ...points.map((p) => p.cumulative), 1) * 1.14;
  const path = useMemo(
    () =>
      curvePath(
        points.map((p) => Math.max(0, p.cumulative)),
        max,
      ),
    [points, max],
  );
  const fmt = (n: number) => (money ? brl(n) : count(n));
  const axis = (n: number) => (money ? `R$ ${compact.format(n / 100)}` : compact.format(n));
  const taken = inventory.source === "commercial" ? "vendidas" : "indisponíveis";
  const takenUnits = inventory.source === "commercial" ? "vendidos" : "indisponíveis";
  const title = byTime
    ? "Vendas assinadas ao longo do tempo"
    : money
      ? "Contratado frente ao potencial"
      : "Ocupação frente ao inventário";
  const caption = byTime
    ? "Acumulado pelas datas de assinatura registradas."
    : money
      ? `${inventory.valueBasis === "contracted" ? "Valor dos espaços contratados" : "Valor de tabela das unidades vendidas"}, acumulado por segmento, do menor para o maior.`
      : `Unidades ${taken}, acumuladas por segmento, do menor para o maior.`;
  const targetY = target ? 100 - (target / max) * 100 : null;
  const end = path.coords[path.coords.length - 1];
  const tip = active != null ? points[active] : undefined;
  const tipAt = active != null ? path.coords[active] : undefined;

  const contracted = totals?.contractedCents ?? 0;
  const gross = inventory.grossCents;

  return (
    <section className="dx-row dx-hero" aria-labelledby="dx-hero-title">
      <header className="dx-section-head">
        <span className="dx-glyph" aria-hidden="true">
          <TrendingUp size={16} />
        </span>
        <div className="dx-section-title">
          <h2 id="dx-hero-title">{title}</h2>
          <p>{caption}</p>
        </div>
        <div className="dx-hero-controls">
          {canValue && !byTime && (
            <Segmented
              label="Medida do gráfico"
              value={metric}
              onChange={setMetric}
              options={[
                { value: "valor", label: "Valor" },
                { value: "unidades", label: "Unidades" },
              ]}
            />
          )}
          {inventory.source === "commercial" && (
            <Segmented
              label="Modo do gráfico"
              value={byTime ? "tempo" : "segmentos"}
              onChange={setMode}
              options={[
                { value: "segmentos", label: "Consolidado" },
                {
                  value: "tempo",
                  label: "Evolução no tempo",
                  disabled: !timeline.length,
                  ...(timeline.length
                    ? {}
                    : { hint: "Disponível quando houver datas de assinatura registradas" }),
                },
              ]}
            />
          )}
        </div>
      </header>
      {inventory.source === "commercial" && !timeline.length && (
        <p className="dx-note">
          Evolução no tempo indisponível: as vendas desta edição ainda não têm data de assinatura
          registrada.
        </p>
      )}

      <div className="dx-chart-wrap">
        <div className="dx-chart" onMouseLeave={() => setActive(null)}>
          <div className="dx-plot">
            <m.div
              key={`${byTime}-${money}`}
              className="dx-reveal"
              initial={{ clipPath: "inset(0 100% 0 0)" }}
              animate={{ clipPath: "inset(0 0% 0 0)" }}
              transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <svg
                className="dx-atmos"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {[16, 10, 5].map((dy, i) => (
                  <path
                    key={dy}
                    d={path.line}
                    className="dx-streak"
                    transform={`translate(0 ${dy})`}
                    style={{ opacity: 0.22 + i * 0.14 }}
                  />
                ))}
                <path d={path.line} className="dx-halo" />
              </svg>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="dx-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="var(--dx-glow)" stopOpacity="0.3" />
                    <stop offset="0.6" stopColor="var(--dx-plum)" stopOpacity="0.1" />
                    <stop offset="1" stopColor="var(--dx-plum)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={path.area} fill="url(#dx-area)" />
                <path d={path.line} className="dx-line" />
              </svg>
            </m.div>
            {[0.25, 0.5, 0.75].map((f) => (
              <span key={f} className="dx-gridline" style={{ top: `${100 - f * 100}%` }}>
                <b className="tnum">{axis(max * f)}</b>
              </span>
            ))}
            {targetY != null && target != null && (
              <span className="dx-target" style={{ top: `${targetY}%` }}>
                <b className="tnum">
                  {money ? "Potencial bruto de tabela" : "Inventário total"} · {fmt(target)}
                </b>
              </span>
            )}
            {end && <span className="dx-flare" style={{ left: `${end.x}%`, top: `${end.y}%` }} />}
            {path.coords.map((c, i) => (
              <span
                key={points[i]!.key}
                className="dx-dot"
                data-active={active === i || undefined}
                style={{ left: `${c.x}%`, top: `${c.y}%` }}
              />
            ))}
            {path.coords.map((c, i) => {
              const p = points[i]!;
              const step = 100 / points.length;
              return (
                <button
                  key={p.key}
                  type="button"
                  className="dx-hit"
                  style={{ left: `${c.x - step}%`, width: `${step}%` }}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(i)}
                  aria-label={`${p.label}: ${fmt(p.value)}; acumulado ${fmt(p.cumulative)}`}
                />
              );
            })}
            {tip && tipAt && (
              <span
                className="dx-tip"
                role="status"
                data-side={tipAt.x > 55 ? "left" : "right"}
                style={{ left: `${tipAt.x}%`, top: `${tipAt.y}%` }}
              >
                <b>{tip.label}</b>
                <span className="tnum">
                  {tip.value >= 0 ? "+" : "−"}
                  {fmt(Math.abs(tip.value))}
                </span>
                <small className="tnum">Acumulado {fmt(tip.cumulative)}</small>
              </span>
            )}
          </div>
          <div className="dx-xaxis" aria-hidden="true">
            {points.map((p, i) =>
              points.length > 8 &&
              i % Math.ceil(points.length / 6) &&
              i !== points.length - 1 ? null : (
                <span
                  key={p.key}
                  data-active={active === i || undefined}
                  style={{ left: `${((i + 1) / points.length) * 100}%` }}
                >
                  {p.short}
                </span>
              ),
            )}
          </div>
        </div>

        <aside className="dx-callout" aria-label="Resumo do gráfico">
          {byTime ? (
            <>
              <p>
                <span>Vendas assinadas</span>
              </p>
              <strong className="tnum">
                <CountUp value={last} label={count(last)} render={(n) => count(Math.round(n))} />
              </strong>
            </>
          ) : money ? (
            <>
              <p>
                <span>Contratado</span>
                {gross ? (
                  <b className="tnum">{percent((contracted / gross) * 100)} do potencial</b>
                ) : null}
              </p>
              <strong className="tnum">
                <MoneyCount cents={contracted} />
              </strong>
              {gross ? (
                <Progress
                  label={`${brl(contracted)} contratados de ${brl(gross)} de potencial bruto de tabela`}
                  parts={[
                    { value: ((totals?.spaceCents ?? contracted) / gross) * 100 },
                    { value: ((totals?.feesCents ?? 0) / gross) * 100, tone: "soft" },
                  ]}
                />
              ) : null}
              <small>
                {totals?.feesCents ? (
                  <>
                    <i data-tone="main" /> espaços {brl(totals.spaceCents ?? 0)}
                    <i data-tone="soft" /> taxas {brl(totals.feesCents)}
                  </>
                ) : (
                  "Total dos contratos da edição"
                )}
              </small>
            </>
          ) : (
            <>
              <p>
                <span>
                  {unitsLabel} {takenUnits}
                </span>
                <b className="tnum">{percent(inventory.percent)}</b>
              </p>
              <strong className="tnum">
                <CountUp
                  value={inventory.taken}
                  label={count(inventory.taken)}
                  render={(n) => count(Math.round(n))}
                />
                <em>de {count(inventory.total)}</em>
              </strong>
              <Progress
                label={`${count(inventory.taken)} de ${count(inventory.total)}`}
                parts={[{ value: inventory.percent ?? 0 }]}
              />
              <small>{count(inventory.available)} disponíveis</small>
            </>
          )}
        </aside>
      </div>

      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{byTime ? "Data" : "Segmento"}</th>
            <th scope="col">Valor</th>
            <th scope="col">Acumulado</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <th scope="row">{p.label}</th>
              <td>{fmt(p.value)}</td>
              <td>{fmt(p.cumulative)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
