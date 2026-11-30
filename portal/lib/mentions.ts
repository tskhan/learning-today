/** "@Hin" at the cursor → "Hin"; null when the cursor isn't right after an @mention being typed. */
export function mentionQuery(textBeforeCursor: string): string | null {
  const m = /(?:^|[\s(])@([^\s@][^@\n]{0,39})?$/.exec(textBeforeCursor);
  if (!m) return null;
  return m[1] ?? "";
}

/** Names to suggest for a query, each once: those starting with it first, then those with a later word starting with it. */
export function matchNames(query: string, names: string[], max = 6): string[] {
  const q = query.trim().toLowerCase();
  const unique = [...new Set(names)];
  const starts = unique.filter((n) => n.toLowerCase().startsWith(q));
  const words = unique.filter((n) => !starts.includes(n) && n.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)));
  return [...starts, ...words].slice(0, max);
}

/**
 * The classmates a message names with "@Full Name" (case-insensitive, whole name only). Longer
 * names are matched first, so "@Ali Khan" is Ali Khan, not Ali.
 */
export function findMentions(body: string, names: string[]): string[] {
  const found = new Set<string>();
  let text = body;
  for (const name of [...new Set(names)].sort((a, b) => b.length - a.length)) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|[^\\w@.])@${escaped}(?![\\p{L}\\p{N}_])`, "giu");
    if (re.test(text)) {
      found.add(name);
      text = text.replace(re, "$1");
    }
  }
  return [...found];
}
