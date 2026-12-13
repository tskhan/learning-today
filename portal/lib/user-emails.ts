import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The email addresses of these members, in a few database calls (user_emails(), server only)
 * rather than one call per member or a scan of every account. Members without an address are left out.
 */
export async function userEmails(ids: string[]): Promise<Array<{ id: string; email: string }>> {
  const admin = createAdminClient();
  const out: Array<{ id: string; email: string }> = [];
  // In groups of 500: each group's answer stays under the Data API's 1,000-row limit.
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await admin.rpc("user_emails", { p_ids: ids.slice(i, i + 500) });
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Array<{ id: string; email: string }>));
  }
  return out;
}
