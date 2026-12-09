import { RelatedLink } from "@/components/app/shared";
import { formatSaleLotCodes } from "@/lib/commercial";
import { area } from "@/lib/format";
import { segmentNames, spaceSegmentKey } from "@/lib/terminology";
import { useUnitTerms } from "@/lib/use-unit-terms";

export type ContractSpace = {
  space_id: string;
  spaces?: { code: string; area_m2?: number | null } | null;
};

function groupSpaces(spaces: ContractSpace[]) {
  const groups = new Map<string, ContractSpace[]>();
  for (const space of spaces) {
    const prefix = space.spaces?.code.match(/^(.+)-\d+$/)?.[1] ?? "";
    const members = groups.get(prefix) ?? [];
    members.push(space);
    groups.set(prefix, members);
  }
  for (const members of groups.values())
    members.sort((a, b) =>
      (a.spaces?.code ?? "").localeCompare(b.spaces?.code ?? "", "pt-BR", { numeric: true }),
    );
  return [...groups].sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true }));
}
function groupKey(prefix: string, members: ContractSpace[]) {
  return spaceSegmentKey(prefix ? `${prefix}-` : members[0]?.spaces?.code, null);
}
function groupLabel(prefix: string, members: ContractSpace[] = []) {
  const key = groupKey(prefix, members);
  if (key && key !== "external") return segmentNames[key];
  return /^P\d+$/i.test(prefix) ? `Pavilhão ${prefix.slice(1)}` : prefix || "Espaços";
}

function SpaceLinks({ spaces }: { spaces: ContractSpace[] }) {
  return (
    <ul>
      {spaces.map(({ space_id, spaces: lot }) => (
        <li key={space_id}>
          <RelatedLink type="space" id={space_id}>
            {lot?.code || "Espaço"}
          </RelatedLink>
          {lot?.area_m2 != null && <small>{area(lot.area_m2)}</small>}
        </li>
      ))}
    </ul>
  );
}

export function ContractSpaces({
  spaces,
  expanded = false,
}: {
  spaces: ContractSpace[];
  expanded?: boolean;
}) {
  const terms = useUnitTerms();
  const groups = groupSpaces(spaces);
  if (!spaces.length) return <span className="text-muted-foreground">Sem unidades vinculadas</span>;
  if (expanded)
    return (
      <div className="contract-lot-groups">
        {groups.map(([prefix, members]) => (
          <section key={prefix}>
            <h3>{groupLabel(prefix, members)}</h3>
            <SpaceLinks spaces={members.slice(0, 12)} />
            {members.length > 12 && (
              <details className="contract-more-spaces">
                <summary>
                  Outros {terms.unit(groupKey(prefix, members), members.length - 12, true)} ·{" "}
                  {groupLabel(prefix, members)}
                </summary>
                <SpaceLinks spaces={members.slice(12)} />
              </details>
            )}
          </section>
        ))}
      </div>
    );
  const [prefix, members] = groups[0]!;
  const codes = members.map((m) => (m.spaces?.code ?? "—").slice(prefix ? prefix.length + 1 : 0));
  const compact = formatSaleLotCodes(codes);
  const preview = compact.length <= 22 ? codes : codes.slice(0, 3);
  const remaining = spaces.length - preview.length;
  return (
    <span className="contract-space-preview">
      <small>
        {groupLabel(prefix, members)}
        {groups.length > 1 && ` · +${groups.length - 1} ${groups.length === 2 ? "área" : "áreas"}`}
      </small>
      <span>
        {formatSaleLotCodes(preview)}
        {remaining > 0 && <b aria-label={`Mais ${terms.unit(groupKey(prefix, members), remaining, true)}`}>+{remaining}</b>}
      </span>
    </span>
  );
}
