import { sendReminders } from "@/lib/reminders";
import { sweepUnusedImages } from "@/lib/images-server";
import { sameText } from "@/lib/signed-time";

export const maxDuration = 60;

/**
 * Sends the twice-weekly progress reminders and clears unused pictures. Called by Vercel's scheduled job (vercel.json), which
 * sends "Authorization: Bearer <CRON_SECRET>"; anyone else is refused.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !sameText(auth, `Bearer ${secret}`)) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  // Browser tests move the clock forward to reach "two days without signing in"; never in production.
  const testNow = process.env.NODE_ENV !== "production" ? request.headers.get("x-test-now") : null;
  const now = testNow ? new Date(testNow) : new Date();
  try {
    // Tidy up pictures nobody used. This also reaches the database every run, even with emails
    // off, which keeps a free Supabase project from pausing for inactivity.
    await sweepUnusedImages();
    const result = await sendReminders(now);
    return Response.json(result, { status: result.status === "failed" ? 500 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("cron/reminders failed", e);
    return Response.json({ status: "failed" }, { status: 500 });
  }
}
