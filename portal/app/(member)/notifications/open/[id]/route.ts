import { NextResponse, type NextRequest } from "next/server";
import { positiveInt } from "@/lib/ids";
import { createClient } from "@/lib/supabase/server";

/**
 * Opens a notification: marks it (and the member's other notices for that discussion) read, then
 * goes to the reply. Marking first means the count in the menu is already right on the next page.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = positiveInt((await params).id);
  if (!id) return NextResponse.redirect(new URL("/notifications", request.url));
  const supabase = await createClient();
  const { data: notice } = await supabase.from("notifications").select("thread_id, post_id, user_id").eq("id", id).maybeSingle();
  if (!notice) return NextResponse.redirect(new URL("/notifications", request.url));
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", notice.user_id)
    .eq("thread_id", notice.thread_id)
    .is("read_at", null);
  return NextResponse.redirect(new URL(`/discussions/${notice.thread_id}${notice.post_id ? `#post-${notice.post_id}` : ""}`, request.url));
}
