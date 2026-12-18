import { Link } from "@tanstack/react-router";
import { MapPin, Plus, Search, UserRoundPlus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/app/ui";
import { editionLabel, type CompanySearch } from "@/lib/company-exhibitors";
import type { Edition } from "@/lib/api";
import { DirectoryFilter } from "../DirectoryFilter";
import { AreaMark } from "./AreaMark";
import { areaName } from "@/lib/company-exhibitors";
import "./companies.css";
import { CONTRACT_STATUS } from "@/lib/format";
import { rememberCompaniesScroll } from "@/features/exhibitor-origin/model";

export function CompaniesHeader({
  editions,
  edition,
  search,
  areas,
  contractStatuses = [],
  unitNames,
  count,
  loading,
  canWrite,
  showOrigin,
  onChange,
  onCreate,
  onReuse,
}: {
  editions: Edition[];
  edition?: Edition;
  search: CompanySearch;
  areas: string[];
  contractStatuses?: string[];
  unitNames: { modulo: string; lote: string };
  count: number;
  loading?: boolean;
  canWrite: boolean;
  /** Mostra o atalho do mapa de origem (leitura de Empresas e do Comercial). */
  showOrigin?: boolean;
  onChange: (patch: Partial<CompanySearch>) => void;
  onCreate: () => void;
  onReuse: () => void;
}) {
  return (
    <div className="directory-toolbar companies-directory">
      <div className="directory-title-row">
        <div className="companies-header-identity">
          <h1 id="companies-title" className="directory-heading">
            Empresas <span className="companies-title-secondary">/ Expositores</span>
          </h1>
          <label className="companies-header-edition" htmlFor="companies-header-edition">
            <span>Edição</span>
            <NativeSelect
              id="companies-header-edition"
              value={edition?.id ?? ""}
              disabled={!editions.length}
              onChange={(event) =>
                onChange({ edition: event.target.value, expanded: undefined, area: undefined })
              }
            >
              {!editions.length && <option value="">Carregando…</option>}
              {!edition && !!editions.length && <option value="">Selecione</option>}
              {editions.map((item) => (
                <option key={item.id} value={item.id}>
                  {editionLabel(item)}
                </option>
              ))}
            </NativeSelect>
          </label>
          {showOrigin && (
            <Link
              to="/empresas/origem"
              search={{ ...search, edition: edition?.id }}
              className="companies-header-origin"
              aria-label="Origem dos expositores"
              onClick={() => rememberCompaniesScroll(window.scrollY)}
            >
              <MapPin className="size-4" aria-hidden />
              <span className="companies-header-origin-full">Origem dos expositores</span>
              <span className="companies-header-origin-short" aria-hidden>
                Origem
              </span>
            </Link>
          )}
        </div>
        {canWrite && (
          <div className="companies-header-actions">
            <Button type="button" size="sm" disabled={!edition} onClick={onCreate}>
              <Plus className="size-4" />
              Nova empresa
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={!edition} onClick={onReuse}>
              <UserRoundPlus className="size-4" />
              Adicionar de outra edição
            </Button>
          </div>
        )}
      </div>
      <div className="directory-filter-row">
        <div className="directory-search">
          <Search className="size-4" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar empresa por nome, razão social ou documento"
            placeholder="Nome, razão social ou documento"
            value={search.q ?? ""}
            onChange={(event) => onChange({ q: event.target.value || undefined })}
          />
        </div>
        <div
          className="directory-filter-group"
          role="group"
          aria-label="Filtrar por área ou pavilhão"
        >
          <DirectoryFilter
            label="Todas"
            title="Todas as áreas"
            selected={!search.area}
            onClick={() => onChange({ area: undefined })}
            icon={<AreaMark label="" />}
          />
          {areas.map((label) => (
            <DirectoryFilter
              key={label}
              label={areaName(label)}
              title={label}
              selected={search.area === label}
              onClick={() => onChange({ area: label })}
              icon={<AreaMark label={label} />}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect
            aria-label="Filtrar por tipo de unidade"
            value={search.unit ?? ""}
            onChange={(event) =>
              onChange({ unit: (event.target.value || undefined) as CompanySearch["unit"] })
            }
          >
            <option value="">Todos os tipos</option>
            <option value="modulo">{unitNames.modulo}</option>
            <option value="lote">{unitNames.lote}</option>
          </NativeSelect>
          <NativeSelect
            aria-label="Filtrar por status do contrato"
            value={search.contract ?? ""}
            onChange={(event) => onChange({ contract: event.target.value || undefined })}
          >
            <option value="">Todos os contratos</option>
            {contractStatuses.map((status) => (
              <option key={status} value={status}>
                Contrato: {CONTRACT_STATUS[status]?.label ?? status}
              </option>
            ))}
            <option value="sem">Sem contrato</option>
          </NativeSelect>
        </div>
        {(search.q || search.area || search.unit || search.contract) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="companies-header-clear"
            aria-label="Limpar filtros"
            onClick={() =>
              onChange({ q: undefined, area: undefined, unit: undefined, contract: undefined })
            }
          >
            <X className="size-4" />
            <span>Limpar</span>
          </Button>
        )}
        <p className="companies-header-count" role="status">
          {loading ? (
            "Carregando empresas…"
          ) : (
            <>
              <strong className="tnum">{count}</strong> {count === 1 ? "empresa" : "empresas"}
            </>
          )}
        </p>
      </div>
    </div>
  );
}
