export type Person = {
  id: string;
  name: string;
  portrait: string | null;
  email?: string | null;
  agendaId?: string;
  revision?: number;
  review?: boolean;
  linked?: boolean;
  invitation?: "requested" | "sending" | "sent" | "review" | null;
};
export type Commission = { id: string; slug?: string; name: string; is_coordinating: boolean };
export type Membership = {
  id?: string;
  personId: string;
  commissionId: string | null;
  title: string;
  kind: "commission" | "office" | "entity";
};
export type Directory = {
  relations?: { id: string; from: string; to: string; order: number }[];
  leadership?: { ccp?: string; president?: string; vice?: string };
  editionId: string;
  peopleCount: number;
  areaCount: number;
  people: Person[];
  areas: Commission[];
  links: Membership[];
};
export type AgendaPerson = {
  portrait?: string | null;
  id: string;
  full_name: string | null;
  email?: string | null;
  personId?: string;
  commissions?: string[];
};
export const normalizeSearch = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLocaleLowerCase("pt-BR");
export const orgKey = (id: string) => "person_" + id;
export const orgId = (key: string) => (key.startsWith("person_") ? key.slice(7) : null);
export const organizationalNotice = "Sem acesso ao sistema · sem aviso automático";

export function combinePeople(profiles: AgendaPerson[], roster: AgendaPerson[]) {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  for (const person of roster) byId.set(person.id, person);
  return Array.from(byId.values()).sort((a, b) =>
    (a.full_name ?? a.email ?? "").localeCompare(b.full_name ?? b.email ?? "", "pt-BR"),
  );
}

export function splitAssignees(primary: string, others: string[]) {
  const ids = Array.from(new Set(others.filter((id) => id && id !== primary)));
  const person = orgId(primary);
  return {
    p_primary_assignee: person ? null : primary || null,
    p_assignee_ids: ids.filter((id) => !orgId(id)),
    p_person_ids: ids.flatMap((id) => orgId(id) ?? []),
    p_primary_person: person,
  };
}

type Assignment = { person_id: string; is_primary: boolean };
type Scheduled = {
  activity_people?: Assignment[];
  activity_assignees?: { profile_id: string; is_primary: boolean }[];
  assignee_id?: string | null;
};
// Keep typed organizational references in the presentation model only. Provider IDs
// continue to be the only recipients projected onto the notification outboxes.
export function presentAssignments<T extends Scheduled>(
  activity: T,
  directory: Map<string, AgendaPerson>,
) {
  if (!activity.activity_people?.length) return activity;
  const projected = activity.activity_people.map((row) => {
    const person = directory.get(row.person_id);
    return {
      profile_id: orgKey(row.person_id),
      is_primary: row.is_primary,
      person_id: row.person_id,
      linkedProfile: person && !orgId(person.id) ? person.id : undefined,
      profiles: {
        full_name: person?.full_name ?? "Participante institucional",
        ...(person?.portrait ? { portrait: person.portrait } : {}),
      },
    };
  });
  return {
    ...activity,
    assignee_id: projected.find((p) => p.is_primary)?.profile_id ?? activity.assignee_id,
    activity_assignees: [...(activity.activity_assignees ?? []), ...projected],
  };
}
export function directoryIndex(data: Directory) {
  const areas = new Map(data.areas.map((area) => [area.id, area]));
  const people = new Map(data.people.map((p) => [p.id, p]));
  const byPerson = new Map<string, Membership[]>(),
    byArea = new Map<string, Set<string>>();
  for (const link of data.links) {
    if (!people.has(link.personId) || (link.commissionId && !areas.has(link.commissionId)))
      continue;
    const list = byPerson.get(link.personId) ?? [];
    list.push(link);
    byPerson.set(link.personId, list);
    if (link.commissionId) {
      const ids = byArea.get(link.commissionId) ?? new Set<string>();
      ids.add(link.personId);
      byArea.set(link.commissionId, ids);
    }
  }
  const members = (id: string) =>
    Array.from(byArea.get(id) ?? [], (p) => people.get(p)!).sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR"),
    );
  const roles = (id: string) => byPerson.get(id) ?? [];
  const labels = (id: string) =>
    roles(id).map((m) =>
      [m.title, areas.get(m.commissionId ?? "")?.name].filter(Boolean).join(" · "),
    );
  return { areas, people, members, roles, labels };
}
