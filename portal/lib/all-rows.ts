/**
 * Every row of a query, read 1,000 at a time: the Data API returns at most 1,000 rows per
 * request (max_rows), so a plain select would quietly stop there. `page(from, to)` runs the
 * query with .range(from, to) and a stable order.
 */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) return rows;
  }
}
