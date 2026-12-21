import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  Focus,
  Layers3,
  ListFilter,
  Minus,
  Network,
  Plus,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import { PortalWordmark } from "@/components/portal/PortalWordmark";
import { Notice } from "@/components/app/AccessGate";
import { ErrorBox } from "@/components/app/ui";
import { useEdition, useEcosystem, useIsAdmin } from "@/lib/api";
import type { Directory } from "@/lib/ecosystem";
import {
  buildGraph,
  filteredNodes,
  focusContext,
  matchSelection,
  destination,
  type Filter,
  type Selection,
} from "./graph";
import { layout, directional } from "./layout";
import {
  usePresentation,
  textMeasure,
  useViewport,
  useSurface,
  fit,
  type Camera,
} from "./viewport";
import { ChartNode, Laminate, Lines, Face } from "./Scene";
import { Details, Finder } from "./Panels";
import { useExit } from "./useCaptureOrigin";
import "./ecosystem.css";

type Props = { selection: Selection; change: (s: Selection) => void; userId: string };
type Snapshot = { filter: Filter; camera: Camera; prior?: Camera };
const filters: Record<Filter, string> = {
  all: "Todas as estruturas",
  occupied: "Com integrantes",
  vacant: "Composição em aberto",
  independent: "Outras comissões",
};

export function EcosystemPage(props: Props) {
  const edition = useEdition(),
    directory = useEcosystem();
  const exit = useExit(props.userId);
  const back = <button onClick={exit}>Voltar</button>;
  if (directory.isError || edition.isError)
    return (
      <Notice title="Não foi possível carregar o Ecossistema">
        <ErrorBox
          error={directory.error ?? edition.error}
          onRetry={() => void (edition.isError ? edition : directory).refetch()}
        />
        {back}
      </Notice>
    );
  if (edition.data === null) return <Notice title="Nenhuma edição ativa">{back}</Notice>;
  if (!directory.data || directory.data.editionId !== edition.data?.id)
    return (
      <div role="status" className="org-loading">
        Carregando Ecossistema…
      </div>
    );
  return (
    <DirectoryView
      {...props}
      key={directory.data.editionId}
      data={directory.data}
      year={edition.data.year}
      exit={exit}
    />
  );
}
function DirectoryView({
  selection,
  change,
  userId,
  data,
  year,
  exit,
}: Props & { data: Directory; year: number; exit: () => void }) {
  const graph = useMemo(() => buildGraph(data), [data]),
    admin = useIsAdmin();
  const cache = useQueryClient();
  const entry = useLocation({ select: (l) => l.state.__TSR_key });
  const key = ["org-navigation", userId, data.editionId, entry];
  const [saved] = useState(() => cache.getQueryData<Snapshot>(key));
  const [filter, setFilter] = useState<Filter>(saved?.filter ?? "all");
  const [search, setSearch] = useState(false),
    [hover, highlight] = useState<string>(),
    [message, notify] = useState("");
  const selected = matchSelection(graph, selection);
  const person = graph.people.get(selection.person ?? "");
  const presentation = usePresentation(!!saved || !!selected);
  const { frame, width, height, fonts, baseFont } = useSurface();
  const sceneHeight = selected && width < 800 ? Math.max(610, height) : height;
  const viewport = useViewport(width, height, saved?.camera ?? fit, sceneHeight);
  const root = useRef<HTMLDivElement>(null),
    menu = useRef<HTMLDetailsElement>(null),
    searchButton = useRef<HTMLButtonElement>(null),
    peopleButton = useRef<HTMLButtonElement>(null),
    fromDirectory = useRef(false);
  const options = useMemo(
    () =>
      Object.keys(filters)
        .map((k) => k as Filter)
        .map((id) => ({ id, items: filteredNodes(graph, id) }))
        .filter((o) => o.id === "all" || !!o.items.length),
    [graph],
  );
  const units = options.find((o) => o.id === filter)?.items ?? graph.branches;
  const measure = useMemo(() => (fonts ? textMeasure() : undefined), [fonts]);
  const display = useMemo(
    () => layout(graph, units, width, sceneHeight, measure, baseFont),
    [graph, units, width, sceneHeight, measure, baseFont],
  );
  const selectedBox =
    display.boxes.find((b) => b.id === selected?.id) ??
    (selected && display.boxes.find((b) => b.id === "area:" + selected.area?.id));
  const selectedId = selectedBox?.id ?? selected?.id;
  const focused = hover ?? selectedId;
  const context = useMemo(
    () => focusContext(graph, focused, !!person && focused === selectedId),
    [graph, focused, person, selectedId],
  );
  const remember = () =>
    cache.setQueryData<Snapshot>(key, {
      filter,
      camera: viewport.current.current,
      prior: previousCamera.current,
    });
  const find = (id: string) =>
    root.current?.querySelector<HTMLButtonElement>(`[data-node="${CSS.escape(id)}"]`);
  const restore = useRef<string | undefined>(undefined);
  const lastReveal = useRef("");
  const previousCamera = useRef<Camera>(saved?.prior ?? fit);
  const choose = (next: Selection) => {
    notify("");
    const n = matchSelection(graph, next);
    if (search || selection.people) fromDirectory.current = !!selection.people;
    if (n && graph.branches.includes(n) && !units.includes(n)) setFilter("all");
    if (!selected) previousCamera.current = viewport.current.current;
    highlight(undefined);
    setSearch(false);
    change(next);
  };
  const dismiss = () => {
    restore.current = selected?.id ?? selectedId;
    viewport.move(previousCamera.current, true);
    highlight(undefined);
    change({});
  };
  const dismissSearch = () => {
    setSearch(false);
    if (selection.people) change({ ...selection, people: undefined });
    (selection.people ? peopleButton : searchButton).current?.focus();
  };
  const reset = () => viewport.move(fit, true);
  const toggle = (f: Filter) => {
    if (menu.current) menu.current.open = false;
    setFilter(f);
    change({});
    highlight(undefined);
    reset();
  };
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const outside = (e: PointerEvent) => {
      if (menu.current && !menu.current.contains(e.target as Element)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("pointerdown", outside);
    };
  }, []);
  useEffect(() => {
    if ((selection.person || selection.area) && !selected) {
      notify("Esse item não está disponível na edição atual.");
      change({});
    }
  }, [selection, selected, change]);
  useEffect(() => {
    if (!message) return;
    const task = setTimeout(() => notify(""), 4000);
    return () => clearTimeout(task);
  }, [message]);
  useLayoutEffect(() => {
    if (!width || !height) return;
    const positionKey = [width, height, selectedBox?.id, selectedBox?.row, display.linear].join(
      "/",
    );
    if (selectedBox && !display.linear && lastReveal.current !== positionKey)
      viewport.reveal(selectedBox);
    lastReveal.current = positionKey;
    if (!selected && restore.current) {
      const id = restore.current;
      const task = requestAnimationFrame(() => {
        const target = find(id) ?? (fromDirectory.current ? peopleButton : searchButton).current;
        target?.focus({ preventScroll: true });
        restore.current = undefined;
      });
      return () => cancelAnimationFrame(task);
    }
    return undefined;
  });
  useEffect(() => {
    function keydown(e: globalThis.KeyboardEvent) {
      if (
        e.defaultPrevented ||
        search ||
        selection.people ||
        document.querySelector('[role="dialog"][data-state="open"]')
      )
        return;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target instanceof HTMLElement && e.target.matches("input,textarea,[contenteditable]"))
      )
        return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (menu.current?.open) {
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        } else if (selected) dismiss();
        else exit();
      }
      if (e.key === "/") {
        e.preventDefault();
        setSearch(true);
      }
      if (e.key === "Home") {
        e.preventDefault();
        reset();
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  function arrows(e: KeyboardEvent) {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-node]")?.dataset.node;
    if (!id || !e.key.startsWith("Arrow")) return;
    const next = directional(display.boxes, id, e.key);
    if (next) {
      e.preventDefault();
      find(next.id)?.focus({ preventScroll: true });
    }
  }
  const showLinear = display.linear;
  const independent = display.boxes
    .filter((b) => b.role === "unit")
    .every((b) => !graph.parents.has(b.id));
  const boxes = showLinear
    ? [...graph.axis, ...graph.team, ...units].map((n) => ({ id: n.id, node: n }))
    : display.boxes;
  return (
    <div
      ref={root}
      className="org"
      data-opening={presentation}
      data-detail={!!selected}
      data-linear={showLinear}
    >
      <Laminate />
      <header className="org-header">
        <div className="org-lockup">
          <div className="org-brand">
            <PortalWordmark />
            <b>{year}</b>
          </div>
          <h1>Ecossistema</h1>
        </div>
        <nav aria-label="Explorar o Ecossistema">
          <button
            className="org-tool org-search"
            aria-label="Buscar pessoa, cargo ou comissão"
            title="Buscar (/)"
            ref={searchButton}
            onClick={() => setSearch(true)}
          >
            <Search />
            <span>Buscar</span>
          </button>
          <button
            className="org-tool"
            ref={peopleButton}
            aria-label="Pessoas"
            title="Pessoas"
            onClick={() => change({ ...selection, people: true })}
          >
            <UsersRound />
          </button>
          {options.length > 1 && (
            <details ref={menu} className="org-filter">
              <summary
                className="org-tool"
                title="Filtrar"
                aria-label="Filtrar"
                data-on={filter !== "all"}
              >
                <ListFilter />
              </summary>
              <div>
                {options.map((o) => (
                  <button key={o.id} aria-pressed={filter === o.id} onClick={() => toggle(o.id)}>
                    {filter === o.id ? <Check /> : <Layers3 />}
                    {filters[o.id]}
                    <span>{o.items.length}</span>
                  </button>
                ))}
              </div>
            </details>
          )}
          <button
            className="org-tool org-close"
            title="Fechar"
            aria-label="Fechar Ecossistema"
            onClick={exit}
          >
            <X />
          </button>
        </nav>
      </header>
      <main className="org-main">
        <div className="org-work">
          {(message || !graph.people.size || graph.rejected > 0) && (
            <div role="status" className="org-note">
              {message ||
                (!graph.people.size
                  ? "A edição ainda não tem integrantes visíveis."
                  : "Há relações em revisão.")}{" "}
              {admin && (
                <Link to="/admin" search={{ aba: graph.rejected ? "organograma" : "usuarios" }}>
                  Conferir cadastro
                </Link>
              )}
            </div>
          )}
          <div
            ref={frame}
            className="org-viewport"
            aria-label="Organograma"
            onKeyDown={arrows}
            {...(!showLinear ? viewport.handlers : {})}
          >
            {!!width && (
              <div
                ref={viewport.stage}
                className="org-stage"
                style={
                  {
                    "--gap": display.nodeGap + "px",
                    "--axis-diameter": display.axisDiameter + "px",
                  } as CSSProperties
                }
              >
                {!showLinear && <Lines segments={display.segments} active={context.edges} />}
                {boxes.map(({ node, id }, i) => {
                  const box = display.boxes[i];
                  if (showLinear)
                    return (
                      <button
                        type="button"
                        data-node={id}
                        key={id}
                        aria-pressed={selectedId === id}
                        className="org-row"
                        onClick={() => choose(destination(node))}
                      >
                        <Face node={node} />
                        <span>
                          {node.title}
                          <small>{node.subtitle}</small>
                        </span>
                        <ChevronRight />
                      </button>
                    );
                  return (
                    <ChartNode
                      key={id}
                      box={box}
                      index={i}
                      selected={selectedId === id}
                      highlight={context.nodes.has(id)}
                      activate={() => choose(destination(node))}
                      hover={highlight}
                      focus={() => {
                        highlight(id);
                        viewport.reveal(box);
                      }}
                    />
                  );
                })}
                {!graph.axis.length && !units.length && (
                  <p className="org-note">Nenhuma estrutura disponível nesta edição.</p>
                )}
              </div>
            )}
          </div>
          <footer className="org-bottom">
            <div className="org-summary">
              {filter !== "all" ? (
                <button onClick={() => toggle("all")}>
                  {filters[filter]} <X size={15} />
                </button>
              ) : (
                <>
                  <Network size={17} />
                  <span>
                    {independent && units.length ? (
                      "Outras comissões"
                    ) : (
                      <>
                        {graph.areas.size} áreas · {graph.visibleCount} pessoas
                      </>
                    )}
                  </span>
                </>
              )}
            </div>
            {!showLinear && (
              <div className="org-zoom" role="group" aria-label="Enquadramento">
                <button
                  className="org-tool"
                  aria-label="Diminuir"
                  title="Diminuir"
                  onClick={() => viewport.zoom(0.8, selectedBox)}
                >
                  <Minus />
                </button>
                <output ref={viewport.scale} aria-label="Escala">
                  100%
                </output>
                <button
                  className="org-tool"
                  aria-label="Ampliar"
                  title="Ampliar"
                  onClick={() => viewport.zoom(1.25, selectedBox)}
                >
                  <Plus />
                </button>
                <button
                  className="org-tool"
                  aria-label="Reenquadrar"
                  title="Reenquadrar (Home)"
                  onClick={reset}
                >
                  <Focus />
                </button>
              </div>
            )}
          </footer>
        </div>
        {selected && (
          <Details
            node={selected}
            person={person}
            graph={graph}
            select={choose}
            close={dismiss}
            remember={remember}
          />
        )}
      </main>
      {(search || selection.people) && (
        <Finder
          graph={graph}
          peopleOnly={!!selection.people}
          select={choose}
          close={dismissSearch}
        />
      )}
    </div>
  );
}
