import { priceReason, quoteFor } from "@/lib/commercial-reconciliation";
import { CommercialEvidence } from "@/features/commercial-map/CommercialEvidence";
import { ControlSummary } from "./ControlSummary";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { useMemo, useState } from "react";
import { ArrowUpRight, FilterX } from "lucide-react";
import { Link } from "@tanstack/react-router";
import {
  DataList,
  EmptyState,
  Field,
  NativeSelect,
  SearchInput,
  StatusBadge,
} from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { area, brl, DEAL_STATUS, SPACE_STATUS } from "@/lib/format";
import type {
  CommercialLot,
  CommercialLotStatus,
  CommercialSegmentAggregate,
} from "@/lib/commercial";
import {
  count,
  selectLots,
  statusSeries,
  issueLabels,
  type UnitIssue,
  type UnitOrder,
} from "./presentation";
import { useResultsPage } from "./ResultsPager";
import { commercialPriceLabel, commercialUnitPrice } from "@/lib/commercial";
import { CommercialSaleFacts } from "@/features/guided-sales/CommercialSaleFacts";

const interiorRoutes = {
  p3: "/mapa/pavilhoes/3/interior",
  p8: "/mapa/pavilhoes/8/interior",
  p12: "/mapa/pavilhoes/12/interior",
  p13: "/mapa/pavilhoes/13/interior",
} as const;

function DealSummary({ lot, financial }: { lot: CommercialLot; financial: boolean }) {
  if (!lot.deal) return <>—</>;
  return (
    <span className="cd-deal-summary">
      {lot.deal.companyName && <strong>{lot.deal.companyName}</strong>}
      <StatusBadge map={DEAL_STATUS} value={lot.deal.status} />
      {financial && lot.deal.spacePriceCents != null && (
        <span className="tnum">
          {lot.status === "vendido" && "Alocação técnica · "}
          {brl(lot.deal.spacePriceCents)}
        </span>
      )}
    </span>
  );
}

const pendingPrice: Record<string, string> = {
  area_pending: "Metragem a confirmar",
  corner_pending: "Classificação de esquina pendente",
  no_tariff: "Tarifa não definida",
};

const cornerLabel: Record<string, string> = {
  corner: "Esquina confirmada",
  regular: "Unidade regular",
  pending: "Classificação a confirmar",
};

function LotSheet({
  selected,
  lot,
  segment,
  financial,
  onClose,
  restoreFocus,
}: {
  selected?: string;
  lot?: CommercialLot;
  segment?: CommercialSegmentAggregate;
  financial: boolean;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const unitTerms = useUnitTerms();
  const interior =
    lot && Object.hasOwn(interiorRoutes, lot.segmentKey)
      ? interiorRoutes[lot.segmentKey as keyof typeof interiorRoutes]
      : undefined;
  return (
    <Sheet
      open={!!selected}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        className="cd-sheet w-full overflow-y-auto sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <SheetHeader className="cd-sheet-heading">
          <SheetDescription>{segment?.label ?? "Inventário comercial"}</SheetDescription>
          <SheetTitle className="cd-sheet-title">
            {lot ? `${unitTerms.unit(lot.segmentKey)} ${lot.code}` : "Detalhes da unidade"}
          </SheetTitle>
        </SheetHeader>
        {lot ? (
          <>
            <div className="cd-sheet-status">
              <StatusBadge map={SPACE_STATUS} value={lot.status} />
            </div>
            <section className="cd-sheet-section" aria-labelledby="cd-sheet-lot">
              <h3 id="cd-sheet-lot">Dados da unidade</h3>
              <dl className="cd-sheet-fields">
                <Field label="Localização">{segment?.label}</Field>
                <Field label="Área cadastrada">
                  {area(lot.areaM2)}
                  {lot.areaPending && (
                    <small className="cd-field-note">
                      {lot.areaM2 != null
                        ? "Validação documental em aberto"
                        : "Metragem a confirmar"}
                    </small>
                  )}
                </Field>
                {lot.cornerState && cornerLabel[lot.cornerState] && (
                  <Field label="Classificação">{cornerLabel[lot.cornerState]}</Field>
                )}
                {financial && (
                  <>
                    {lot.pricingBasis !== "fixed" && (
                      <Field label="Tarifa por m²">
                        {lot.tariffCents == null ? "Pendente" : brl(lot.tariffCents)}
                      </Field>
                    )}
                    <Field
                      label={
                        lot.pricingBasis === "fixed" ? "Preço por espaço" : "Valor bruto de tabela"
                      }
                    >
                      {lot.grossCents == null ? "A confirmar" : brl(lot.grossCents)}
                      {!lot.control && lot.grossCents == null && lot.referenceCents != null && (
                        <small className="cd-field-note">
                          Referência técnica · {brl(lot.referenceCents)}
                        </small>
                      )}
                      {lot.grossCents == null && pendingPrice[lot.pricingState] && (
                        <small className="cd-field-note">{pendingPrice[lot.pricingState]}</small>
                      )}
                    </Field>
                  </>
                )}
              </dl>
              {financial && (lot.priceSource?.name || lot.policySource) && (
                <p className="cd-field-note">
                  {lot.priceSource?.name ?? lot.policySource}
                  {lot.policyVersion != null && ` · Versão ${lot.policyVersion}`}
                </p>
              )}
            </section>
            {financial && <CommercialEvidence lot={lot} />}
            {lot.deal && lot.status === "vendido" && (
              <CommercialSaleFacts dealId={lot.deal.id} dashboard />
            )}
            {lot.deal && lot.status !== "vendido" && (
              <section className="cd-sheet-section" aria-labelledby="cd-sheet-deal">
                <h3 id="cd-sheet-deal">Negociação vinculada</h3>
                <dl className="cd-sheet-fields">
                  {lot.deal.companyName && <Field label="Expositor">{lot.deal.companyName}</Field>}
                  <Field label="Situação">
                    <StatusBadge map={DEAL_STATUS} value={lot.deal.status} />
                  </Field>
                  {financial && (
                    <Field label="Valor negociado da unidade">
                      {brl(lot.deal.spacePriceCents)}
                    </Field>
                  )}
                </dl>
                <Button variant="outline" asChild>
                  <Link to="/comercializacao" search={{ id: lot.deal.id }} preload={false}>
                    Abrir negociação <ArrowUpRight aria-hidden="true" />
                  </Link>
                </Button>
              </section>
            )}
            {lot.segmentKey === "p1" && (
              <Button variant="outline" asChild>
                <Link to="/mapa/pavilhoes/1/interior" search={{ espaco: lot.code }} preload={false}>
                  Localizar na planta <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            )}
            {interior && (
              <Button variant="outline" asChild>
                <Link to={interior} search={{ lote: lot.code }} preload={false}>
                  Localizar na planta <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            )}
            {lot.geometryId && !interior && lot.segmentKey !== "p1" && (
              <Button variant="outline" asChild>
                <Link to="/mapa" search={{ space: lot.id }} preload={false}>
                  Localizar no mapa <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            )}
          </>
        ) : (
          <p className="cd-sheet-missing" role="status">
            Esta unidade não está disponível no recorte atual.
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function DashboardLots({
  unlinked,
  lots,
  segments,
  status,
  issue,
  selected,
  financial,
  onSelect,
  onFilter,
}: {
  lots: CommercialLot[];
  unlinked?: import("@/lib/commercial").UnlinkedReference[] | null;
  segments: CommercialSegmentAggregate[];
  status?: CommercialLotStatus;
  issue?: UnitIssue;
  selected?: string;
  financial: boolean;
  onSelect: (id?: string) => void;
  onFilter: (status?: CommercialLotStatus, issue?: UnitIssue) => void;
}) {
  const [q, setQ] = useState("");
  const [order, setOrder] = useState<UnitOrder>("segmento");
  const terms = useUnitTerms();
  const segmentByKey = useMemo(() => new Map(segments.map((s) => [s.key, s])), [segments]);
  const results = useMemo(
    () => selectLots(lots, { q, status, issue, order, financial }),
    [lots, q, status, issue, order, financial],
  );
  const page = useResultsPage(results, 25, (l) => l.id, selected);
  const selectedLot = lots.find((l) => l.id === selected);
  const singular = results.length === 1;
  const label =
    issue === "disponivel" && singular
      ? "disponível sem preço"
      : issue
        ? issueLabels[issue].toLowerCase()
        : status
          ? singular
            ? SPACE_STATUS[status]?.label.toLowerCase()
            : statusSeries.find((s) => s.status === status)?.label.toLowerCase()
          : singular
            ? "unidade"
            : "unidades";
  const columns = [
    {
      header: "Unidade",
      cell: (lot: CommercialLot) => (
        <span className="font-semibold tnum">
          {terms.unit(lot.segmentKey)} {lot.code}
        </span>
      ),
    },
    {
      header: "Localização",
      cell: (lot: CommercialLot) => segmentByKey.get(lot.segmentKey)?.label ?? "—",
    },
    {
      header: "Área cadastrada",
      cell: (lot: CommercialLot) => (
        <span className="tnum whitespace-nowrap">
          {lot.areaM2 == null ? "A confirmar" : area(lot.areaM2)}
        </span>
      ),
    },
    ...(financial
      ? [
          {
            header: "Preço de tabela",
            cell: (lot: CommercialLot) => {
              const control = quoteFor(lot);
              return (
                <span className="tnum">
                  {lot.grossCents == null ? "A confirmar" : brl(lot.grossCents)}
                  <small className="cd-field-note">
                    {lot.grossCents == null
                      ? (priceReason(lot) ??
                        pendingPrice[lot.pricingState] ??
                        "Sem preço de tabela")
                      : lot.pricingBasis === "fixed"
                        ? commercialPriceLabel(lot)
                        : lot.tariffCents != null
                          ? `${brl(commercialUnitPrice(lot))}/m²`
                          : null}
                  </small>
                  {control && (
                    <small className="cd-field-note">
                      {control.codes.length > 1 ? "Orçamento conjunto" : "Orçado"} ·{" "}
                      {brl(control.quotedCents)}
                    </small>
                  )}
                </span>
              );
            },
          },
        ]
      : []),
    {
      header: "Situação",
      cell: (lot: CommercialLot) => <StatusBadge map={SPACE_STATUS} value={lot.status} />,
    },
    {
      header: "Negociação",
      cell: (lot: CommercialLot) => <DealSummary lot={lot} financial={financial} />,
    },
  ];
  return (
    <div className="cd-lots">
      <ControlSummary
        lots={results}
        financial={financial}
        unlinked={
          !status && !issue && (!q.trim() || /^(ext[- /]?)?0*69$/i.test(q.trim()))
            ? unlinked
            : undefined
        }
        exportable
      />
      <div className="cd-results-toolbar">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            page.reset();
          }}
          placeholder="Código, segmento ou expositor"
        />
        <NativeSelect
          id="cd-status-filter"
          aria-label="Situação das unidades"
          value={status ?? ""}
          onChange={(e) => {
            page.reset();
            onFilter(
              statusSeries.find((s) => s.status === e.target.value)?.status,
              issue === "disponivel" ? undefined : issue,
            );
          }}
        >
          <option value="">Todas as situações</option>
          {statusSeries.map(({ status, label }) => (
            <option key={status} value={status}>
              {label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Ordenar unidades"
          value={order}
          onChange={(e) => {
            setOrder(e.target.value as UnitOrder);
            page.reset();
          }}
        >
          <option value="segmento">Por segmento</option>
          <option value="codigo">Por código</option>
          <option value="area">Maior área</option>
          {financial && <option value="preco">Maior preço</option>}
        </NativeSelect>
        {!!(issue || status || q) && (
          <button
            type="button"
            className="cd-text-button"
            onClick={() => {
              page.reset();
              setQ("");
              onFilter();
            }}
          >
            <FilterX size={18} aria-hidden="true" /> Limpar filtros
          </button>
        )}
      </div>
      <div className="cd-results-meta" role="status">
        <h3 ref={page.heading} tabIndex={-1}>
          {count(results.length)} {q ? (singular ? "resultado" : "resultados") : label} de{" "}
          {count(lots.length)}
          {issue &&
            status &&
            issue !== "disponivel" &&
            ` · ${statusSeries.find((s) => s.status === status)?.label}`}
          {issue && q && ` · ${issueLabels[issue]}`}
        </h3>
        <span>{page.range}</span>
      </div>
      {page.rows.length ? (
        <DataList
          readWholeRow
          rows={page.rows}
          columns={columns}
          rowKey={(l) => l.id}
          selectedKey={page.currentKey}
          onRowClick={(l) => {
            page.recordTrigger();
            onSelect(l.id);
          }}
        />
      ) : (
        <EmptyState
          title={lots.length ? "Nenhuma unidade encontrada" : "Sem inventário comercial confirmado"}
          text={lots.length ? "Ajuste os filtros ou revise a busca." : undefined}
        />
      )}
      {page.pager}
      <LotSheet
        selected={selected}
        lot={selectedLot}
        segment={selectedLot ? segmentByKey.get(selectedLot.segmentKey) : undefined}
        financial={financial}
        onClose={() => onSelect()}
        restoreFocus={page.restore}
      />
    </div>
  );
}
