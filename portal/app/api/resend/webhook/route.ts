import { emailProblemFrom, verifyResendWebhook } from "@/lib/resend-webhook";
import { recordEmailProblem } from "@/lib/email-problems";

/**
 * Resend calls this when an email bounces or is marked as spam (a webhook set up in Resend, signed
 * with RESEND_WEBHOOK_SECRET). A permanent bounce or a complaint turns that member's emails off;
 * every other event is acknowledged and ignored. Unsigned or wrongly signed calls are refused.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    console.error("resend webhook: RESEND_WEBHOOK_SECRET is not set");
    return new Response("Not configured", { status: 500 });
  }
  const body = await request.text();
  const ok = await verifyResendWebhook(body, {
    id: request.headers.get("svix-id"),
    timestamp: request.headers.get("svix-timestamp"),
    signature: request.headers.get("svix-signature"),
  }, secret);
  if (!ok) return new Response("Invalid signature", { status: 401 });

  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Not JSON", { status: 400 });
  }
  const problem = emailProblemFrom(event);
  if (!problem) return Response.json({ ignored: true });
  try {
    // Failing here makes Resend retry later, which is what we want.
    return Response.json({ applied: await recordEmailProblem(problem) });
  } catch (e) {
    console.error("resend webhook: could not record the problem", e);
    return new Response("Could not record", { status: 500 });
  }
}
