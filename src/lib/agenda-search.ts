export type AgendaView = "timeline" | "panel" | "calendar";
export type AgendaSearch = {
  view?: AgendaView;
  month?: string;
  q?: string;
  status?: string;
  category?: string;
  commission?: string;
  assignee?: string;
  activity?: string;
  day?: string;
  range?: "week";
};

export function validateAgendaSearch(search: Record<string, unknown>): AgendaSearch {
  const string = (key: string) =>
    typeof search[key] === "string" ? (search[key] as string) : undefined;
  const identifier = (key: string) => {
    const raw = string(key);
    return raw && /^[A-Za-z0-9_-]{1,128}$/.test(raw) ? raw : undefined;
  };
  const day = isCivilDate(search.day) ? search.day : undefined;
  return {
    view: (["timeline", "panel", "calendar"] as const).find((v) => v === search.view),
    month: /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(string("month") ?? "")
      ? (day?.slice(0, 7) ?? string("month"))
      : undefined,
    q: string("q")?.slice(0, 256),
    status: ["todas", "aberta", "minhas", "concluida", "cancelada"].includes(string("status") ?? "")
      ? string("status")
      : undefined,
    category: identifier("category"),
    commission: identifier("commission"),
    assignee: identifier("assignee"),
    activity: identifier("activity"),
    day,
    range: search.range === "week" ? "week" : undefined,
  };
}

export function activeAgendaCriteria(search: AgendaSearch) {
  return [
    search.q?.trim(),
    search.status && search.status !== "todas" ? search.status : undefined,
    search.category,
    search.commission,
    search.status !== "minhas" ? search.assignee : undefined,
  ].filter(Boolean).length;
}

/** Clear criteria only: navigation, selected day and open activity retain their context. */
export const clearedAgendaCriteria = {
  q: undefined,
  status: undefined,
  category: undefined,
  commission: undefined,
  assignee: undefined,
};

function isCivilDate(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)
  )
    return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
