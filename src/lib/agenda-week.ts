import {
  AGENDA_TIME_ZONE,
  dateKeyInZone,
  distinctAgendaItems,
  monthBounds,
  type AgendaItem,
} from "./agenda";

export function civilOffset(date: string, days: number) {
  const t = new Date(`${date}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

export function weekBounds(date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const start = civilOffset(date, -((day + 6) % 7));
  return { start, end: civilOffset(start, 7) };
}

export function moveAgendaMonth(date: string, month: string) {
  const { end } = monthBounds(month);
  const day = `${month}-${date.slice(8)}`;
  return day > end ? end : day;
}

export function touchesPeriod(item: AgendaItem, start: string, end: string) {
  return !!item.date && item.date < end && (item.endDate ?? item.date) >= start;
}

export function monthCounts(items: AgendaItem[], year: number) {
  const distinct = distinctAgendaItems(items);
  return Array.from({ length: 12 }, (_, i) => {
    const { start, end } = monthBounds(`${year}-${String(i + 1).padStart(2, "0")}`);
    const until = civilOffset(end, 1);
    return distinct.filter((item) => touchesPeriod(item, start, until)).length;
  });
}

export function nextAgendaDate(items: AgendaItem[], after: string) {
  let next: string | null = null;
  for (const item of items) {
    if (!item.date || (item.endDate ?? item.date) <= after) continue;
    const day = item.date > after ? item.date : civilOffset(after, 1);
    if (!next || day < next) next = day;
  }
  return next;
}

// Primeiro instante da data civil, mesmo em transições de fuso à meia-noite.
// Oito limites por semana. A chave inclui o fuso, sem supor dias de 24h.
const starts = new Map<string, number>();
export function startOfCivilDate(date: string, zone = AGENDA_TIME_ZONE) {
  const key = `${zone}:${date}`;
  const previous = starts.get(key);
  if (previous !== undefined) return previous;
  const zero = Date.parse(`${date}T00:00:00Z`);
  let from = zero - 86400000,
    to = zero + 86400000;
  while (to - from > 1) {
    const mid = Math.floor((from + to) / 2);
    if (dateKeyInZone(new Date(mid), zone) < date) from = mid;
    else to = mid;
  }
  if (starts.size >= 512) starts.clear();
  starts.set(key, to);
  return to;
}

export function durationMs(item: AgendaItem) {
  if (item.source !== "activity" || item.allDay || !item.startAt || !item.endAt) return 0;
  const duration = Date.parse(item.endAt) - Date.parse(item.startAt);
  return duration > 0 ? duration : 0;
}

export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h${rest ? String(rest).padStart(2, "0") : ""}` : `${rest} min`;
}

export function agendaWeek(
  items: AgendaItem[],
  anchor: string,
  zone = AGENDA_TIME_ZONE,
  now = new Date(),
) {
  const { start, end } = weekBounds(anchor);
  const all = distinctAgendaItems(items);
  const scheduled = all.filter((item) => touchesPeriod(item, start, end));
  const active = scheduled.filter(
    (item) => item.status !== "cancelada" && item.status !== "cancelado",
  );
  const bounds = Array.from({ length: 8 }, (_, index) => {
    const date = civilOffset(start, index);
    return { date, time: startOfCivilDate(date, zone) };
  });
  let total = 0;
  const days = bounds.slice(0, 7).map(({ date, time }, index) => {
    const until = bounds[index + 1];
    const rows = active.filter((item) => touchesPeriod(item, date, until.date));
    const ms = rows.reduce((sum, item) => {
      if (!durationMs(item)) return sum;
      const a = Math.max(time, Date.parse(item.startAt!));
      const b = Math.min(until.time, Date.parse(item.endAt!));
      return sum + Math.max(0, b - a);
    }, 0);
    total += ms;
    return {
      date,
      count: rows.length,
      minutes: Math.round(ms / 60000),
      cancelled:
        scheduled.length === active.length
          ? 0
          : scheduled.filter((item) => touchesPeriod(item, date, until.date)).length - rows.length,
    };
  });
  const next = active
    .filter(
      (item) =>
        item.source === "activity" &&
        item.status === "aberta" &&
        item.startAt &&
        Date.parse(item.startAt) >= now.getTime(),
    )
    .sort((a, b) => Date.parse(a.startAt!) - Date.parse(b.startAt!))[0];
  return {
    start,
    end,
    days,
    items: scheduled,
    count: active.length,
    minutes: Math.round(total / 60000),
    next,
    withoutDuration: active.filter((item) => !durationMs(item)).length,
    cancelled: scheduled.length - active.length,
    completed: active.filter((item) => item.status === "concluida").length,
    unscheduled: all.filter((item) => !item.date && item.status === "aberta").length,
  };
}
export type AgendaWeek = ReturnType<typeof agendaWeek>;
