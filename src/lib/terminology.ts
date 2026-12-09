// Nomenclatura das unidades comerciais (Módulo nos pavilhões, Lote na área externa).
// Os rótulos vêm de `unit_terminology` por edição; sem linha, valem os padrões abaixo.
// Não confundir com "módulo" do sistema (permissões/menu), que não passa por aqui.
export type SegmentKey = "p1" | "p3" | "p8" | "p12" | "p13" | "p14" | "external" | "automobile";
export const SEGMENT_KEYS: SegmentKey[] = [
  "p1",
  "p3",
  "p8",
  "p12",
  "p13",
  "p14",
  "external",
  "automobile",
];
export type UnitTerm = { singular: string; plural: string; article: "o" | "a" };
export type UnitTerminologyRow = UnitTerm & { edition_id: string; segment_key: string };
export type TerminologyMap = Partial<Record<SegmentKey, UnitTerm>>;

export const segmentNames: Record<SegmentKey, string> = {
  p1: "Pavilhão 1",
  p3: "Pavilhão 3",
  p8: "Pavilhão 8",
  p12: "Pavilhão 12",
  p13: "Pavilhão 13",
  p14: "Pavilhão 14",
  external: "Área externa",
  automobile: "Salão do Automóvel",
};

const MODULE: UnitTerm = { singular: "Módulo", plural: "Módulos", article: "o" };
const LOT: UnitTerm = { singular: "Lote", plural: "Lotes", article: "o" };

export function isSegmentKey(value: unknown): value is SegmentKey {
  return typeof value === "string" && (SEGMENT_KEYS as string[]).includes(value);
}
export function isOutdoorSegment(key: SegmentKey | null | undefined) {
  return key === "external" || key === "automobile";
}
export function defaultTerm(key: SegmentKey | null | undefined): UnitTerm {
  return isOutdoorSegment(key) ? LOT : MODULE;
}

/** Mesmo mapeamento de `public.space_segment_key(code, sector)`. */
export function spaceSegmentKey(code?: string | null, sector?: string | null): SegmentKey | null {
  const pav = code?.match(/^P(1|3|8|12|13|14)-/i)?.[1];
  if (pav) return `p${pav}` as SegmentKey;
  if (sector && /^salão do automóvel/i.test(sector)) return "automobile";
  if ((code && /^EXT-/i.test(code)) || (sector && /^área externa/i.test(sector))) return "external";
  const bySector = sector?.match(/^Pavilhão\s+(1|3|8|12|13|14)\b/i)?.[1];
  return bySector ? (`p${bySector}` as SegmentKey) : null;
}

/** Ocupações históricas guardam só o rótulo da área ("Pavilhão 3", "Área externa — …"). */
export function areaLabelSegmentKey(label?: string | null): SegmentKey | null {
  return spaceSegmentKey(null, label);
}

export function segmentName(key: SegmentKey | null | undefined, fallback = "Outros espaços") {
  return key ? segmentNames[key] : fallback;
}

export function toTerminologyMap(rows: UnitTerminologyRow[] | null | undefined): TerminologyMap {
  const map: TerminologyMap = {};
  for (const row of rows ?? [])
    if (isSegmentKey(row.segment_key) && row.singular.trim() && row.plural.trim())
      map[row.segment_key] = {
        singular: row.singular.trim(),
        plural: row.plural.trim(),
        article: row.article === "a" ? "a" : "o",
      };
  return map;
}

export function termFor(map: TerminologyMap, key: SegmentKey | null | undefined): UnitTerm {
  return (key && map[key]) || defaultTerm(key);
}

/** "Módulo"/"Módulos" (capitalizado) ou com contagem: "3 módulos". */
export function unitLabel(
  map: TerminologyMap,
  key: SegmentKey | null | undefined,
  count?: number,
  opts: { lower?: boolean } = {},
) {
  const term = termFor(map, key);
  const word = count === 1 || count == null ? term.singular : term.plural;
  const text = count == null ? word : `${count.toLocaleString("pt-BR")} ${word.toLowerCase()}`;
  return opts.lower ? text.toLowerCase() : text;
}

/** Rótulo genérico para um conjunto de segmentos: "Módulos", "Lotes" ou "Módulos e lotes". */
export function unitHeading(map: TerminologyMap, keys: Iterable<SegmentKey | null | undefined>) {
  const plurals = [...new Set([...keys].map((k) => termFor(map, k).plural))];
  if (!plurals.length) return termFor(map, null).plural;
  return joinPt(plurals.map((p, i) => (i ? p.toLowerCase() : p)));
}

function joinPt(parts: string[]) {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}`;
}

/** Ex.: describeUnits(map, { p3: 3, external: 2 }) → "3 módulos e 2 lotes". */
export function describeUnits(
  map: TerminologyMap,
  counts: Partial<Record<SegmentKey | "outros", number>> | Iterable<[SegmentKey | null, number]>,
) {
  const entries: [SegmentKey | null, number][] = Symbol.iterator in Object(counts)
    ? [...(counts as Iterable<[SegmentKey | null, number]>)]
    : Object.entries(counts as Record<string, number>).map(([k, n]) => [
        isSegmentKey(k) ? k : null,
        n,
      ]);
  const byWord = new Map<string, { term: UnitTerm; count: number }>();
  for (const [key, count] of entries) {
    if (!count) continue;
    const term = termFor(map, key);
    const current = byWord.get(term.singular) ?? { term, count: 0 };
    current.count += count;
    byWord.set(term.singular, current);
  }
  const parts = [...byWord.values()].map(
    ({ term, count }) =>
      `${count.toLocaleString("pt-BR")} ${(count === 1 ? term.singular : term.plural).toLowerCase()}`,
  );
  return parts.length ? joinPt(parts) : "Nenhuma unidade";
}

/** Placeholders aceitos no modelo de contrato. Substituídos só em novas gerações. */
export const UNIT_PLACEHOLDERS = ["{{unidade}}", "{{unidades}}", "{{unidades_descricao}}"] as const;
export function renderUnitPlaceholders(
  body: string,
  map: TerminologyMap,
  counts: Iterable<[SegmentKey | null, number]>,
) {
  const list = [...counts].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const main = termFor(map, list[0]?.[0] ?? null);
  return body
    .replace(/\{\{\s*unidades_descricao\s*\}\}/g, describeUnits(map, list))
    .replace(/\{\{\s*unidades\s*\}\}/g, main.plural.toLowerCase())
    .replace(/\{\{\s*unidade\s*\}\}/g, main.singular.toLowerCase());
}
