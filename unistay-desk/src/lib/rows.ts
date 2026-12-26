import "server-only";
export async function loadAll<T>(
  query: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < 100000; from += 500) {
    const { data, error } = await query(from, from + 499);
    if (error || !data) throw new Error("Unable to load records.");
    rows.push(...data);
    if (data.length < 500) return rows;
  }
  throw new Error("Too many records. Narrow the date range.");
}
