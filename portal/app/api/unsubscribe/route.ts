import { unsubscribe } from "@/lib/unsubscribe-server";

/**
 * Stops progress reminder emails. Used by the email's one-click "List-Unsubscribe" header (Gmail
 * and others POST here) and by the button on /unsubscribe. Only POST changes anything, so link
 * scanners that open the email's links can't unsubscribe anyone.
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  const ok = await unsubscribe(token);
  // Mail apps send "List-Unsubscribe=One-Click"; the page's button sends nothing and gets a page back.
  const oneClick = (await request.text()).includes("List-Unsubscribe=One-Click");
  if (!oneClick) {
    const back = new URL("/unsubscribe", request.url);
    back.searchParams.set("t", token ?? "");
    back.searchParams.set(ok ? "done" : "bad", "1");
    return Response.redirect(back, 303);
  }
  return ok ? new Response("Unsubscribed", { status: 200 }) : new Response("Invalid link", { status: 400 });
}
