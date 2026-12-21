import { CommercialEvidence } from "@/features/commercial-map/CommercialEvidence";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Plus, MapPin, FileText } from "lucide-react";
import {
  PageHeader,
  FilterBar,
  SearchInput,
  StatusBadge,
  DataList,
  EmptyState,
  Loading,
  Restricted,
  ErrorBox,
  NotFoundState,
  NativeSelect,
  FormRow,
  Field,
  Section,
} from "@/components/app/ui";
import {
  CompanySelect,
  ProfileSelect,
  ConfirmNoteDialog,
  RelatedActivities,
  RelatedLink,
  useProfileName,
} from "@/components/app/shared";
import { AttachedDocuments } from "@/components/app/documents/AttachedDocuments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ResumeGuidedSaleButton } from "@/features/guided-sales/ResumeGuidedSaleButton";
import { CommercialSaleFacts } from "@/features/guided-sales/CommercialSaleFacts";
import { dealGuidance } from "@/lib/journey";
import { hasOfficialSpacePrice } from "@/lib/commercial";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useDeals,
  useDeal,
  useGuidedSale,
  useSpaces,
  useCommercialLots,
  useContracts,
  useCan,
  useDbMutation,
  api,
  useEditionId,
  useEdition,
  useMe,
} from "@/lib/api";
import {
  DEAL_STATUS,
  DEAL_TRANSITIONS,
  CONTRACT_STATUS,
  brl,
  area,
  fmtDate,
  fmtDateTime,
  toCents,
  centsToInput,
} from "@/lib/format";

export const Route = createFileRoute("/_authenticated/_app/comercializacao")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { status?: string; id?: string; company?: string } => ({
    status: typeof s.status === "string" ? s.status : undefined,
    id: typeof s.id === "string" ? s.id : undefined,
    company: typeof s.company === "string" ? s.company : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Comercialização — Sistema Indumóveis" },
      { name: "description", content: "Reservas, negociações e vendas de espaços." },
      { property: "og:title", content: "Comercialização — Sistema Indumóveis" },
      { property: "og:description", content: "Reservas, negociações e vendas de espaços." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ComercialPage,
});

function ComercialPage() {
  const can = useCan("comercial");
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/comercializacao" });
  const dq = useDeals();
  const { data: deals = [], isLoading } = dq;
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<any | null>(null);
  const name = useProfileName("comercial");

  useEffect(() => {
    if (search.company && can.write) setEditing({ company_id: search.company });
  }, [search.company, can.write]);

  const rows = useMemo(
    () =>
      deals.filter((d: any) => {
        const st = search.status;
        if (st === "ativas" && !["proposta", "negociacao", "reservada"].includes(d.status))
          return false;
        if (st && st !== "ativas" && d.status !== st) return false;
        if (!q) return true;
        const t = q.toLowerCase();
        return (
          d.companies?.trade_name?.toLowerCase().includes(t) ||
          d.companies?.legal_name?.toLowerCase().includes(t) ||
          d.deal_spaces?.some((x: any) => x.spaces?.code?.toLowerCase().includes(t))
        );
      }),
    [deals, search.status, q],
  );

  if (!can.read) return <Restricted />;
  const setId = (id?: string) =>
    navigate({ to: ".", search: (p) => ({ ...p, id }), replace: true });

  return (
    <>
      <PageHeader
        title="Comercialização"
        subtitle="Propostas, negociações, reservas e contratações"
        actions={
          can.write && (
            <Button size="sm" onClick={() => setEditing({})}>
              <Plus className="size-4" />
              Nova negociação
            </Button>
          )
        }
      />
      <FilterBar>
        <SearchInput value={q} onChange={setQ} placeholder="Empresa ou espaço" />
        <NativeSelect
          className="sm:w-52"
          aria-label="Situação"
          value={search.status ?? ""}
          onChange={(e) =>
            navigate({ to: ".", search: (p) => ({ ...p, status: e.target.value || undefined }) })
          }
        >
          <option value="">Todas</option>
          <option value="ativas">Ativas</option>
          {Object.entries(DEAL_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </NativeSelect>
      </FilterBar>
      {isLoading ? (
        <Loading />
      ) : dq.isError ? (
        <ErrorBox error={dq.error} onRetry={() => void dq.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={deals.length ? "Nenhuma negociação neste filtro" : "Nenhuma negociação registrada"}
          text="Selecione uma empresa e vincule um ou mais espaços disponíveis para iniciar."
        />
      ) : (
        <DataList
          rows={rows}
          rowKey={(d: any) => d.id}
          selectedKey={search.id}
          onRowClick={(d: any) => setId(d.id)}
          columns={[
            {
              header: "Empresa",
              cell: (d: any) => <span className="font-semibold">{d.companies?.trade_name}</span>,
            },
            {
              header: "Espaços",
              cell: (d: any) => d.deal_spaces?.map((x: any) => x.spaces?.code).join(", ") || "—",
            },
            {
              header: "Valor",
              cell: (d: any) => <span className="tnum">{brl(d.total_cents)}</span>,
              className: "text-right",
            },
            { header: "Responsável", cell: (d: any) => name(d.owner_id) },
            {
              header: "Atualizado",
              cell: (d: any) => <span className="tnum">{fmtDate(d.updated_at)}</span>,
              mobile: false,
            },
            {
              header: "Situação",
              cell: (d: any) => <StatusBadge map={DEAL_STATUS} value={d.status} />,
            },
          ]}
        />
      )}
      <Sheet open={!!search.id} onOpenChange={(o) => !o && setId(undefined)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {search.id && (
            <DealDetail id={search.id} canWrite={can.write} onEdit={(d) => setEditing(d)} />
          )}
        </SheetContent>
      </Sheet>
      <DealDialog
        deal={editing}
        onClose={() => {
          setEditing(null);
          if (search.company) navigate({ to: ".", search: (p) => ({ ...p, company: undefined }) });
        }}
        onSaved={(id) => setId(id)}
      />
    </>
  );
}

function DealDetail({
  id,
  canWrite,
  onEdit,
}: {
  id: string;
  canWrite: boolean;
  onEdit: (d: any) => void;
}) {
  const q = useDeal(id);
  const guided = useGuidedSale(id, !!q.data);
  const { data: inventory } = useCommercialLots(undefined, !!q.data);
  const { data: d, isLoading } = q;
  const { data: contracts = [] } = useContracts();
  const { data: edition } = useEdition();
  const ctCan = useCan("contratos");
  const navigate = useNavigate();
  const name = useProfileName("comercial");
  const [to, setTo] = useState<string | null>(null);
  const tr = useDbMutation(
    (v: { to: string; note: string }) =>
      api.rpc("transition_deal", { p_deal_id: id, p_to: v.to, p_note: v.note }),
    { success: "Situação atualizada", onSuccess: () => setTo(null) },
  );
  const mkContract = useDbMutation(
    () => api.rpc<string>("create_contract_from_deal", { p_deal_id: id }),
    {
      success: "Rascunho de contrato preparado",
      onSuccess: (cid) => navigate({ to: "/contratos/$id", params: { id: cid } }),
    },
  );
  if (isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  if (!d) return <NotFoundState title="Negociação não encontrada" />;
  const contract = contracts.find((c: any) => c.deal_id === id && c.status !== "cancelado");
  const locked = contract && ["emitido", "assinado"].includes(contract.status);
  const guide = dealGuidance(d.status, contract);
  const actions = DEAL_TRANSITIONS[d.status].filter(
    (s) =>
      (!guided.data || s === "cancelada") &&
      s !== "contratada" &&
      !(locked && ["proposta", "negociacao"].includes(s)),
  );
  const expired =
    d.status === "reservada" &&
    edition?.reservation_hold_days &&
    d.reserved_at &&
    new Date(d.reserved_at).getTime() + edition.reservation_hold_days * 86400000 < Date.now();
  return (
    <>
      <SheetHeader>
        <SheetTitle className="font-display text-xl">{d.companies?.trade_name}</SheetTitle>
      </SheetHeader>
      <div className="space-y-4 px-4 pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge map={DEAL_STATUS} value={d.status} />
          {expired && (
            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-destructive">
              Prazo de reserva excedido (política: {edition!.reservation_hold_days} dias)
            </span>
          )}
        </div>
        {(guide.next || guide.pend.length > 0) && (
          <div className="rounded-md border bg-card p-3 text-sm">
            {guide.next && (
              <p>
                <span className="text-muted-foreground">Próxima ação: </span>
                <strong>{guide.next}</strong>
              </p>
            )}
            {guide.pend.length > 0 && (
              <ul className="mt-1 list-inside list-disc text-warning">
                {guide.pend.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            {["perdida", "cancelada"].includes(d.status) && (
              <p className="text-muted-foreground">Espaços liberados.</p>
            )}
          </div>
        )}
        <dl className="grid grid-cols-2 gap-3">
          <Field label="Razão social">
            <RelatedLink type="company" id={d.company_id}>
              {d.companies?.legal_name}
            </RelatedLink>
          </Field>
          <Field label="Responsável">{name(d.owner_id)}</Field>
          <Field label="Valor negociado">
            <span className="tnum">{brl(d.total_cents)}</span>
          </Field>
          <Field label="Reservada em">{fmtDate(d.reserved_at)}</Field>
        </dl>
        {d.conditions && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">Condições</p>
            <p className="whitespace-pre-wrap text-sm">{d.conditions}</p>
          </div>
        )}
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            {actions.map((s) => (
              <Button
                key={s}
                size="sm"
                variant={["perdida", "cancelada"].includes(s) ? "outline" : "default"}
                onClick={() => setTo(s)}
              >
                {s === "negociacao" && d.status === "proposta"
                  ? "Iniciar negociação"
                  : s === "reservada"
                    ? "Registrar reserva"
                    : s === "contratada"
                      ? "Marcar como contratada"
                      : `Mover para ${DEAL_STATUS[s].label.toLowerCase()}`}
              </Button>
            ))}
            {guided.data && (
              <ResumeGuidedSaleButton dealId={id}>
                {guided.data.status === "reservada" ? "Retomar venda" : "Ver comercialização"}
              </ResumeGuidedSaleButton>
            )}
            {!guided.isLoading &&
              !guided.data &&
              !locked &&
              !["contratada", "perdida", "cancelada"].includes(d.status) && (
                <Button size="sm" variant="outline" onClick={() => onEdit(d)}>
                  Editar
                </Button>
              )}
          </div>
        )}
        <Section
          title="Espaços"
          actions={
            <Link
              to="/mapa"
              search={{ deal: d.id }}
              className="flex items-center gap-1 text-xs font-semibold text-primary"
            >
              <MapPin className="size-3" />
              Ver no mapa
            </Link>
          }
        >
          <ul className="divide-y text-sm">
            {d.deal_spaces?.map((x: any) => {
              const unit = inventory?.find((l) => l.id === x.space_id);
              return (
                <li key={x.space_id} className="py-1.5">
                  <div className="flex justify-between gap-2">
                    <RelatedLink type="space" id={x.space_id}>
                      {x.spaces?.code}
                    </RelatedLink>
                    <span className="tnum text-muted-foreground">
                      {area(unit ? unit.areaM2 : x.spaces?.area_m2)} ·{" "}
                      {d.deal_spaces.length > 1 && "Alocação técnica · "}
                      {brl(x.price_cents)}
                    </span>
                  </div>
                  {unit && unit.grossCents !== undefined && (unit.physical || unit.areaPending) && (
                    <details className="my-1">
                      <summary className="cursor-pointer font-semibold">
                        Área, orçamento e tabela
                      </summary>
                      <CommercialEvidence lot={unit} />
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>
        {guided.data && d.status === "contratada" && <CommercialSaleFacts dealId={d.id} />}
        <Section title="Contrato">
          {contract ? (
            <div className="flex items-center justify-between text-sm">
              <RelatedLink type="contract" id={contract.id}>
                {contract.number ? `Contrato ${contract.number}` : "Contrato da venda coletiva"}
              </RelatedLink>
              {guided.data?.origin === "historical" && contract.status === "elaboracao" ? (
                <span>Documento pendente</span>
              ) : (
                <StatusBadge map={CONTRACT_STATUS} value={contract.status} />
              )}
            </div>
          ) : ["negociacao", "reservada"].includes(d.status) && ctCan.write ? (
            <Button
              size="sm"
              variant="outline"
              disabled={mkContract.isPending}
              onClick={() => mkContract.mutate(undefined)}
            >
              <FileText className="size-4" />
              Preparar contrato
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              {d.status === "proposta"
                ? "Disponível após iniciar a negociação."
                : "Nenhum contrato."}
            </p>
          )}
        </Section>
        <Section title="Histórico">
          <ol className="space-y-2 text-sm">
            {[...(d.deal_events ?? [])]
              .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at))
              .map((e: any) => (
                <li key={e.id} className="border-l-2 border-border pl-3">
                  <p>
                    <strong>{DEAL_STATUS[e.to_status]?.label}</strong>
                    {e.from_status && (
                      <span className="text-muted-foreground">
                        {" "}
                        (de {DEAL_STATUS[e.from_status]?.label})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground tnum">
                    {fmtDateTime(e.created_at)} · {name(e.actor)}
                  </p>
                  {e.note && <p className="text-muted-foreground">{e.note}</p>}
                </li>
              ))}
          </ol>
        </Section>
        <Section title="Atividades">
          <RelatedActivities type="deal" id={d.id} />
        </Section>
        <Section title="Documentos">
          <AttachedDocuments
            entityType="deal"
            entityId={d.id}
            category="geral"
            canWrite={canWrite && !guided.data}
            extraLinks={guided.data ? [] : [{ type: "company", id: d.company_id }]}
          />
        </Section>
      </div>
      <ConfirmNoteDialog
        open={!!to}
        onOpenChange={(o) => !o && setTo(null)}
        busy={tr.isPending}
        title={to ? `Confirmar: ${DEAL_STATUS[to].label}` : ""}
        label={to && ["perdida", "cancelada"].includes(to) ? "Motivo" : "Observação"}
        required={!!to && ["perdida", "cancelada"].includes(to)}
        hint={
          to && ["perdida", "cancelada"].includes(to)
            ? "Os espaços serão liberados e o contrato ativo será cancelado. Parcelas sem pagamento são canceladas; pagamentos recebidos são mantidos."
            : undefined
        }
        onConfirm={(note) => tr.mutate({ to: to!, note })}
      />
    </>
  );
}

function DealDialog({
  deal,
  onClose,
  onSaved,
}: {
  deal: any | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const edition = useEditionId();
  const { data: me } = useMe();
  const { data: spaces = [] } = useSpaces();
  const { data: commercialLots } = useCommercialLots(undefined, !!deal);
  const tableBySpace = useMemo(
    () => new Map(commercialLots?.map((lot) => [lot.id, lot])),
    [commercialLots],
  );
  const [company, setCompany] = useState("");
  const [owner, setOwner] = useState("");
  const [conditions, setConditions] = useState("");
  const [notes, setNotes] = useState("");
  const [sel, setSel] = useState<Record<string, string>>({});
  const [key, setKey] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!deal) return;
    setCompany(deal.company_id ?? "");
    setOwner(deal.owner_id ?? me?.id ?? "");
    setConditions(deal.conditions ?? "");
    setNotes(deal.notes ?? "");
    setSel(
      Object.fromEntries(
        (deal.deal_spaces ?? []).map((x: any) => [x.space_id, centsToInput(x.price_cents)]),
      ),
    );
    setKey(crypto.randomUUID());
    setQ("");
  }, [deal, me?.id]);
  const options = spaces.filter(
    (s: any) =>
      (s.commercial_status === "disponivel" ||
        sel[s.id] !== undefined ||
        s.active_deal_id === deal?.id) &&
      (!q || s.code.toLowerCase().includes(q.toLowerCase())),
  );
  const total = Object.values(sel).reduce((a, v) => a + (toCents(v || "0") || 0), 0);
  const m = useDbMutation(
    async () => {
      const ids = Object.keys(sel);
      const prices = ids.map((i) => (sel[i].trim() ? toCents(sel[i]) : Number.NaN));
      if (prices.some((p) => Number.isNaN(p) || p < 0))
        throw new Error("Valor inválido em algum espaço");
      return api.rpc<string>("save_deal", {
        p_deal_id: deal?.id ?? null,
        p_edition_id: edition,
        p_company_id: company,
        p_owner_id: owner || null,
        p_conditions: conditions || null,
        p_notes: notes || null,
        p_space_ids: ids,
        p_prices: prices,
        p_idempotency_key: deal?.id ? null : key,
      });
    },
    {
      success: "Negociação salva",
      onSuccess: (id) => {
        onClose();
        onSaved(id);
      },
    },
  );
  return (
    <Dialog open={!!deal} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{deal?.id ? "Editar negociação" : "Nova negociação"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate(undefined);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <FormRow label="Empresa *" htmlFor="dc">
              <CompanySelect id="dc" value={company} onChange={setCompany} />
            </FormRow>
            <FormRow label="Responsável" htmlFor="do">
              <ProfileSelect module="comercial" id="do" value={owner} onChange={setOwner} />
            </FormRow>
          </div>
          <div>
            <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <span className="text-sm font-medium">
                Espaços *{" "}
                <span className="text-muted-foreground">
                  ({Object.keys(sel).length} selecionados)
                </span>
              </span>
              <Input
                className="w-32 sm:w-40"
                placeholder="Filtrar código"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Filtrar espaços"
              />
            </div>
            <div className="max-h-56 overflow-y-auto rounded-md border">
              {options.length === 0 && (
                <p className="p-3 text-sm text-muted-foreground">
                  Nenhum espaço disponível. Cadastre espaços em Mapa Comercial.
                </p>
              )}
              {options.map((s: any) => {
                const on = sel[s.id] !== undefined;
                const table = tableBySpace.get(s.id);
                return (
                  <div
                    key={s.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 border-b px-3 py-3 last:border-0 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
                  >
                    <Checkbox
                      id={`sp-${s.id}`}
                      checked={on}
                      disabled={!on && !!table?.saleBlock}
                      onCheckedChange={(v) =>
                        setSel((p) => {
                          const n = { ...p };
                          if (v) n[s.id] = "";
                          else delete n[s.id];
                          return n;
                        })
                      }
                    />
                    <label htmlFor={`sp-${s.id}`} className="min-w-0 break-words text-sm">
                      <strong>{s.code}</strong>{" "}
                      <span className="text-muted-foreground">
                        {s.sector} · {area(table ? table.areaM2 : s.area_m2)}{" "}
                        {table?.saleBlock
                          ? " · Aplicação da tabela em revisão"
                          : table && hasOfficialSpacePrice(table) && " · Preço oficial por espaço"}
                      </span>
                    </label>
                    {on && (
                      <div className="col-start-2 space-y-1 text-right sm:col-start-auto sm:w-36">
                        <Input
                          aria-label={`Valor negociado ${s.code}`}
                          className="w-full text-right tnum"
                          inputMode="decimal"
                          required
                          value={sel[s.id]}
                          onChange={(e) => setSel({ ...sel, [s.id]: e.target.value })}
                          placeholder="Valor acordado"
                        />
                        {table?.grossCents != null && !table.saleBlock && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-primary underline underline-offset-2"
                            onClick={() =>
                              setSel((prev) => ({
                                ...prev,
                                [s.id]: centsToInput(table.grossCents),
                              }))
                            }
                          >
                            {hasOfficialSpacePrice(table) ? "Usar preço oficial" : "Usar tabela"}:{" "}
                            {brl(table.grossCents)}
                          </button>
                        )}
                      </div>
                    )}
                    {table &&
                      table.grossCents !== undefined &&
                      (table.physical || table.areaPending) && (
                        <details className="col-span-full text-xs">
                          <summary className="cursor-pointer">
                            Conferir área, orçamento e tabela
                          </summary>
                          <CommercialEvidence lot={table} />
                        </details>
                      )}
                  </div>
                );
              })}
            </div>
            <p className="mt-1 text-right text-sm">
              Total negociado: <strong className="tnum">{brl(total)}</strong>
            </p>
          </div>
          <FormRow label="Condições comerciais" htmlFor="dcond">
            <Textarea
              id="dcond"
              maxLength={4000}
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="Forma de pagamento, descontos, prazos…"
            />
          </FormRow>
          <FormRow label="Observações internas" htmlFor="dn">
            <Textarea
              id="dn"
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormRow>
          <DialogFooter>
            <Button
              type="submit"
              disabled={m.isPending || !company || Object.keys(sel).length === 0}
            >
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
