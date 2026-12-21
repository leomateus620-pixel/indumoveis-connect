import { directoryIndex, type Directory, type Person, type Commission } from "@/lib/ecosystem";

export type Selection = { area?: string; person?: string; people?: boolean };
export type Filter = "all" | "occupied" | "vacant" | "independent";
export type Node = {
  id: string;
  title: string;
  subtitle: string;
  area?: Commission;
  people: Person[];
  person?: Person;
  kind: "commission" | "central" | "member" | "office" | "entity" | "pending";
};
export type Edge = { id: string; from: string; to: string; order: number };
export type Graph = ReturnType<typeof buildGraph>;

const sort = (a: Node, b: Node) =>
  (a.area?.name ?? a.title).localeCompare(b.area?.name ?? b.title, "pt-BR") ||
  a.id.localeCompare(b.id);
const add = (index: Map<string, Edge[]>, id: string, edge: Edge) => {
  const entries = index.get(id) ?? [];
  entries.push(edge);
  index.set(id, entries);
};

export function buildGraph(data: Directory) {
  const index = directoryIndex(data);
  const nodes = new Map<string, Node>();
  const centralAreas = data.areas.filter((a) => a.is_coordinating);
  const centralId = centralAreas.length === 1 ? centralAreas[0].id : undefined;
  for (const area of data.areas) {
    const people = index.members(area.id);
    const central = area.id === centralId;
    const person = people.length === 1 && !central ? people[0] : undefined;
    nodes.set("area:" + area.id, {
      id: "area:" + area.id,
      area,
      people,
      person,
      kind: central ? "central" : "commission",
      title: person?.name ?? area.name,
      subtitle: person
        ? area.name.replace(/^Comissão (?:d[aeo]s? )?/iu, "")
        : central
          ? "Coordenação"
          : people.length
            ? `${people.length} integrantes`
            : "",
    });
  }
  const nominated = [
    data.leadership?.ccp,
    data.leadership?.president,
    data.leadership?.vice,
  ].filter(Boolean);
  const formal = new Set((data.relations ?? []).flatMap((edge) => [edge.from, edge.to]));
  for (const link of data.links) {
    const person = index.people.get(link.personId);
    if (
      !person ||
      link.kind === "commission" ||
      (link.commissionId && !index.areas.has(link.commissionId))
    )
      continue;
    const id = link.kind === "office" ? "office:" + link.id : "entity:" + (link.id ?? person.id);
    if (link.kind === "office" && (!link.id || (!nominated.includes(link.id) && !formal.has(id))))
      continue;
    const area = link.commissionId ? index.areas.get(link.commissionId) : undefined;
    nodes.set(id, {
      id,
      area,
      title: person.name,
      subtitle: link.title,
      kind: link.kind,
      person,
      people: [person],
    });
  }
  for (const person of index.people.values())
    if (!index.roles(person.id).length) {
      const id = "pending:" + person.id;
      nodes.set(id, {
        id,
        person,
        people: [person],
        kind: "pending",
        title: person.name,
        subtitle: "Lotação em revisão",
      });
    }
  // Reject unsupported edges and every edge participating in a cycle, regardless of source order.
  const candidates = new Map<string, Edge[]>();
  const pairs = new Set<string>();
  let rejected = 0;
  for (const edge of data.relations ?? []) {
    const { from, to } = edge;
    if (
      !nodes.has(from) ||
      !nodes.has(to) ||
      from === to ||
      pairs.has(from + "/" + to) ||
      [from, to].some((id) => !/^area:|^office:/.test(id))
    ) {
      rejected++;
      continue;
    }
    pairs.add(from + "/" + to);
    add(candidates, from, edge);
  }
  function reaches(start: string, target: string) {
    const visited = new Set<string>(),
      queue = [start];
    while (queue.length) {
      const id = queue.pop()!;
      if (id === target) return true;
      if (visited.has(id)) continue;
      visited.add(id);
      for (const next of candidates.get(id) ?? []) queue.push(next.to);
    }
    return false;
  }
  const parents = new Map<string, Edge[]>(),
    children = new Map<string, Edge[]>(),
    edges: Edge[] = [];
  for (const list of candidates.values())
    for (const edge of list) {
      if (reaches(edge.to, edge.from)) {
        rejected++;
        continue;
      }
      edges.push(edge);
      add(parents, edge.to, edge);
      add(children, edge.from, edge);
    }
  const central = nodes.get("area:" + centralId);
  const axis = [...new Set([...nominated.map((id) => nodes.get("office:" + id)), central])].filter(
    (n): n is Node => !!n,
  );
  // A Central participant appears beside the other members, never as a command edge.
  // Officers already in the hierarchy are represented only by their real position.
  const represented = new Set(
    [...axis, ...[...nodes.values()].filter((n) => n.kind === "office" && formal.has(n.id))]
      .map((n) => n.person?.id)
      .filter(Boolean),
  );
  const team: Node[] = [];
  if (central)
    for (const person of central.people) {
      if (represented.has(person.id)) continue;
      const roles = index.roles(person.id).filter((r) => r.commissionId === centralId);
      const office = roles.find((r) => r.kind === "office");
      const id = office?.id ? "office:" + office.id : "member:" + person.id;
      const member: Node = {
        id,
        area: central.area,
        title: person.name,
        person,
        people: [person],
        kind: office ? "office" : "member",
        subtitle: [
          ...new Set(
            roles.map((r) =>
              r.kind === "commission" && r.title === "Integra" ? "Integra a Central" : r.title,
            ),
          ),
        ].join(" · "),
      };
      nodes.set(id, member);
      team.push(member);
    }
  team.sort(
    (a, b) =>
      Number(b.kind === "office") - Number(a.kind === "office") ||
      b.subtitle.localeCompare(a.subtitle, "pt-BR") ||
      a.title.localeCompare(b.title, "pt-BR"),
  );
  const directory = [...nodes.values()].filter((n) => n.kind === "entity" || n.kind === "pending");
  const priority = (n: Node) => (parents.has(n.id) ? 0 : 2) + (n.people.length ? 0 : 1);
  const branches = [...nodes.values()]
    .filter((n) => !axis.includes(n) && !team.includes(n) && !directory.includes(n))
    .sort(
      (a, b) =>
        priority(a) - priority(b) ||
        (parents.get(a.id)?.[0]?.order ?? 0) - (parents.get(b.id)?.[0]?.order ?? 0) ||
        sort(a, b),
    );
  const visibleCount = new Set(
    [...axis, ...team, ...branches].flatMap((n) => n.people.map((p) => p.id)),
  ).size;
  return {
    ...index,
    visibleCount,
    nodes,
    edges,
    children,
    parents,
    axis,
    central,
    team,
    directory,
    branches,
    rejected,
  };
}

export function filteredNodes(graph: Graph, filter: Filter) {
  const selected = graph.branches.filter((n) => {
    switch (filter) {
      case "all":
        return true;
      case "independent":
        return n.kind === "commission" && !graph.parents.has(n.id);
      case "occupied":
        return n.kind === "commission" && !!n.people.length;
      case "vacant":
        return n.kind === "commission" && !n.people.length;
    }
  });
  if (filter === "all") return selected;
  const ids = new Set(selected.map((n) => n.id));
  for (const id of ids) for (const e of graph.parents.get(id) ?? []) ids.add(e.from);
  return graph.branches.filter((n) => ids.has(n.id));
}

export function focusContext(graph: Graph, id?: string, person = false) {
  const nodes = new Set<string>(),
    edges = new Set<string>();
  if (!id) return { nodes, edges };
  nodes.add(id);
  for (const direction of ["parents", "children"] as const) {
    // A committee membership alone never makes somebody the superior of its subunits.
    if (direction === "children" && person && graph.nodes.get(id)?.kind !== "office") continue;
    const queue = new Set([id]);
    for (const key of queue)
      for (const edge of graph[direction].get(key) ?? []) {
        edges.add(edge.id);
        const next = direction === "parents" ? edge.from : edge.to;
        nodes.add(next);
        queue.add(next);
      }
  }
  return { nodes, edges };
}

export function matchSelection(graph: Graph, selection: Selection) {
  const { area, person } = selection;
  if (!person) return area ? graph.nodes.get("area:" + area) : undefined;
  const available = [...graph.axis, ...graph.team, ...graph.branches, ...graph.directory];
  const matches = available.filter(
    (n) => (!area || n.area?.id === area) && n.people.some((p) => p.id === person),
  );
  return matches.find((n) => n.person?.id === person) ?? matches[0];
}

export function destination(n: Node): Selection {
  return { area: n.area?.id, person: n.person?.id };
}
