import type { AgendaItem } from "./agenda";

export type AgendaTemporalState =
  "today" | "tomorrow" | "ongoing" | "past" | "future" | "unscheduled";

/**
 * Uses the edition's civil date keys, independently of the activity's status.
 * The caller can combine this state with completed/cancelled presentation.
 */
export function agendaTemporalState(
  item: Pick<AgendaItem, "date" | "endDate">,
  today: string,
): AgendaTemporalState {
  if (!item.date) return "unscheduled";

  const end = item.endDate ?? item.date;
  if (item.date < today && end >= today) return "ongoing";
  if (item.date === today) return "today";

  // UTC arithmetic advances a civil day across month/year and DST boundaries.
  const tomorrow = new Date(`${today}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  if (item.date === tomorrow.toISOString().slice(0, 10)) return "tomorrow";

  if (end < today) return "past";
  return "future";
}

export const weekdays = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
export const months = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function dayLabel(
  date: string,
  options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" },
) {
  const value = new Date(date + "T12:00:00Z").toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    ...options,
  });
  return value[0].toLocaleUpperCase("pt-BR") + value.slice(1);
}
