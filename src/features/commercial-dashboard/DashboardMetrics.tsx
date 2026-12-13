import {
  ArrowUpRight,
  CircleCheck,
  CircleDollarSign,
  Grid2x2,
  Ruler,
  TriangleAlert,
} from "lucide-react";
import { area, brl } from "@/lib/format";
import {
  formatCommercialPercent as percent,
  type CommercialAggregate,
  type CommercialFinancialTotals,
  type CommercialLotStatus,
} from "@/lib/commercial";
import { count, issueLabels, type UnitIssue } from "./presentation";

export type UnitJump = (status?: CommercialLotStatus, issue?: UnitIssue) => void;

function PriceComposition({ totals }: { totals?: CommercialFinancialTotals | null }) {
  if (!totals) return <small>Composição indisponível</small>;
  return (
    <>
      {totals.spaceCents != null && (
        <small>
          <span>Espaços</span> <b>{brl(totals.spaceCents)}</b>
        </small>
      )}
      {totals.feesCents != null && (
        <small>
          <span>Taxas e despesas</span> <b>{brl(totals.feesCents)}</b>
        </small>
      )}
      {totals.contractedCents == null && <small>Nenhum total registrado</small>}
    </>
  );
}

export function DashboardMetrics({
  data: a,
  financial,
  contracts,
  totals,
  pending,
  onUnits,
  onSales,
  sales,
}: {
  data: CommercialAggregate;
  financial: boolean;
  contracts: boolean;
  totals?: CommercialFinancialTotals | null;
  pending: boolean;
  onUnits: UnitJump;
  onSales?: () => void;
  sales?: number;
}) {
  const monetary = financial && contracts;
  const mixed = !!totals?.mixedDealsExcluded;
  return (
    <>
      <section
        aria-label="Indicadores do recorte"
        className="cd-indicators"
        data-financial={monetary}
      >
        {monetary && (
          <button
            className="cd-metric cd-contract"
            type="button"
            onClick={onSales}
            disabled={!onSales}
            aria-busy={pending}
          >
            <span>
              <CircleDollarSign aria-hidden="true" size={18} />
              {mixed ? "Contratado no recorte" : "Contratado"}
              {onSales && <ArrowUpRight size={18} aria-hidden="true" />}
            </span>
            <strong>{pending ? "…" : brl(totals?.contractedCents)}</strong>
            {pending ? <small>Carregando composição…</small> : <PriceComposition totals={totals} />}
          </button>
        )}
        <button className="cd-metric cd-sold" type="button" onClick={() => onUnits("vendido")}>
          <span>
            <CircleCheck aria-hidden="true" size={18} />
            Unidades vendidas
            <ArrowUpRight aria-hidden="true" size={18} />
          </span>
          <strong>{percent(a.soldPercent)}</strong>
          <small>
            {count(a.sold)} {a.sold === 1 ? "vendido" : "vendidos"} de {count(a.total)}
          </small>
          {sales != null && (
            <small>
              {count(sales)} {sales === 1 ? "venda" : "vendas"}
            </small>
          )}
        </button>
        <button className="cd-metric cd-free" type="button" onClick={() => onUnits("disponivel")}>
          <span>
            <Grid2x2 aria-hidden="true" size={18} />
            Disponíveis
            <ArrowUpRight aria-hidden="true" size={18} />
          </span>
          <strong>{count(a.available)}</strong>
          {financial && a.available > 0 ? (
            <>
              <small>
                {a.availableGrossCents == null ? (
                  "Preço a confirmar"
                ) : (
                  <b>{brl(a.availableGrossCents)}</b>
                )}
              </small>
              <small>
                {count(a.availablePricedCount ?? 0)} de {count(a.available)} com preço
              </small>
            </>
          ) : (
            <small>de {count(a.total)} unidades</small>
          )}
        </button>
        <div className="cd-metric">
          <span>
            <Ruler aria-hidden="true" size={18} />
            Área vendida
          </span>
          <strong>{area(a.soldAreaM2)}</strong>
          <small>
            {a.knownAreaM2 != null ? (
              <>
                {a.soldAreaPercent != null && `${percent(a.soldAreaPercent)} de `}
                {area(a.knownAreaM2)}
              </>
            ) : (
              "Sem metragem confirmada"
            )}
          </small>
          <small>
            {count(a.areaKnownCount)} de {count(a.total)} com área
          </small>
          {a.soldAreaKnownCount < a.sold && (
            <small>
              Parcial · {count(a.soldAreaKnownCount)} de {count(a.sold)} vendidas com área
            </small>
          )}
        </div>
      </section>
      {monetary && mixed && (
        <p className="cd-note">
          <TriangleAlert size={17} aria-hidden="true" />
          {totals?.mixedDealsExcluded === 1
            ? "Uma venda abrange outros segmentos."
            : `${totals?.mixedDealsExcluded} vendas abrangem outros segmentos.`}{" "}
          Aqui entram apenas os valores atribuíveis. Taxas e pagamentos dessas vendas aparecem no
          consolidado.
        </p>
      )}
    </>
  );
}

export function QualityLinks({
  issues,
  onUnits,
}: {
  issues: Partial<Record<UnitIssue, number>>;
  onUnits: UnitJump;
}) {
  const keys = (Object.keys(issues) as UnitIssue[]).filter((key) => issues[key]);
  if (!keys.length) return null;
  return (
    <div className="cd-quality" aria-label="Revisar unidades" role="group">
      <span>
        <TriangleAlert size={16} aria-hidden="true" /> Conferir
      </span>
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => onUnits(key === "disponivel" ? "disponivel" : undefined, key)}
        >
          <b>{count(issues[key]!)}</b>{" "}
          {key === "disponivel" && issues[key] === 1
            ? "disponível sem preço"
            : issueLabels[key].toLocaleLowerCase("pt-BR")}
          <ArrowUpRight aria-hidden="true" size={14} />
        </button>
      ))}
    </div>
  );
}

export function Movement({
  data: a,
  totals: t,
  contracts,
}: {
  data: CommercialAggregate;
  totals?: CommercialFinancialTotals | null;
  contracts: boolean;
}) {
  return (
    <section aria-labelledby="cd-financial-title" className="cd-movement">
      <h2 id="cd-financial-title">Movimentação comercial</h2>
      <dl>
        <div>
          <dt>Potencial bruto conhecido</dt>
          <dd>{a.grossCents == null ? "Sem preço de tabela" : brl(a.grossCents)}</dd>
          <dd>
            {count(a.pricedCount ?? 0)} de {count(a.total)} com preço de tabela
          </dd>
        </div>
        {t && (
          <>
            {!contracts && (
              <div>
                <dt>Valor dos espaços</dt>
                <dd>{t.spaceCents == null ? "Sem valor registrado" : brl(t.spaceCents)}</dd>
              </div>
            )}
            <div>
              <dt>Em negociação</dt>
              <dd>
                {t.negotiatingCents == null
                  ? t.negotiationCount === 0
                    ? "Sem negociações"
                    : "Sem valor registrado"
                  : brl(t.negotiatingCents)}
              </dd>
            </div>
            {contracts && (
              <>
                <div>
                  <dt>Recebido</dt>
                  <dd>
                    {t.receivedCents == null
                      ? t.paymentCount === 0
                        ? "Sem pagamentos"
                        : "Sem valor registrado"
                      : brl(t.receivedCents)}
                  </dd>
                  {t.paymentCount != null && t.paymentCount > 0 && (
                    <dd>
                      {t.paymentCount} {t.paymentCount === 1 ? "pagamento" : "pagamentos"}
                    </dd>
                  )}
                </div>
                <div>
                  <dt>Em aberto</dt>
                  <dd>
                    {t.openCents == null
                      ? t.installmentCount === 0
                        ? "Sem parcelas"
                        : t.openInstallmentCount === 0
                          ? "Sem parcelas abertas"
                          : "Sem valor registrado"
                      : brl(t.openCents)}
                  </dd>
                  {t.installmentCount != null && t.installmentCount > 0 && (
                    <dd>
                      {t.openInstallmentCount} de {t.installmentCount} em aberto
                    </dd>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </dl>
    </section>
  );
}
