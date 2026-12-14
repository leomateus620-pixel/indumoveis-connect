type SourcePage<Row> = {
  data: Row[] | null;
  count: number | null;
  error: unknown;
};

// O limite do PostgREST pode ser menor que a página pedida. A contagem é
// calculada pela mesma consulta, com os mesmos filtros de edição e RLS.
export async function readAgendaPages<Row extends { id: string }>(
  signal: AbortSignal,
  page: (from: number, to: number) => PromiseLike<SourcePage<Row>>,
) {
  const size = 1000;
  const rows: Row[] = [];
  const seen = new Set<string>();
  let total: number | null = null;
  const changed = () => new Error("A programação mudou durante a consulta. Atualize esta fonte.");
  for (;;) {
    signal.throwIfAborted();
    const { data, count, error } = await page(rows.length, rows.length + size - 1);
    signal.throwIfAborted();
    if (error) throw error;
    if (!data || (total !== null && total !== count)) throw changed();
    total = count;
    for (const row of data) {
      if (seen.has(row.id)) throw changed();
      seen.add(row.id);
      rows.push(row);
    }
    if (total === null) {
      if (data.length < size) break;
    } else {
      if (rows.length === total) break;
      if (!data.length || rows.length > total) throw changed();
    }
  }
  return { data: rows, error: null };
}
