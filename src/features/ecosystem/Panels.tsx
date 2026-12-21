import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarDays, ChevronRight, Network, Plus, Search, X } from "lucide-react";
import { ActivityDialog } from "@/components/app/ActivityDialog";
import { Portrait } from "@/components/app/Identity";
import { useCan, useIsAdmin } from "@/lib/api";
import { normalizeSearch, orgId, organizationalNotice, type Person } from "@/lib/ecosystem";
import { destination, type Graph, type Node, type Selection } from "./graph";
import { Badge } from "./Scene";

type Choose = (next: Selection) => void;
type Draft = { assignee?: string; commission?: string };
function PersonRow({ p, detail, onClick }: { p: Person; detail: string; onClick: () => void }) {
  return (
    <button type="button" className="org-row" onClick={onClick}>
      <Portrait person={p} className="org-photo" />
      <span>
        {p.name}
        <small>{detail}</small>
      </span>
      <ChevronRight size={16} aria-hidden />
    </button>
  );
}

export function Finder({
  graph,
  select,
  close,
  peopleOnly,
}: {
  graph: Graph;
  select: Choose;
  close: () => void;
  peopleOnly: boolean;
}) {
  const [term, set] = useState("");
  const [group, setGroup] = useState<"all" | "entity" | "pending">("all");
  const groups = [
    { id: "all", name: "Todas" },
    { id: "entity", name: "Entidades" },
    { id: "pending", name: "Sem lotação" },
  ] as const;
  const show = new Set(graph.directory.filter((n) => n.kind === group).map((n) => n.person?.id));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const query = normalizeSearch(term);
  const results = [...graph.people.values()]
    .filter((p) => !peopleOnly || group === "all" || show.has(p.id))
    .filter((p) =>
      normalizeSearch(
        [p.name, graph.labels(p.id).join(" ") || "Sem lotação em revisão"].join(" "),
      ).includes(query),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const units = [...graph.areas.values()].filter((a) => normalizeSearch(a.name).includes(query));
  return (
    <dialog
      ref={dialog}
      className="org-finder"
      aria-label={peopleOnly ? "Pessoas" : "Buscar no Ecossistema"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="org-finder-inner">
        <header>
          <Search size={18} />
          <input
            type="search"
            aria-label="Buscar pessoa, cargo ou comissão"
            value={term}
            onChange={(e) => set(e.target.value)}
            placeholder="Pessoa, cargo ou comissão"
            autoFocus
          />
          <button type="button" className="org-tool" aria-label="Fechar busca" onClick={close}>
            <X />
          </button>
        </header>
        {peopleOnly && graph.directory.length > 0 && (
          <div className="org-groups" role="group" aria-label="Filtrar pessoas">
            {groups
              .filter((g) => g.id === "all" || graph.directory.some((n) => n.kind === g.id))
              .map((g) => (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={group === g.id}
                  onClick={() => setGroup(g.id)}
                >
                  {g.name}
                </button>
              ))}
          </div>
        )}
        <div className="org-result-list">
          {!results.length && (!units.length || peopleOnly) && (
            <p role="status">Nenhum resultado para essa busca.</p>
          )}
          {!peopleOnly && units.length > 0 && (
            <>
              <h3>Áreas · {units.length}</h3>
              {units.map((a) => (
                <button key={a.id} className="org-row" onClick={() => select({ area: a.id })}>
                  <Badge node={graph.nodes.get("area:" + a.id)!} />
                  <span>{a.name}</span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </>
          )}
          {!!results.length && (
            <>
              <h3>Pessoas · {results.length}</h3>
              {results.map((p) => {
                const role = graph
                  .roles(p.id)
                  .find(
                    (link) =>
                      link.commissionId &&
                      normalizeSearch(
                        link.title + " " + graph.areas.get(link.commissionId)?.name,
                      ).includes(query),
                  );
                return (
                  <PersonRow
                    key={p.id}
                    p={p}
                    detail={graph.labels(p.id).join(" / ") || "Lotação em revisão"}
                    onClick={() => select({ person: p.id, area: role?.commissionId ?? undefined })}
                  />
                );
              })}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
export function Details({
  node,
  person,
  graph,
  select,
  close,
  remember,
}: {
  node: Node;
  person?: Person;
  graph: Graph;
  select: Choose;
  close: () => void;
  remember: () => void;
}) {
  const can = useCan("agenda"),
    contacts = useCan("contatos_ecossistema"),
    admin = useIsAdmin();
  const [draft, setDraft] = useState<Draft>();
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.closest("aside")?.scrollTo({ top: 0 });
  }, [node.id, person?.id]);
  const area = node.area,
    agenda = person ? { assignee: person.agendaId } : { commission: area?.id };
  const parents = graph.parents.get(node.id) ?? [],
    children = graph.children.get(node.id) ?? [];
  const linked = (id: string) => {
    const n = graph.nodes.get(id)!;
    return (
      <button
        key={id}
        className="org-row"
        onClick={() => select(n.kind === "commission" ? { area: n.area?.id } : destination(n))}
      >
        <Network size={16} />
        <span>{n.area && n.kind === "commission" ? n.area.name : n.title}</span>
        <ChevronRight size={16} />
      </button>
    );
  };
  return (
    <aside className="org-panel" aria-label={person?.name ?? area?.name}>
      <div className="org-panel-head">
        <span>{person ? "Pessoa selecionada" : "Área selecionada"}</span>
        <button ref={ref} className="org-tool" aria-label="Fechar ficha" onClick={close}>
          <X />
        </button>
      </div>
      {person ? (
        <>
          <Portrait className="org-photo org-hero" person={person} large />
          <h2>{person.name}</h2>
          {!person.portrait && <p>Foto pendente</p>}
          {contacts.read && person.email !== undefined && (
            <p>{person.email ?? "E-mail pendente"}</p>
          )}
          {person.agendaId && orgId(person.agendaId) && <p>{organizationalNotice}</p>}
          <h3>Participação nesta edição</h3>
          {!graph.roles(person.id).length && <p>Lotação em revisão.</p>}
          {graph.roles(person.id).map((l) =>
            l.commissionId ? (
              <button
                className="org-row"
                key={l.id ?? l.title + l.commissionId}
                onClick={() => select({ area: l.commissionId! })}
              >
                <Badge node={graph.nodes.get("area:" + l.commissionId)!} />
                <span>
                  {graph.areas.get(l.commissionId)?.name}
                  <small>{l.title}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ) : (
              <p key={l.id ?? l.title}>{l.title}</p>
            ),
          )}
        </>
      ) : (
        <>
          <Badge node={node} />
          <h2>{area?.name}</h2>
          <h3>Integrantes · {node.people.length}</h3>
          {!node.people.length && <p>Composição em aberto.</p>}
          {node.people.map((p) => (
            <PersonRow
              key={p.id}
              p={p}
              detail={graph
                .roles(p.id)
                .filter((l) => l.commissionId === area?.id)
                .map((l) => l.title)
                .join(" · ")}
              onClick={() => select({ person: p.id, area: area?.id })}
            />
          ))}
        </>
      )}
      {(!person || node.kind === "office") && !!parents.length && (
        <>
          <h3>Vinculação institucional</h3>
          {parents.map((e) => linked(e.from))}
        </>
      )}
      {can.read && (!person || person.agendaId) && (
        <div className="org-actions">
          <Link to="/agenda" search={agenda} onClick={remember} preload={false}>
            <CalendarDays size={16} />
            Ver na Agenda
          </Link>
          {can.write && (
            <button onClick={() => setDraft(agenda)}>
              <Plus size={16} />
              Nova atividade
            </button>
          )}
        </div>
      )}
      {admin && (
        <Link
          to="/admin"
          search={person ? { aba: "usuarios", pessoa: person.id } : { aba: "organograma" }}
          onClick={remember}
          className="org-admin-link"
        >
          {person ? "Editar na Administração" : "Conferir hierarquia"}
          <ArrowUpRight size={16} />
        </Link>
      )}
      {(!person || node.kind === "office") && !!children.length && (
        <>
          <h3>Estruturas vinculadas · {children.length}</h3>
          {children.map((e) => linked(e.to))}
        </>
      )}
      {draft && (
        <ActivityDialog
          open
          defaults={draft}
          onOpenChange={(v) => {
            if (!v) setDraft(undefined);
          }}
        />
      )}
    </aside>
  );
}
