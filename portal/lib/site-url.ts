/** The portal's own address, for links in emails (never "undefined/…" when the variable is missing). */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://portal.learning-today.com").replace(/\/+$/, "");
}
