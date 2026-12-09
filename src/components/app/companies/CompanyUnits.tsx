import { RelatedLink } from "@/components/app/shared";
import { StatusBadge } from "@/components/app/ui";
import { CONTRACT_STATUS, DEAL_STATUS, area, brl } from "@/lib/format";
import {
  collectiveLabel,
  groupUnitsBySegment,
  unitTotals,
  type CompanyUnit,
  type CompanyUnitTotals,
} from "@/lib/company-units";
import { isSegmentKey, segmentName, type SegmentKey } from "@/lib/terminology";
import type { UnitTerms } from "@/lib/use-unit-terms";

export function compactBrl(cents: number) {
  const value = cents / 100;
  if (value >= 1_000_000)
    return `R$ ${(value / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (value >= 10_000)
    return `R$ ${(value / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return brl(cents);
}

function contractText(number: string | null, status: string | null) {
  if (!number) return null;
  return `Contrato ${number}${status ? ` (${CONTRACT_STATUS[status]?.label ?? status})` : ""}`;
}

/** "246 módulos · 824 m² · R$ 19,4 mi · Contrato 2027-0003 (Elaboração)" */
export function UnitSummaryLine({ totals, terms }: { totals: CompanyUnitTotals; terms: UnitTerms }) {
  const parts = [
    terms.describe(totals.segment_counts ?? {}),
    area(Number(totals.area_m2) || 0),
    totals.price_cents != null ? compactBrl(Number(totals.price_cents)) : null,
    contractText(totals.contract_number, totals.contract_status),
  ].filter(Boolean);
  return <p className="company-unit-summary tnum">{parts.join(" · ")}</p>;
}

export function UnitChips({ totals, terms }: { totals: CompanyUnitTotals; terms: UnitTerms }) {
  const entries = Object.entries(totals.segment_counts ?? {}) as [string, number][];
  return (
    <ul className="company-unit-chips" aria-label="Unidades por pavilhão ou área">
      {entries.map(([key, count]) => {
        const seg = isSegmentKey(key) ? key : null;
        return (
          <li key={key}>
            {segmentName(seg)} · {terms.unit(seg, count, true)}
          </li>
        );
      })}
    </ul>
  );
}

export function CompanyUnitsSection({
  units,
  terms,
}: {
  units: CompanyUnit[];
  terms: UnitTerms;
}) {
  if (!units.length)
    return (
      <p className="text-sm text-muted-foreground">
        Nenhum {terms.heading([]).toLowerCase()} adquirido nesta edição.
      </p>
    );
  const groups = groupUnitsBySegment(units);
  const totals = unitTotals(units);
  return (
    <div className="space-y-5">
      <p className="text-sm">
        <strong>{terms.describe(totals.counts)}</strong> · {area(totals.area)}
        {totals.priceCents != null && ` · ${brl(totals.priceCents)}`}
      </p>
      {groups.map((group) => (
        <section key={group.key ?? "outros"} className="space-y-2">
          <h3 className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
            <span>{group.name}</span>
            <span className="tnum text-xs font-normal text-muted-foreground">
              {terms.unit(group.key as SegmentKey | null, group.units.length, true)} ·{" "}
              {area(group.area)}
              {group.priceCents != null && ` · ${brl(group.priceCents)}`}
            </span>
          </h3>
          <div className="overflow-x-auto rounded-md border bg-card">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="sr-only">
                {terms.unit(group.key as SegmentKey | null, 2)} de {group.name}
              </caption>
              <thead className="bg-surface-subtle text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">{terms.unit(group.key as SegmentKey | null)}</th>
                  <th className="px-3 py-2 text-right font-medium">Metragem</th>
                  <th className="px-3 py-2 text-right font-medium">Valor</th>
                  <th className="px-3 py-2 font-medium">Situação</th>
                  <th className="px-3 py-2 font-medium">Contrato</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {group.units.map((unit) => {
                  const note = collectiveLabel(unit);
                  return (
                    <tr key={`${unit.role}-${unit.space_id}`}>
                      <td className="px-3 py-2">
                        <RelatedLink type="space" id={unit.space_id}>
                          {unit.code}
                        </RelatedLink>
                        {note && <small className="block text-muted-foreground">{note}</small>}
                      </td>
                      <td className="tnum px-3 py-2 text-right">
                        {unit.area_m2 != null ? area(Number(unit.area_m2)) : "—"}
                      </td>
                      <td className="tnum px-3 py-2 text-right">
                        {unit.price_cents != null ? brl(Number(unit.price_cents)) : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge map={DEAL_STATUS} value={unit.deal_status} />
                      </td>
                      <td className="px-3 py-2">
                        {unit.contract_id ? (
                          <RelatedLink type="contract" id={unit.contract_id}>
                            {unit.contract_number}
                          </RelatedLink>
                        ) : (
                          "—"
                        )}
                        {unit.contract_status && (
                          <small className="block text-muted-foreground">
                            {CONTRACT_STATUS[unit.contract_status]?.label ?? unit.contract_status}
                          </small>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
