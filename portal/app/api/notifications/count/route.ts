import { createClient } from "@/lib/supabase/server";

/** The signed-in member's unread notifications, for the count in the menu (re-checked on every page). */
export async function GET() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return Response.json({ count: 0 }, { headers: { "Cache-Control": "no-store" } });
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", uid).is("read_at", null);
  return Response.json({ count: count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}
