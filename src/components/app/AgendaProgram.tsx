import { useId, useRef, type KeyboardEvent } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  CircleX,
  MapPin,
  Pencil,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RelatedLink } from "./shared";
import { AgendaClock } from "./AgendaClock";
import { dayLabel, weekdays } from "@/lib/agenda-presentation";
import { setActivityStatus, useDbMutation } from "@/lib/api";
import { ACTIVITY_STATUS, fmtDate } from "@/lib/format";
import {
  groupAgendaItemsByDate,
  monthBounds,
  timeInZone,
  dateKeyInZone,
  type AgendaItem,
} from "@/lib/agenda";
import {
  civilOffset,
  durationLabel,
  durationMs,
  touchesPeriod,
  weekBounds,
} from "@/lib/agenda-week";
import { agendaTemporalState } from "@/lib/agenda-presentation";

type Person = {
  profile_id: string;
  is_primary: boolean;
  profiles?: { full_name?: string; email?: string } | null;
};
const personName = (person: Person) =>
  person.profiles?.full_name || person.profiles?.email || "Pessoa atribuída";
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter((_, i, parts) => i === 0 || i === parts.length - 1)
    .map((part) => part[0])
    .join("")
    .toLocaleUpperCase("pt-BR");
const sources = { activity: "Atividade", inspection: "Vistoria", installment: "Financeiro" };
type RowActions = {
  timeZone: string;
  today: string;
  canWrite: boolean;
  expanded?: string;
  onExpand: (key?: string) => void;
  onDetails: (item: AgendaItem, edit?: boolean) => void;
};

function CompleteAction({ item }: { item: AgendaItem }) {
  const finish = useDbMutation(
    () => setActivityStatus(item.key, "concluida", item.activity?.version),
    { success: "Atividade concluída" },
  );
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="agenda-complete-action"
      aria-label={`Concluir ${item.title}`}
      disabled={finish.isPending}
      onClick={() => finish.mutate(undefined)}
    >
      <Check aria-hidden />
      Concluir
    </Button>
  );
}

function AgendaRow({
  item,
  today,
  timeZone,
  canWrite,
  expanded,
  onExpand,
  onDetails,
}: RowActions & { item: AgendaItem }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const open = expanded === item.key;
  const { activity, status } = item;
  const state = agendaTemporalState(item, today);
  const late = state === "past" && status === "aberta";
  const start = item.allDay ? null : timeInZone(item.startAt, timeZone);
  const end = item.allDay ? null : timeInZone(item.endAt, timeZone);
  const last = item.endAt && !item.allDay ? dateKeyInZone(item.endAt, timeZone) : item.endDate;
  const range = last && last !== item.date;
  const assignees: Person[] = [...(activity?.activity_assignees ?? [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary),
  );
  const primary = assignees.find((row) => row.is_primary);
  const others = assignees.filter((row) => !row.is_primary);
  const commissions = (activity?.activity_commissions ?? [])
    .map((row: { commissions?: { name?: string } }) => row.commissions?.name)
    .filter(Boolean);
  const duration = durationMs(item);
  const statusLabel = (activity && ACTIVITY_STATUS[status]?.label) || status.replaceAll("_", " ");
  const StateIcon = ["concluida", "paga", "aprovada"].includes(status)
    ? CheckCircle2
    : status === "cancelada"
      ? CircleX
      : CircleDashed;
  const label = item.date ? (item.allDay ? "Dia inteiro" : start) : "Sem data";
  const close = () => {
    onExpand();
    trigger.current?.focus({ preventScroll: true });
  };
  return (
    <article
      className="agenda-event"
      data-status={status}
      data-open={open}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
    >
      <div className="agenda-row">
        <div className="agenda-hour">
          {start ? <AgendaClock time={start} /> : <CalendarDays aria-hidden />}
          <div>
            <strong>{label}</strong>
            {end && !range && <small>até {end}</small>}
          </div>
        </div>
        <div className="agenda-subject">
          <h3>
            {activity ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                ref={trigger}
                onClick={() => (open ? close() : onExpand(item.key))}
              >
                {item.title}
                <ChevronDown aria-hidden />
              </button>
            ) : item.link ? (
              <RelatedLink type={item.link.type} id={item.link.id}>
                {item.title}
                <ArrowUpRight aria-hidden />
              </RelatedLink>
            ) : (
              item.title
            )}
          </h3>
          <div className="agenda-meta">
            <span>
              {sources[item.source]}
              {activity?.activity_categories?.name && ` · ${activity.activity_categories.name}`}
            </span>
            {activity?.location && (
              <span>
                <MapPin aria-hidden />
                {activity.location}
              </span>
            )}
            {range && (
              <span>
                Até {fmtDate(last)} {end}
              </span>
            )}
          </div>
        </div>
        {assignees.length > 0 && (
          <div className="agenda-people" role="group" aria-label="Equipe">
            <span className="agenda-avatars" aria-hidden>
              {assignees.slice(0, 3).map((row) => (
                <span key={row.profile_id}>{initials(personName(row))}</span>
              ))}
              {assignees.length > 3 && <span>+{assignees.length - 3}</span>}
            </span>
            <span className="agenda-names">{assignees.map(personName).join(", ")}</span>
          </div>
        )}
        <span className="agenda-status" data-late={late}>
          <StateIcon aria-hidden />
          {statusLabel}
          {late && " · Atrasada"}
        </span>
        {activity && canWrite && status === "aberta" && <CompleteAction item={item} />}
      </div>
      {open && activity && (
        <div id={id} className="agenda-context">
          <dl>
            <div>
              <dt>Quando</dt>
              <dd>
                {item.date ? fmtDate(item.date) : "A definir"}
                {item.date && ` · ${label}`}
                {range && ` a ${fmtDate(last)}`}
                {end && `${range ? " às " : " – "}${end}`}
                {duration > 0 && ` · ${durationLabel(Math.round(duration / 60000))}`}
              </dd>
            </div>
            <div>
              <dt>Responsável principal</dt>
              <dd>{primary ? personName(primary) : "A definir"}</dd>
            </div>
            <div>
              <dt>Demais participantes</dt>
              <dd>{others.map(personName).join(", ") || "Sem outros participantes"}</dd>
            </div>
            <div>
              <dt>Comissões</dt>
              <dd>{commissions.join(", ") || "Sem comissão"}</dd>
            </div>
          </dl>
          <div className="agenda-context-actions">
            {canWrite && (
              <Button size="sm" variant="ghost" onClick={() => onDetails(item, true)}>
                <Pencil />
                Editar
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => onDetails(item)}>
              Ver detalhes
              <ArrowUpRight />
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

export function AgendaProgram({
  items,
  from,
  grouped = true,
  ...actions
}: RowActions & { items: AgendaItem[]; from: string; grouped?: boolean }) {
  // A linha do tempo ancora cada registro uma vez no primeiro dia visível.
  const groups = groupAgendaItemsByDate(
    items.map((row) => (row.date && row.date < from ? { ...row, date: from } : row)),
  );
  const undated = items.filter((item) => !item.date);
  const byId = new Map(items.map((row) => [row.key, row]));
  const rows = (list: AgendaItem[]) =>
    list.map((row) => <AgendaRow key={row.key} item={byId.get(row.key)!} {...actions} />);
  return (
    <div className="agenda-timeline" role="group" aria-label="Eventos da Agenda">
      {Object.entries(groups).map(([date, list]) => (
        <section key={date}>
          {grouped && (
            <h2>
              {dayLabel(date)}
              {date === actions.today && <em>Hoje</em>}
              {date === civilOffset(actions.today, 1) && <em>Amanhã</em>}
            </h2>
          )}
          {rows(list)}
        </section>
      ))}
      {undated.length > 0 && (
        <section>
          <h2>
            <Users aria-hidden />
            Sem data · {undated.length}
          </h2>
          {rows(undated)}
        </section>
      )}
    </div>
  );
}

export function AgendaCalendar({
  month,
  day,
  today,
  items,
  timeZone,
  onDay,
  partial,
}: {
  month: string;
  day: string;
  today: string;
  items: AgendaItem[];
  timeZone: string;
  onDay: (day: string) => void;
  partial: boolean;
}) {
  const { start, end } = monthBounds(month);
  const first = weekBounds(start).start;
  const until = weekBounds(end).end;
  const days = Array.from({ length: 42 }, (_, i) => civilOffset(first, i)).filter(
    (date) => date < until,
  );
  const grid = useRef<HTMLDivElement>(null);
  function navigate(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const move: Record<string, number> = {
      ArrowDown: 7,
      ArrowUp: -7,
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -(index % 7),
      End: 6 - (index % 7),
    };
    if (!(e.key in move)) return;
    e.preventDefault();
    grid.current
      ?.querySelectorAll("button")
      [Math.max(0, Math.min(days.length - 1, index + move[e.key]))]?.focus();
  }
  return (
    <div className="agenda-calendar" ref={grid} role="group" aria-label="Calendário mensal">
      {weekdays.map((name) => (
        <span key={name}>{name}</span>
      ))}
      {days.map((date, index) => {
        const next = civilOffset(date, 1);
        const rows = items.filter((item) => touchesPeriod(item, date, next));
        return (
          <button
            type="button"
            key={date}
            data-outside={!date.startsWith(month)}
            aria-description={`${fmtDate(date)} · ${partial ? "dados parciais · " : ""}${rows.length} ${rows.length === 1 ? "evento" : "eventos"}`}
            aria-pressed={day === date}
            aria-current={today === date ? "date" : undefined}
            onKeyDown={(e) => navigate(e, index)}
            onClick={() => onDay(date)}
          >
            <span>{Number(date.slice(-2))}</span>
            {rows.length > 0 && <small>{rows.length}</small>}
            {rows.slice(0, 2).map((item) => (
              <b key={item.key} data-status={item.status}>
                {item.startAt && item.date === date && !item.allDay
                  ? timeInZone(item.startAt, timeZone) + " · "
                  : ""}
                {item.title}
              </b>
            ))}
            {rows.length > 2 && (
              <em>
                +{rows.length - 2} {rows.length === 3 ? "evento" : "eventos"}
              </em>
            )}
          </button>
        );
      })}
    </div>
  );
}
