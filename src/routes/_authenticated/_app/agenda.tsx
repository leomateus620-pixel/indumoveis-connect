/* eslint-disable @typescript-eslint/no-explicit-any */
import { NotificationsDialog } from "@/components/app/NotificationsPanel";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useMemo, useState } from "react";
import { Bell, Plus, CalendarPlus, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityDialog } from "@/components/app/ActivityDialog";
import { ActivityDetails } from "@/components/app/ActivityDetails";
import { dayLabel } from "@/lib/agenda-presentation";
import { AgendaPeriod, AgendaWeekStrip } from "@/components/app/AgendaPeriod";
import { AgendaProgram, AgendaCalendar } from "@/components/app/AgendaProgram";
import {
  agendaWeek,
  moveAgendaMonth,
  civilOffset,
  nextAgendaDate,
  touchesPeriod,
} from "@/lib/agenda-week";
import { AgendaCommands } from "@/components/app/AgendaCommands";

import {
  activeAgendaCriteria,
  clearedAgendaCriteria,
  validateAgendaSearch,
  type AgendaSearch as Search,
} from "@/lib/agenda-search";
import "@/components/app/agenda.css";

import { ErrorBox, FormRow, Restricted } from "@/components/app/ui";
import {
  api,
  useActivities,
  useActivityCategories,
  useAgendaPeople,
  useCan,
  useCommissions,
  useDbMutation,
  useEdition,
  useInspections,
  useInstallments,
  useMe,
} from "@/lib/api";
import { fmtDate } from "@/lib/format";
import {
  agendaMetrics,
  buildAgendaItems,
  dateKeyInZone,
  filterAgendaItems,
  monthBounds,
  type AgendaItem,
} from "@/lib/agenda";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/agenda")({
  validateSearch: validateAgendaSearch,
  head: () => ({
    meta: [
      { title: "Agenda Indumóveis — Sistema Indumóveis" },
      {
        name: "description",
        content:
          "Agenda Indumóveis: atividades, vistorias e vencimentos em uma área de trabalho integrada.",
      },
      { property: "og:title", content: "Agenda Indumóveis — Sistema Indumóveis" },
      {
        property: "og:description",
        content:
          "Agenda Indumóveis: atividades, vistorias e vencimentos em uma área de trabalho integrada.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AgendaPage,
});

function AgendaPage() {
  const can = useCan("agenda");
  const finance = useCan("financeiro");
  const inspectionsCan = useCan("vistorias");
  const { data: me } = useMe();
  const editionQuery = useEdition();
  const edition = editionQuery.data;
  const activitiesQuery = useActivities();
  const inspectionsQuery = useInspections(inspectionsCan.read, { retry: 0 });
  const installmentsQuery = useInstallments(finance.read, { retry: 0 });
  const categoriesQuery = useActivityCategories();
  const commissionsQuery = useCommissions();
  const peopleQuery = useAgendaPeople();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/agenda" });
  const timeZone = edition?.timezone ?? "America/Sao_Paulo";
  const view = search.view ?? "timeline";
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const today = dateKeyInZone(now, timeZone);
  const month = search.day?.slice(0, 7) ?? search.month ?? today.slice(0, 7);
  const anchor = search.day ?? (today.startsWith(month) ? today : month + "-01");
  const day = search.range === "week" ? undefined : search.day;
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; back: boolean }>();
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [expanded, setExpanded] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const selectedTrigger = useRef<HTMLElement | null>(null);
  const setSearch = useCallback(
    (patch: Partial<Search>) => {
      if (!("activity" in patch)) setExpanded(undefined);
      return navigate({
        search: (previous) => ({ ...previous, ...patch }),
        replace: "q" in patch || ("activity" in patch && !patch.activity),
        resetScroll: false,
      });
    },
    [navigate],
  );
  const goDay = (date: string, week = false) =>
    setSearch({ day: date, month: date.slice(0, 7), range: week ? "week" : undefined });
  const goMonth = (value: string) =>
    setSearch({ month: value, day: search.day ? moveAgendaMonth(anchor, value) : undefined });
  const showMonth = () => setSearch({ month, day: undefined, range: undefined });
  const allItems = useMemo(
    () =>
      buildAgendaItems({
        activities: activitiesQuery.data ?? [],
        inspections: inspectionsCan.read ? (inspectionsQuery.data ?? []) : [],
        installments: finance.read ? (installmentsQuery.data ?? []) : [],
        timeZone,
      }),
    [
      activitiesQuery.data,
      inspectionsQuery.data,
      installmentsQuery.data,
      inspectionsCan.read,
      finance.read,
      timeZone,
    ],
  );
  const assignee = search.status === "minhas" ? me?.id : search.assignee;
  const content = useMemo(
    () =>
      filterAgendaItems(allItems, {
        query: search.q,
        status: search.status,
        category: search.category,
        commission: search.commission,
        assignee,
      }),
    [allItems, search.q, search.status, search.category, search.commission, assignee],
  );
  const week = useMemo(
    () => agendaWeek(content, anchor, timeZone, now),
    [content, anchor, timeZone, now],
  );
  const bounds = monthBounds(month);
  const focused = day ?? (view === "calendar" ? anchor : undefined);
  const from = focused ?? (search.range === "week" ? week.start : bounds.start);
  const until = focused
    ? civilOffset(focused, 1)
    : search.range === "week"
      ? week.end
      : civilOffset(bounds.end, 1);
  const scheduled = content.filter((item) => touchesPeriod(item, from, until));
  const unscheduled = content.filter((item) => !item.date);
  const filtered = focused || search.range === "week" ? scheduled : [...scheduled, ...unscheduled];
  const selected = activitiesQuery.data?.find((row) => row.id === search.activity);
  const editItem = activitiesQuery.data?.find((row) => row.id === editing?.id);
  const failures = [
    activitiesQuery.isError && { label: "Atividades", query: activitiesQuery },
    inspectionsCan.read &&
      inspectionsQuery.isError && { label: "Vistorias", query: inspectionsQuery },
    finance.read && installmentsQuery.isError && { label: "Financeiro", query: installmentsQuery },
  ].filter(Boolean) as { label: string; query: any }[];
  const loading =
    activitiesQuery.isLoading ||
    (finance.read && installmentsQuery.isLoading) ||
    (inspectionsCan.read && inspectionsQuery.isLoading);
  const partial = !!failures.length || loading;
  const criteriaCount = activeAgendaCriteria(search);
  const person = peopleQuery.data?.find((row) => row.id === assignee);
  const own = !!me && assignee === me.id;
  const scope = [
    search.q?.trim() && `“${search.q.trim()}”`,
    search.status &&
      (
        {
          minhas: "Atribuídas a você",
          aberta: "Abertas",
          concluida: "Concluídas",
          cancelada: "Canceladas",
        } as Record<string, string>
      )[search.status],
    search.category &&
      (categoriesQuery.data?.find((row) => row.id === search.category)?.name ??
        "Categoria selecionada"),
    search.commission &&
      (commissionsQuery.data?.find((row) => row.id === search.commission)?.name ??
        "Comissão selecionada"),
    search.status !== "minhas" &&
      assignee &&
      (person?.full_name || person?.email || "Responsável selecionado"),
  ].filter(Boolean) as string[];
  const next = nextAgendaDate(content, civilOffset(until, -1));
  const openDetails = (item: AgendaItem, edit = false) => {
    selectedTrigger.current = document.activeElement as HTMLElement;
    if (edit) setEditing({ id: item.key, back: false });
    else void setSearch({ activity: item.key });
  };
  const actions = {
    today,
    timeZone,
    canWrite: can.write,
    expanded,
    onExpand: setExpanded,
    onDetails: openDetails,
  };
  const goNext = (item: AgendaItem) => {
    if (!item.date) return;
    void setSearch({
      day: item.date,
      month: item.date.slice(0, 7),
      range: undefined,
      view: view === "panel" ? "timeline" : view,
    });
    setExpanded(item.key);
  };
  const created = (id: string, date?: string) => {
    setSaved(id);
    if (date) void goDay(date);
    else void showMonth();
    setExpanded(id);
  };
  const emptyTitle = partial
    ? "Programação incompleta"
    : criteriaCount && !content.length
      ? "Nenhum resultado para estes filtros"
      : !allItems.length
        ? "A edição ainda não tem eventos"
        : focused
          ? "Nenhum evento neste dia"
          : search.range === "week"
            ? "Nenhum evento nesta semana"
            : "Nenhum evento neste mês";
  const empty = (
    <div className="agenda-empty">
      <CalendarPlus aria-hidden />
      <div>
        <h3>{emptyTitle}</h3>
        <p>
          {partial
            ? loading
              ? "Carregando as outras fontes da Agenda…"
              : "Tente carregar as fontes que falharam."
            : criteriaCount
              ? "A busca e os filtros também se aplicam à semana."
              : next
                ? `Próximo evento em ${fmtDate(next)}.`
                : can.write
                  ? "Escolha uma data para planejar a próxima atividade."
                  : "As atividades e datas da edição aparecem aqui."}
        </p>
      </div>
      <div>
        {criteriaCount > 0 && (
          <Button variant="outline" onClick={() => setSearch(clearedAgendaCriteria)}>
            Limpar filtros
          </Button>
        )}
        {next && (
          <Button variant="ghost" onClick={() => goDay(next)}>
            Próximo evento
            <ArrowRight />
          </Button>
        )}
        {can.write && (
          <Button variant="outline" onClick={() => setCreateOpen(true)}>
            Criar em {fmtDate(anchor).slice(0, 5)}
          </Button>
        )}
      </div>
    </div>
  );
  if (!can.read) return <Restricted />;
  if (editionQuery.isLoading) return <AgendaSkeleton />;
  if (!edition)
    return (
      <ErrorBox
        error={editionQuery.error ?? "Nenhuma edição disponível"}
        onRetry={() => void editionQuery.refetch()}
      />
    );
  return (
    <div className="agenda-workspace min-w-0">
      <h1 className="sr-only">Agenda Indumóveis</h1>
      <AgendaCommands
        search={search}
        view={view}
        onChange={setSearch}
        categories={categoriesQuery.data ?? []}
        commissions={commissionsQuery.data ?? []}
        people={peopleQuery.data ?? []}
        count={filtered.length}
        partial={partial}
        canWrite={can.write}
        onCatalog={() => setCatalogOpen(true)}
        period={
          <AgendaPeriod
            month={month}
            today={today}
            items={content}
            onMonth={goMonth}
            onDay={goDay}
            partial={partial}
          />
        }
        notifications={
          <NotificationsDialog
            trigger={
              <Button
                variant="ghost"
                aria-label="Notificações da Agenda"
                className="agenda-notices"
              >
                <Bell aria-hidden />
                <span>Notificações</span>
              </Button>
            }
          />
        }
        create={
          can.write && (
            <Button className="agenda-create" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden />
              Nova atividade
            </Button>
          )
        }
      />
      {failures.map(({ label, query }) => (
        <ErrorBox
          key={label}
          error={`${label} · ${String(query.error?.message ?? "Fonte indisponível")}`}
          onRetry={() => void query.refetch()}
        />
      ))}
      {loading && !allItems.length ? (
        <AgendaSkeleton />
      ) : (
        <>
          <AgendaWeekStrip
            week={week}
            selected={focused}
            scope={scope}
            own={own}
            today={today}
            timeZone={timeZone}
            partial={partial}
            onDay={goDay}
            onWeek={(date) => goDay(date, true)}
            onNext={goNext}
          />
          {saved && !filtered.some((row) => row.key === saved) && !activitiesQuery.isFetching && (
            <div role="status" className="agenda-result-note">
              Atividade salva fora da lista atual.
              <Button
                variant="link"
                onClick={() => {
                  void setSearch({ activity: saved });
                  setSaved(undefined);
                }}
              >
                Ver atividade
              </Button>
            </div>
          )}
          {search.activity && !selected && !activitiesQuery.isFetching && (
            <div className="agenda-result-note" role="status">
              Atividade não encontrada ou sem acesso nesta edição.
              <Button variant="link" onClick={() => setSearch({ activity: undefined })}>
                Fechar
              </Button>
            </div>
          )}
          <div className="agenda-scope">
            <h2>
              {view === "calendar" ? "Calendário" : view === "panel" ? "Atividades" : "Programação"}
              {focused && view !== "calendar" ? ` · ${dayLabel(focused)}` : ""}
            </h2>
            {view !== "calendar" && (
              <div>
                <button
                  type="button"
                  aria-pressed={search.range === "week"}
                  onClick={() => goDay(anchor, true)}
                >
                  Semana
                </button>
                <button type="button" aria-pressed={!day && !search.range} onClick={showMonth}>
                  Mês completo
                </button>
              </div>
            )}
            {view === "calendar" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSearch({ view: "timeline", range: undefined, day: undefined })}
              >
                Programação do mês
                <ArrowRight />
              </Button>
            )}
          </div>
          {view === "timeline" && (
            <>
              {!scheduled.length && empty}
              <AgendaProgram {...actions} items={filtered} from={from} grouped={!focused} />
            </>
          )}
          {view === "panel" && (
            <>
              {!filtered.length && empty}
              {(!partial || activitiesQuery.data) && (
                <Dashboard
                  items={filtered}
                  allItems={allItems}
                  today={today}
                  categories={categoriesQuery.data ?? []}
                  commissions={commissionsQuery.data ?? []}
                  people={peopleQuery.data ?? []}
                  onFilter={(patch) =>
                    setSearch({
                      ...patch,
                      view: "timeline",
                      ...(patch.assignee && search.status === "minhas"
                        ? { status: undefined }
                        : {}),
                    })
                  }
                />
              )}
            </>
          )}
          {view === "calendar" && (
            <div className="agenda-month-body">
              <AgendaCalendar
                month={month}
                day={anchor}
                today={today}
                items={content}
                timeZone={timeZone}
                onDay={goDay}
                partial={partial}
              />
              <div className="agenda-calendar-program">
                <h2>{dayLabel(anchor)}</h2>
                {!scheduled.length && empty}
                <AgendaProgram
                  {...actions}
                  items={[...scheduled, ...unscheduled]}
                  from={anchor}
                  grouped={false}
                />
              </div>
            </div>
          )}
        </>
      )}
      {createOpen && (
        <ActivityDialog
          open
          onOpenChange={setCreateOpen}
          defaults={{ date: anchor }}
          onSaved={created}
        />
      )}
      {editing && editItem && (
        <ActivityDialog
          open
          activity={editItem}
          onReload={async () => {
            const result = await activitiesQuery.refetch();
            return result.isError ? undefined : result.data?.find((row) => row.id === editing.id);
          }}
          onOpenChange={(open) => {
            if (!open) {
              if (!editing.back) selectedTrigger.current?.focus({ preventScroll: true });
              setEditing(undefined);
            }
          }}
        />
      )}
      <ActivityDetails
        activity={selected}
        canWrite={can.write}
        timeZone={timeZone}
        onEdit={() => setEditing({ id: selected.id, back: true })}
        open={!!selected && !editing}
        onOpenChange={(open) => !open && !editing && setSearch({ activity: undefined })}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!editing) selectedTrigger.current?.focus({ preventScroll: true });
        }}
      />
      {can.write && (
        <CatalogDialog
          open={catalogOpen}
          onOpenChange={setCatalogOpen}
          categories={categoriesQuery.data ?? []}
          commissions={commissionsQuery.data ?? []}
          editionId={edition?.id}
        />
      )}
    </div>
  );
}

function AgendaSkeleton() {
  return (
    <div className="agenda-skeleton" role="status" aria-label="Carregando eventos">
      <div />
      <div />
      <div />
      <span className="sr-only">Carregando eventos…</span>
    </div>
  );
}

function Dashboard({
  items,
  allItems,
  today,
  categories,
  commissions,
  people,
  onFilter,
}: {
  items: AgendaItem[];
  allItems: AgendaItem[];
  today: string;
  categories: any[];
  commissions: any[];
  people: any[];
  onFilter: (patch: Partial<Search>) => void;
}) {
  const metrics = agendaMetrics(items, today);
  const distribution = (key: "categoryId" | "commissionIds" | "assigneeIds", rows: any[]) =>
    rows
      .map((row) => ({
        ...row,
        count: items.filter((item) =>
          Array.isArray(item[key])
            ? (item[key] as string[]).includes(row.id)
            : item[key] === row.id,
        ).length,
      }))
      .filter((row) => row.count)
      .sort((a, b) => b.count - a.count);
  return (
    <div className="agenda-panel space-y-5">
      <section className="grid gap-px bg-border grid-cols-2 lg:grid-cols-5">
        {(
          [
            ["Próximas", metrics.upcoming, { status: "aberta" }],
            ["Abertas", metrics.open, { status: "aberta" }],
            ["Atrasadas", metrics.overdue, { status: "aberta" }],
            ["Concluídas", metrics.completed, { status: "concluida" }],
            ["Sem data", metrics.unscheduled, { status: "aberta" }],
          ] as [string, number, Partial<Search>][]
        ).map(([label, value, patch]) => {
          const content = (
            <>
              <span className="text-xs font-medium text-muted-foreground">{label}</span>
              <strong className="tnum mt-1 block text-2xl">{value}</strong>
            </>
          );
          return label === "Abertas" || label === "Concluídas" ? (
            <button
              key={label}
              type="button"
              onClick={() => onFilter(patch)}
              className="bg-card p-4 text-left transition-colors hover:bg-accent"
            >
              {content}
            </button>
          ) : (
            <div key={label} className="bg-card p-4">
              {content}
            </div>
          );
        })}
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="border-t-2 border-primary bg-card p-4">
          <p className="text-sm font-semibold">Evolução no período</p>
          <p className="tnum mt-3 text-3xl font-bold">{metrics.completionRate}%</p>
          <Progress value={metrics.completionRate} className="mt-3" />
          <p className="mt-2 text-xs text-muted-foreground">
            {metrics.completed} concluídas de {metrics.completed + metrics.open} atividades abertas
            ou concluídas. Canceladas não entram no cálculo.
          </p>
        </div>
        <Distribution
          title="Categorias"
          rows={distribution("categoryId", categories)}
          onClick={(id) => onFilter({ category: id })}
        />
        <Distribution
          title="Comissões"
          rows={distribution("commissionIds", commissions)}
          onClick={(id) => onFilter({ commission: id })}
        />
        <Distribution
          title="Responsáveis"
          rows={distribution("assigneeIds", people)}
          onClick={(id) => onFilter({ assignee: id })}
        />
      </section>
      {allItems.length > items.length && (
        <p className="text-xs text-muted-foreground">
          Indicadores respeitam período, busca e filtros atuais.
        </p>
      )}
    </div>
  );
}

function Distribution({
  title,
  rows,
  onClick,
}: {
  title: string;
  rows: any[];
  onClick: (id: string) => void;
}) {
  return (
    <section className="border-t-2 bg-card p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.length ? (
        <ul className="mt-2 divide-y">
          {rows.slice(0, 6).map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 py-2 text-left text-sm hover:text-primary"
                onClick={() => onClick(row.id)}
              >
                <span className="truncate">{row.name || row.full_name || row.email}</span>
                <strong className="tnum">{row.count}</strong>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Sem dados no recorte.</p>
      )}
    </section>
  );
}

function CatalogDialog({
  open,
  onOpenChange,
  categories,
  commissions,
  editionId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: any[];
  commissions: any[];
  editionId?: string;
}) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"category" | "commission">("category");
  const mutation = useDbMutation(
    () => {
      if (!editionId) throw new Error("Edição não encontrada");
      return api.rpc(
        mode === "category" ? "save_activity_category" : "save_commission",
        mode === "category"
          ? { p_id: null, p_edition_id: editionId, p_name: name, p_is_active: true }
          : {
              p_id: null,
              p_edition_id: editionId,
              p_name: name,
              p_is_active: true,
              p_is_coordinating: false,
            },
      );
    },
    {
      success: mode === "category" ? "Categoria adicionada" : "Comissão adicionada",
      onSuccess: () => setName(""),
    },
  );
  const toggle = useDbMutation(
    (row: any) =>
      api.rpc(
        mode === "category" ? "save_activity_category" : "save_commission",
        mode === "category"
          ? { p_id: row.id, p_edition_id: editionId, p_name: row.name, p_is_active: !row.is_active }
          : {
              p_id: row.id,
              p_edition_id: editionId,
              p_name: row.name,
              p_is_active: !row.is_active,
              p_is_coordinating: row.is_coordinating,
            },
      ),
    { success: "Catálogo atualizado" },
  );
  const rows = mode === "category" ? categories : commissions;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Categorias e comissões</SheetTitle>
          <SheetDescription>
            Catálogos editáveis da edição. Desativar preserva o histórico.
          </SheetDescription>
        </SheetHeader>
        <Tabs
          value={mode}
          onValueChange={(value) => setMode(value as typeof mode)}
          className="mt-5"
        >
          <TabsList>
            <TabsTrigger value="category">Categorias</TabsTrigger>
            <TabsTrigger value="commission">Comissões</TabsTrigger>
          </TabsList>
        </Tabs>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate(undefined);
          }}
        >
          <FormRow label={mode === "category" ? "Nova categoria" : "Nova comissão"}>
            <Input value={name} onChange={(event) => setName(event.target.value)} required />
          </FormRow>
          <Button className="mt-6" type="submit" disabled={mutation.isPending || !name.trim()}>
            <Plus className="size-4" />
            Adicionar
          </Button>
        </form>
        <ul className="mt-5 divide-y border-y">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p
                  className={cn(
                    "text-sm font-medium",
                    !row.is_active && "text-muted-foreground line-through",
                  )}
                >
                  {row.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {row.is_coordinating ? "Coordenadora · " : ""}
                  {row.is_active ? "Ativa" : "Inativa"}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => toggle.mutate(row)}>
                {row.is_active ? "Desativar" : "Reativar"}
              </Button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
