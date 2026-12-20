import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CalendarDays,
  Layers3,
  Network,
  Plus,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ActivityDialog } from "@/components/app/ActivityDialog";
import { Restricted, ErrorBox } from "@/components/app/ui";
import {
  useCan,
  useMe,
  useEdition,
  useIsAdmin,
  useEcosystem,
  useEcoPortrait,
  useDbMutation,
  addEcoEmail,
  ecoInvitation,
} from "@/lib/api";
import {
  directoryIndex,
  normalizeSearch,
  orgId,
  organizationalNotice,
  type Person,
  type Directory,
  type Commission,
} from "@/lib/ecosystem";
import "./ecosystem.css";

type Selection = { area?: string; person?: string; people?: boolean };
type Props = { selection: Selection; change: (next: Selection) => void };
type Draft = { assignee?: string; commission?: string };
const filters = {
  all: "Todas as pessoas",
  email: "E-mail pendente",
  portrait: "Foto pendente",
  review: "Vínculo em revisão",
  account: "Sem conta vinculada",
} as const;
type Filter = keyof typeof filters;

function Portrait({ person, large = false }: { person: Person; large?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(large);
  const [image, setImage] = useState<{ blob: Blob; url: string }>();
  const { data } = useEcoPortrait(person.portrait, large, visible);
  useEffect(() => {
    if (visible || !person.portrait || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [person.portrait, visible]);
  useEffect(() => {
    if (!data) return;
    const url = URL.createObjectURL(data);
    setImage({ blob: data, url });
    return () => URL.revokeObjectURL(url);
  }, [data]);
  const names = person.name.trim().split(/\s+/);
  return (
    <span className="eco-avatar" data-large={large} ref={ref} aria-hidden="true">
      {image && data === image.blob ? (
        <img
          width={large ? 104 : 44}
          height={large ? 104 : 44}
          alt=""
          src={image.url}
          onError={() => setImage(undefined)}
        />
      ) : (
        (names[0][0] + (names.length > 1 ? names.at(-1)![0] : "")).toLocaleUpperCase("pt-BR")
      )}
    </span>
  );
}

function Administration({ person, editionId }: { person: Person; editionId: string }) {
  const contacts = useCan("contatos_ecossistema"),
    manage = useCan("ecossistema").write,
    admin = useIsAdmin();
  const [email, setEmail] = useState(""),
    [edit, setEdit] = useState(false);
  const args = { p_edition_id: editionId, p_person: person.id, p_revision: person.revision! };
  const save = useDbMutation(addEcoEmail, {
    success: "Contato registrado",
    onSuccess: () => setEdit(false),
  });
  const invite = useDbMutation(ecoInvitation, { success: "Solicitação atualizada" });
  if (!manage) return null;
  function request(action: "request" | "approve" | "cancel") {
    const reason =
      action === "request"
        ? "Solicitar revisão de acesso para " +
          person.name +
          "? Nenhum e-mail será enviado nesta etapa."
        : action === "cancel"
          ? "Cancelar esta solicitação?"
          : "Confirma a identidade e o envio de um convite individual para " +
            person.email +
            "? Isso cria um acesso sem atribuir papéis.";
    if (window.confirm(reason)) invite.mutate({ ...args, p_action: action });
  }
  return (
    <div className="eco-admin">
      {person.review && <p>Vínculo em revisão</p>}
      {contacts.write &&
        person.email === null &&
        (edit ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                window.confirm(
                  "Adicionar " +
                    email.trim() +
                    " a " +
                    person.name +
                    "? O login será preservado e nenhum convite será enviado.",
                )
              )
                save.mutate({ ...args, p_email: email.trim().normalize("NFC") });
            }}
          >
            <label>
              E-mail de contato
              <input
                required
                type="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={save.isPending}>
              <Check />
              Confirmar contato
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEdit(false)}>
              Cancelar
            </Button>
          </form>
        ) : (
          <Button variant="outline" onClick={() => setEdit(true)}>
            Adicionar e-mail
          </Button>
        ))}
      {admin && !person.linked && person.email && (
        <details>
          <summary>Acesso ao sistema</summary>
          <p>
            Confirme identidade e endereço antes de convidar. Os papéis são definidos separadamente
            na Administração.
          </p>
          {!person.invitation && (
            <Button disabled={invite.isPending} onClick={() => request("request")}>
              Solicitar revisão de acesso
            </Button>
          )}
          {person.invitation === "requested" && (
            <Button disabled={invite.isPending} onClick={() => request("approve")}>
              Aprovar e enviar convite
            </Button>
          )}
          {person.invitation && (
            <p role="status">
              {
                {
                  requested: "Aguardando revisão",
                  sending: "Envio em processamento",
                  sent: "Convite enviado",
                  review: "Conferir no provedor",
                }[person.invitation]
              }
            </p>
          )}
          {(person.invitation === "requested" || person.invitation === "review") && (
            <Button variant="ghost" disabled={invite.isPending} onClick={() => request("cancel")}>
              Cancelar solicitação
            </Button>
          )}
        </details>
      )}
    </div>
  );
}

export function EcosystemPage(props: Props) {
  const edition = useEdition(),
    can = useCan("ecossistema"),
    query = useEcosystem();
  if (!can.read) return <Restricted />;
  if (edition.isError || query.isError)
    return (
      <ErrorBox
        error={edition.error ?? query.error}
        onRetry={() => void (edition.isError ? edition.refetch() : query.refetch())}
      />
    );
  if (edition.data === null) return <p role="status">Nenhuma edição ativa.</p>;
  if (!query.data || query.data.editionId !== edition.data?.id)
    return (
      <p role="status" className="p-6">
        Carregando ecossistema…
      </p>
    );
  return (
    <DirectoryView key={edition.data.id} {...props} data={query.data} edition={edition.data.name} />
  );
}

export function DirectoryView({
  data,
  edition,
  selection,
  change,
}: Props & { data: Directory; edition: string }) {
  const { people, areas, roles, members, labels } = useMemo(() => directoryIndex(data), [data]);
  const can = useCan("agenda"),
    manage = useCan("ecossistema").write,
    contacts = useCan("contatos_ecossistema");
  const mobile = useIsMobile();
  const cache = useQueryClient();
  const account = useMe().data?.id;
  const historyKey = useLocation({ select: (l) => l.state.__TSR_key });
  const contextKey = ["ecosystem-navigation", account, data.editionId, historyKey];
  const previous = cache.getQueryData<{ search: string; filter: Filter }>(contextKey);
  const [search, setSearch] = useState(previous?.search ?? ""),
    [filter, setFilter] = useState<Filter>(manage ? (previous?.filter ?? "all") : "all"),
    [draft, setDraft] = useState<Draft>();
  const anchor = useRef<HTMLElement | null>(null),
    panel = useRef<HTMLElement | null>(null);
  const person = people.get(selection.person ?? "");
  const area =
    !person || roles(person.id).some((r) => r.commissionId === selection.area)
      ? areas.get(selection.area ?? "")
      : undefined;
  const open = !!(person || area),
    list = selection.people;
  const term = normalizeSearch(search);
  const matches = (p: Person) =>
    (!term || normalizeSearch([p.name, ...labels(p.id)].join(" ")).includes(term)) &&
    (filter === "all" ||
      (filter === "email" && p.email === null) ||
      (filter === "portrait" && !p.portrait) ||
      (filter === "review" && p.review) ||
      (filter === "account" && p.linked === false));
  const persons = data.people.filter(matches).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const visibleAreas = data.areas.filter(
    (a) => !term || normalizeSearch(a.name).includes(term) || members(a.id).some(matches),
  );
  const entities = persons.filter((p) => roles(p.id).some((l) => l.kind === "entity"));
  const unassigned = persons.filter((p) => !roles(p.id).length);
  const selectedAreas = person ? roles(person.id).map((r) => r.commissionId) : [area?.id];
  function close() {
    const fallback = list ? person?.id : (area?.id ?? person?.id);
    if (!anchor.current?.isConnected && fallback) {
      anchor.current =
        Array.from(document.querySelectorAll<HTMLElement>(".eco-overview [data-eco-id]")).find(
          (el) => el.dataset.ecoId === fallback,
        ) ?? null;
    }
    change({ people: list });
    requestAnimationFrame(() => {
      anchor.current?.focus({ preventScroll: true });
      anchor.current?.scrollIntoView({ block: "nearest" });
    });
  }
  function select(next: Selection) {
    if (!open) anchor.current = document.activeElement as HTMLElement;
    change({ people: list, ...next });
  }
  useEffect(() => {
    if (!open || mobile) return;
    const el = panel.current;
    el?.focus({ preventScroll: true });
    if (el && el.getBoundingClientRect().top > window.innerHeight - 150)
      el.scrollIntoView({ block: "nearest" });
    if (el) el.scrollTop = 0;
  }, [open, mobile, area?.id, person?.id]);
  function portraitRow(p: Person, detail?: string, from?: string) {
    return (
      <li key={p.id}>
        <button
          type="button"
          className="eco-member"
          data-eco-id={p.id}
          aria-pressed={person?.id === p.id}
          onClick={() => select({ person: p.id, area: from })}
        >
          <Portrait person={p} />
          <span>
            <strong>{p.name}</strong>
            {detail && <small>{detail}</small>}
          </span>
          <ChevronRight size={16} />
        </button>
      </li>
    );
  }
  function group(a: Commission, index: number) {
    const groupPeople = members(a.id);
    const highlight = selectedAreas.includes(a.id);
    return (
      <article
        key={a.id}
        className="eco-card"
        data-central={a.is_coordinating}
        data-active={highlight}
        style={{ "--order": Math.min(index, 10) } as CSSProperties}
      >
        <button
          className="eco-area"
          data-eco-id={a.id}
          onClick={() => select({ area: a.id })}
          aria-pressed={highlight}
        >
          <span>
            <small>
              {a.is_coordinating
                ? "Coordenação"
                : groupPeople.length === 1
                  ? "1 integrante"
                  : groupPeople.length + " integrantes"}
              {highlight && " · Em foco"}
            </small>
            <strong>{a.name}</strong>
          </span>
          <ArrowUpRight size={18} />
        </button>
        {groupPeople.length > 0 && (
          <ul className="eco-branch">
            {groupPeople.slice(0, a.is_coordinating ? 4 : 2).map((p) =>
              portraitRow(
                p,
                roles(p.id)
                  .filter((r) => r.commissionId === a.id)
                  .map((r) => r.title)
                  .join(" · "),
                a.id,
              ),
            )}
          </ul>
        )}
        {groupPeople.length > (a.is_coordinating ? 4 : 2) && (
          <button className="eco-more" onClick={() => select({ area: a.id })}>
            Ver todos ({groupPeople.length})
          </button>
        )}
      </article>
    );
  }
  const agendaSelection = person ? { assignee: person.agendaId } : { commission: area?.id };
  const details = (
    <>
      <nav className="eco-crumb" aria-label="Caminho">
        <button onClick={close}>Visão geral</button>
        {area && (
          <>
            <ChevronRight size={14} />
            <button onClick={() => select({ area: area.id })}>{area.name}</button>
          </>
        )}
        {person && (
          <>
            <ChevronRight size={14} />
            <span>Pessoa</span>
          </>
        )}
      </nav>
      <div key={person?.id ?? area?.id} className="eco-detail">
        {person ? (
          <>
            <Portrait person={person} large />
            <h2>{person.name}</h2>
            {!person.portrait && <p>Foto pendente</p>}
            {person.email !== undefined && <p>{person.email ?? "E-mail pendente"}</p>}
            {person.agendaId && orgId(person.agendaId) && <p>{organizationalNotice}</p>}
            <h3>Participação nesta edição</h3>
            {!roles(person.id).length && <p>Sem vínculo confirmado nesta edição.</p>}
            {roles(person.id).map((link, i) =>
              link.commissionId ? (
                <button
                  key={i}
                  className="eco-relation"
                  onClick={() => select({ area: link.commissionId! })}
                >
                  <span>
                    <small>{link.title}</small>
                    {areas.get(link.commissionId)?.name}
                  </span>
                  <ChevronRight size={16} />
                </button>
              ) : (
                <p key={i}>{link.title}</p>
              ),
            )}
          </>
        ) : (
          area && (
            <>
              <Network size={28} />
              <h2>{area.name}</h2>
              <p>
                {members(area.id).length
                  ? "Integrantes com vínculo direto nesta edição."
                  : "Nenhum integrante confirmado nesta edição."}
              </p>
              <ul className="eco-branch">
                {members(area.id).map((p) =>
                  portraitRow(
                    p,
                    roles(p.id)
                      .filter((l) => l.commissionId === area.id)
                      .map((l) => l.title)
                      .join(" · "),
                    area.id,
                  ),
                )}
              </ul>
            </>
          )
        )}
        {can.read && (!person || person.agendaId) && (
          <div className="eco-actions">
            <Link
              to="/agenda"
              onClick={() => cache.setQueryData(contextKey, { search, filter })}
              search={agendaSelection}
              preload={false}
            >
              <CalendarDays size={18} />
              Ver na Agenda
              <ArrowRight size={16} />
            </Link>
            {can.write && (
              <button onClick={() => setDraft(agendaSelection)}>
                <Plus size={18} />
                Nova atividade
              </button>
            )}
            <p>
              {person
                ? "Apenas atividades atribuídas a esta pessoa."
                : "Comissões não recebem avisos por vínculo."}
            </p>
          </div>
        )}
        {person && <Administration person={person} editionId={data.editionId} />}
      </div>
    </>
  );
  function section(title: string, children: ReactNode, count: number) {
    if (!count) return null;
    if (mobile && !term && !list)
      return (
        <details className="eco-group" open>
          <summary>
            <h2>
              {title}
              <span>{count}</span>
              <ChevronRight size={18} aria-hidden />
            </h2>
          </summary>
          {children}
        </details>
      );
    return (
      <section className="eco-group">
        <h2>
          {title}
          <span>{count}</span>
        </h2>
        {children}
      </section>
    );
  }
  return (
    <div
      className="eco"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open && !mobile && !draft) {
          e.preventDefault();
          close();
        }
      }}
    >
      <header className="eco-mast">
        <div className="eco-top">
          <span>
            <Network size={18} />
            {edition}
          </span>
          <button
            onClick={() => {
              setSearch("");
              setFilter("all");
              change({});
            }}
          >
            <Layers3 size={17} />
            Ver conjunto
          </button>
        </div>
        <h1>Ecossistema</h1>
        <p>
          {data.peopleCount} {data.peopleCount === 1 ? "pessoa" : "pessoas"} <span />{" "}
          {data.areaCount} {data.areaCount === 1 ? "área" : "áreas"}
        </p>
        <div className="eco-tools">
          <label>
            <Search size={19} />
            <input
              type="search"
              aria-label="Buscar pessoa, cargo ou comissão"
              placeholder="Buscar pessoa, cargo ou comissão"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div role="group" aria-label="Visualização">
            <button
              aria-pressed={!list}
              onClick={() => {
                setFilter("all");
                change({});
              }}
            >
              <Network size={17} />
              Estrutura
            </button>
            <button aria-pressed={!!list} onClick={() => change({ people: true })}>
              <UsersRound size={17} />
              Pessoas
            </button>
          </div>
        </div>
      </header>
      <div className="eco-stage" data-open={open && !mobile}>
        <div className="eco-overview">
          {list && manage && (
            <label className="eco-filter">
              Exibir
              <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
                {Object.entries(filters)
                  .filter(([v]) => v !== "email" || contacts.read)
                  .map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {(list || term) &&
            section(
              list ? "Pessoas" : "Pessoas encontradas",
              <ul className="eco-list">
                {persons.map((p) =>
                  portraitRow(p, labels(p.id).join(" · ") || "Sem vínculo confirmado"),
                )}
              </ul>,
              persons.length,
            )}
          {!list && (
            <>
              {visibleAreas.filter((a) => a.is_coordinating).map(group)}
              {section(
                "Comissões",
                <div className="eco-grid">
                  {visibleAreas.filter((a) => !a.is_coordinating).map(group)}
                </div>,
                visibleAreas.filter((a) => !a.is_coordinating).length,
              )}
              {!term &&
                section(
                  "Entidades",
                  <ul className="eco-list">
                    {entities.map((p) => portraitRow(p, labels(p.id).join(" · ")))}
                  </ul>,
                  entities.length,
                )}
              {!term &&
                section(
                  "Outras pessoas",
                  <ul className="eco-list">{unassigned.map((p) => portraitRow(p))}</ul>,
                  unassigned.length,
                )}
            </>
          )}
          {!persons.length && (list || !visibleAreas.length) && (
            <p role="status">
              {term || filter !== "all"
                ? "Nenhum resultado para esta busca."
                : "Nenhum registro visível nesta edição."}
            </p>
          )}
        </div>
        {open && !mobile && (
          <aside
            tabIndex={-1}
            ref={panel}
            className="eco-panel"
            aria-label={person?.name ?? area?.name}
          >
            <button className="eco-close" onClick={close} aria-label="Fechar detalhe">
              <X size={19} />
            </button>
            {details}
          </aside>
        )}
      </div>
      {mobile && (
        <Sheet
          open={open}
          onOpenChange={(v) => {
            if (!v) close();
          }}
        >
          <SheetContent
            side="bottom"
            className="eco eco-panel eco-bottom"
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              anchor.current?.focus({ preventScroll: true });
            }}
          >
            <SheetTitle className="sr-only">{person?.name ?? area?.name}</SheetTitle>
            <SheetDescription className="sr-only">Participações e ações na Agenda</SheetDescription>
            {details}
          </SheetContent>
        </Sheet>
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
    </div>
  );
}
