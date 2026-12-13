/**
 * A database id (or class number) from a URL or form field: a whole number above zero, or null
 * for anything else ("", "abc", "1.5", "-3"), so a bad value never reaches a query as NaN.
 */
export function positiveInt(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{1,15}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n > 0 ? n : null;
}
