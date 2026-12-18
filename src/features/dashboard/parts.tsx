import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import * as m from "motion/react-m";
import type { CommercialDashboardSearch } from "@/routes/_authenticated/_app/dashboard-comercial";
import type { AgendaSearch } from "@/lib/agenda-search";
import { brl } from "@/lib/format";
import type { ActionLink } from "./model";
import { CountUp, rise } from "./motion";

export type Wrap = (props: { className: string; children: ReactNode; label?: string }) => ReactNode;

export const commercialLink =
  (search: CommercialDashboardSearch = {}): Wrap =>
  ({ className, children, label }) => (
    <Link to="/dashboard-comercial" search={search} className={className} aria-label={label}>
      {children}
    </Link>
  );
export const mapLink =
  (status?: string): Wrap =>
  ({ className, children, label }) => (
    <Link to="/mapa" search={status ? { status } : {}} className={className} aria-label={label}>
      {children}
    </Link>
  );
export const agendaLink =
  (search: AgendaSearch = {}): Wrap =>
  ({ className, children, label }) => (
    <Link to="/agenda" search={search} className={className} aria-label={label}>
      {children}
    </Link>
  );
const plain: Wrap = ({ className, children }) => <div className={className}>{children}</div>;

export function actionLink(link: ActionLink): Wrap {
  return ({ className, children }) => {
    switch (link.kind) {
      case "deal":
        return (
          <Link to="/comercializacao" search={{ id: link.id }} className={className}>
            {children}
          </Link>
        );
      case "contract":
        return (
          <Link to="/contratos/$id" params={{ id: link.id }} className={className}>
            {children}
          </Link>
        );
      case "inspection":
        return (
          <Link to="/vistorias/$id" params={{ id: link.id }} className={className}>
            {children}
          </Link>
        );
      case "finance":
        return (
          <Link to="/financeiro" search={{ view: "vencidas" }} className={className}>
            {children}
          </Link>
        );
      default:
        return (
          <Link
            to="/agenda"
            search={{
              ...(link.day ? { day: link.day } : {}),
              ...(link.activity ? { activity: link.activity } : {}),
            }}
            className={className}
          >
            {children}
          </Link>
        );
    }
  };
}

/** "R$" pequeno, inteiro grande, centavos discretos. */
export function Money({ cents }: { cents: number }) {
  const text = brl(Math.round(cents));
  const match = /^(\D+)([\d.]+)(,\d+)?$/.exec(text.replace(/\u00a0/g, " "));
  if (!match) return <>{text}</>;
  return (
    <>
      <small>{match[1]!.trim()}</small>
      {match[2]}
      {match[3] && <small>{match[3]}</small>}
    </>
  );
}
export function MoneyCount({ cents }: { cents: number }) {
  return <CountUp value={cents} label={brl(cents)} render={(n) => <Money cents={n} />} />;
}

/** Barrinhas verticais: sempre derivadas de dados reais; a última em destaque. */
export function MicroBars({ values, alert }: { values: number[]; alert?: boolean }) {
  const max = Math.max(...values, 0);
  if (!values.length) return null;
  return (
    <span className="dx-micro" aria-hidden="true" data-alert={alert || undefined}>
      {values.map((v, i) => (
        <i key={i} style={{ height: `${max > 0 ? Math.max(14, (v / max) * 100) : 14}%` }} />
      ))}
    </span>
  );
}

export function Kpi({
  icon,
  label,
  value,
  unit,
  bars,
  alert,
  children,
  wrap = plain,
  action,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  unit?: string;
  bars: number[];
  alert?: boolean;
  children: ReactNode;
  wrap?: Wrap;
  action?: string;
}) {
  return (
    <m.div className="dx-kpi" variants={rise}>
      {wrap({
        className: "dx-kpi-body",
        label: action,
        children: (
          <>
            <span className="dx-kpi-label">
              {icon}
              {label}
            </span>
            <strong className="dx-kpi-value tnum">
              {value}
              {unit && <em>{unit}</em>}
            </strong>
            <MicroBars values={bars} alert={alert} />
            <span className="dx-kpi-context">{children}</span>
          </>
        ),
      })}
    </m.div>
  );
}

export function Progress({
  parts,
  label,
}: {
  parts: { value: number; tone?: "main" | "soft" | "alert" }[];
  label: string;
}) {
  return (
    <span className="dx-progress" role="img" aria-label={label}>
      {parts.map((p, i) => (
        <i
          key={i}
          data-tone={p.tone ?? "main"}
          style={{ width: `${Math.max(0, Math.min(100, p.value))}%` }}
        />
      ))}
    </span>
  );
}
