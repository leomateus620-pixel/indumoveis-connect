import { Link } from "@tanstack/react-router";
import { ChevronDown, ArrowUpRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  useCompanyParticipation,
  type CompanyEditionSummary,
  type CompanyParticipationDetail,
} from "@/lib/api";
import { type CompanySearch } from "@/lib/company-exhibitors";
import { Loading, ErrorBox } from "@/components/app/ui";
import { CompanyLogo } from "./CompanyLogo";
import { AreaMark } from "./AreaMark";
import { areaName } from "@/lib/company-exhibitors";
import "./companies.css";
import { CompanyIdentityDetails, Occupations } from "./CompanyDetails";
import { UnitChips, UnitSummaryLine } from "./CompanyUnits";
import type { CompanyUnitTotals } from "@/lib/company-units";
import { useUnitTerms, type UnitTerms } from "@/lib/use-unit-terms";

export function CompanyCard({
  company,
  editionId,
  editionYear,
  expanded,
  onExpandedChange,
  search,
  canWrite,
  onEdit,
  totals,
  terms,
}: {
  totals?: CompanyUnitTotals;
  terms?: UnitTerms;
  company: CompanyEditionSummary;
  editionId: string;
  editionYear?: number;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  search: CompanySearch;
  canWrite: boolean;
  onEdit: (detail: CompanyParticipationDetail) => void;
}) {
  const ownTerms = useUnitTerms();
  const unitTerms = terms ?? ownTerms;
  const details = useCompanyParticipation(company.id, editionId, expanded);
  const labels = company.area_labels ?? [];
  return (
    <Collapsible asChild open={expanded} onOpenChange={onExpandedChange}>
      <article
        className="company-card overflow-hidden rounded-lg border bg-card"
        aria-label={company.trade_name}
      >
        <div className="company-overview">
          <div className="company-identity">
            <CompanyLogo identity={company} year={editionYear} />
            <div>
              <h2>{company.trade_name || company.legal_name}</h2>
              {company.legal_name && company.legal_name !== company.trade_name && (
                <p>{company.legal_name}</p>
              )}
              {totals && totals.unit_count > 0 && <UnitSummaryLine totals={totals} terms={unitTerms} />}
            </div>
          </div>
          {totals && totals.unit_count > 0 && <UnitChips totals={totals} terms={unitTerms} />}
          <div className="company-areas" aria-label="Áreas e pavilhões">
            {labels.length ? (
              labels.map((label) => (
                <span key={label} title={label}>
                  <AreaMark label={label} />
                  <span className="sr-only">{label}</span>
                  <span aria-hidden>{areaName(label)}</span>
                </span>
              ))
            ) : (
              <small>Sem ocupação registrada</small>
            )}
          </div>
        </div>
        <CollapsibleTrigger
          className="flex min-h-11 w-full items-center justify-between gap-2 border-t px-3 text-left text-xs font-semibold text-primary transition-colors hover:bg-surface-subtle"
          aria-label={`${expanded ? "Recolher" : "Expandir"} dados de ${company.trade_name}`}
        >
          <span>{expanded ? "Recolher dados" : "Expandir dados"}</span>
          <ChevronDown
            aria-hidden
            className={`size-4 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="company-card-content border-t bg-surface-subtle">
          <div className="space-y-4 p-4">
            {details.isLoading ? (
              <Loading />
            ) : details.isError ? (
              <ErrorBox error={details.error} onRetry={() => void details.refetch()} />
            ) : details.data ? (
              <>
                <CompanyIdentityDetails detail={details.data} />
                <div className="space-y-2 border-t pt-3">
                  <h3 className="text-sm font-semibold">Ocupações</h3>
                  <Occupations occupations={details.data.occupations} compact editionId={editionId} />
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <Button size="sm" asChild>
                    <Link to="/empresas/$id" params={{ id: company.id }} search={search}>
                      Ficha completa
                      <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                  {canWrite && (
                    <Button size="sm" variant="outline" onClick={() => onEdit(details.data!)}>
                      <Pencil className="size-3.5" />
                      Editar
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Participação não encontrada.</p>
            )}
          </div>
        </CollapsibleContent>
      </article>
    </Collapsible>
  );
}
