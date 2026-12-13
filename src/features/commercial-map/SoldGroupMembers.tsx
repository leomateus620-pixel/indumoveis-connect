import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown, Search } from "lucide-react";
import { useRef, useState } from "react";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { isOutdoorSegment, segmentName } from "@/lib/terminology";
import type { CommercialLot } from "@/lib/commercial";
import { groupCodes, type SaleMember, type SoldView } from "./unit-summary";

const interiors = {
  p3: "/mapa/pavilhoes/3/interior",
  p8: "/mapa/pavilhoes/8/interior",
  p12: "/mapa/pavilhoes/12/interior",
  p13: "/mapa/pavilhoes/13/interior",
} as const;

function OtherDestination({ member }: { member: SaleMember }) {
  const { code, segmentKey: key } = member;
  const terms = useUnitTerms();
  const attrs = {
    className: "im-group-code",
    "aria-label": `Abrir ${terms.unit(key)} ${code} em ${segmentName(key)}`,
    preload: false as const,
    state: true as const,
  };
  const label = (
    <>
      {code}
      <ArrowUpRight size={13} aria-hidden="true" />
    </>
  );
  if (isOutdoorSegment(key))
    return (
      <Link to="/mapa" search={{ space: member.id }} {...attrs}>
        {label}
      </Link>
    );
  if (key === "p1")
    return (
      <Link to="/mapa/pavilhoes/1/interior" search={{ espaco: code }} {...attrs}>
        {label}
      </Link>
    );
  if (key && key in interiors)
    return (
      <Link to={interiors[key as keyof typeof interiors]} search={{ lote: code }} {...attrs}>
        {label}
      </Link>
    );
  return <span>{code}</span>;
}

export function SoldGroupMembers({
  view,
  onSelect,
}: {
  view: SoldView;
  onSelect: (lot: CommercialLot) => void;
}) {
  const terms = useUnitTerms();
  const [q, setQ] = useState("");
  const more = useRef<HTMLDetailsElement>(null);
  const { members, local, lot, mixed } = view;
  const localCounts = new Map<CommercialLot["segmentKey"], number>();
  for (const { segmentKey } of local)
    localCounts.set(segmentKey, (localCounts.get(segmentKey) ?? 0) + 1);
  const sections = new Map<SaleMember["segmentKey"], SaleMember[]>();
  for (const member of members) {
    const list = sections.get(member.segmentKey) ?? [];
    list.push(member);
    sections.set(member.segmentKey, list);
  }
  const query = q.trim().toLocaleLowerCase("pt-BR");
  function renderCode(member: SaleMember) {
    const same = local.find((l) => l.id === member.id);
    if (!same) return <OtherDestination key={member.id} member={member} />;
    const current = lot.id === member.id;
    return (
      <button
        key={member.id}
        type="button"
        aria-pressed={current}
        aria-label={`${terms.unit(member.segmentKey)} ${member.code}, ${segmentName(member.segmentKey)}`}
        className="im-group-code"
        onClick={() => {
          if (!current) onSelect(same);
        }}
      >
        {member.code}
      </button>
    );
  }
  const ranges = [...sections].map(([key, group]) => (
    <span key={key ?? "other"}>
      {sections.size > 1 && <b>{segmentName(key)} · </b>}
      {groupCodes(group)}
    </span>
  ));
  const fits = members.length <= 6 && !mixed && sections.size === 1;
  const found = [...sections].map(([key, group]) => {
    const filtered = group.filter(
      (m) =>
        m.code.toLowerCase().includes(query) ||
        segmentName(key).toLocaleLowerCase("pt-BR").includes(query),
    );
    if (!filtered.length) return null;
    return (
      <div key={key ?? "other"}>
        {sections.size > 1 && <strong>{segmentName(key)}</strong>}
        <div className="im-group-list">{filtered.map(renderCode)}</div>
      </div>
    );
  });
  return (
    <div
      className="im-group"
      role="group"
      aria-label={`${terms.heading(sections.keys())} da mesma venda`}
    >
      {mixed && (
        <p>
          {isOutdoorSegment(lot.segmentKey) ? "Neste mapa" : "Neste pavilhão"} ·{" "}
          {terms.describe(localCounts)}
        </p>
      )}
      {fits ? (
        <div className="im-group-list">{members.map(renderCode)}</div>
      ) : (
        <>
          <div className="im-group-ranges">{ranges}</div>
          <details
            ref={more}
            onKeyDown={(event) => {
              if (event.key === "Escape" && more.current?.open) {
                event.preventDefault();
                event.stopPropagation();
                more.current.open = false;
                more.current.querySelector("summary")?.focus();
              }
            }}
          >
            <summary>
              Ver todas ({members.length}) <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <label>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar na venda"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Código ou segmento"
              />
            </label>
            {mixed && <p>Uma seta indica que a unidade abre em outro ambiente.</p>}
            {found.some(Boolean) ? found : <p role="status">Nenhuma unidade encontrada.</p>}
          </details>
        </>
      )}
    </div>
  );
}
