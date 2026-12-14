// Regras puras de notificações e de eventos do Google Agenda (sem I/O) — testadas em format.test.ts.
export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

export type ActivitySnapshot = {
  title: string;
  start_at: string | null;
  end_at?: string | null;
  all_day?: boolean | null;
  location?: string | null;
  timezone?: string | null;
};

export type NotificationKind = "added" | "changed" | "cancelled" | "deleted" | "reminder";

export function formatWhen(s: ActivitySnapshot): string {
  if (!s.start_at) return "sem data definida";
  const timeZone = s.timezone || DEFAULT_TIMEZONE;
  const d = new Date(s.start_at);
  const date = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  if (s.all_day) return `${date} (dia todo)`;
  const time = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${date}, ${time}`;
}

export function buildNotification(kind: NotificationKind, s: ActivitySnapshot) {
  const when = formatWhen(s);
  const where = s.location ? ` · ${s.location}` : "";
  switch (kind) {
    case "added":
      return {
        title: `Você foi incluído(a): ${s.title} — ${when}`,
        body: `Nova atividade na Agenda${where}`,
      };
    case "changed":
      return { title: `Atividade alterada: ${s.title}`, body: `${when}${where}` };
    case "cancelled":
      return { title: `Atividade cancelada: ${s.title}`, body: `Estava prevista para ${when}` };
    case "deleted":
      return { title: `Atividade excluída: ${s.title}`, body: `Estava prevista para ${when}` };
    case "reminder":
      return { title: `Começa em breve · ${s.title}`, body: `${when}${where}` };
  }
}

/** Destinatários: participantes + criador, sem repetir e sem quem fez a ação. */
export function resolveRecipients(
  participants: (string | null | undefined)[],
  creator: string | null | undefined,
  actor: string | null | undefined,
): string[] {
  const set = new Set<string>();
  for (const p of [...participants, creator]) if (p && p !== actor) set.add(p);
  return [...set];
}

export function activityPath(activityId: string) {
  return `/agenda?activity=${encodeURIComponent(activityId)}`;
}

function civilDate(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}
function nextDay(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export type GoogleActivity = ActivitySnapshot & {
  id: string;
  description?: string | null;
  start_at: string;
};

export function buildGoogleEvent(a: GoogleActivity, siteUrl: string) {
  const timeZone = a.timezone || DEFAULT_TIMEZONE;
  const link = `${siteUrl.replace(/\/$/, "")}${activityPath(a.id)}`;
  const description = [a.description?.trim(), "Sincronizado pelo Indumóveis Connect", link]
    .filter(Boolean)
    .join("\n\n");
  let start: Record<string, string>;
  let end: Record<string, string>;
  if (a.all_day) {
    const s = civilDate(a.start_at, timeZone);
    const e = civilDate(a.end_at ?? a.start_at, timeZone);
    start = { date: s };
    end = { date: nextDay(e < s ? s : e) }; // fim exclusivo
  } else {
    const s = new Date(a.start_at);
    const e = a.end_at ? new Date(a.end_at) : new Date(s.getTime() + 60 * 60 * 1000);
    start = { dateTime: s.toISOString(), timeZone };
    end = { dateTime: (e < s ? s : e).toISOString(), timeZone };
  }
  return {
    summary: a.title,
    description,
    location: a.location ?? undefined,
    start,
    end,
    extendedProperties: { private: { indumoveis_activity_id: a.id } },
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email", minutes: 1440 },
        { method: "email", minutes: 120 },
        { method: "popup", minutes: 60 },
      ],
    },
  };
}
