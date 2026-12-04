/** Public map information only. The group identity and deal never leave the caller. */
export function SoldGroupMembers({ codes }: { codes: Iterable<string> }) {
  const members = Array.from(codes).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  return (
    <details className="im-sold-members">
      <summary>{members.length} lotes na mesma venda</summary>
      <p>{members.join(" · ")}</p>
    </details>
  );
}
