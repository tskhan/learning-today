import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { activateConfirmedJoiner } from "@/lib/email-confirmation";
import { markActive, startRecovery } from "@/lib/session-idle-server";

/**
 * Opens links from the portal's emails: password resets (type=recovery, then the page for choosing a
 * new password) and email confirmation after joining (type=email, which activates the new account).
 * Other kinds of Supabase link aren't accepted, and where each goes next is fixed, never taken from
 * the link.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url));

  if (tokenHash && type === "recovery") {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (!error && data.user) {
      // A reset link also confirms the email, so someone who joined but hadn't confirmed is activated too.
      await activateConfirmedJoiner(data.user.id);
      await markActive();
      // Only a browser that opened the link may choose the new password (lib/session-idle-server.ts).
      await startRecovery(data.user.id);
      return go("/reset-password");
    }
    return go("/forgot-password?expired=1");
  }
  if (tokenHash && type === "email") {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
    if (!error && data.user) {
      await activateConfirmedJoiner(data.user.id);
      await markActive();
      return go("/");
    }
    return go("/verify-email?expired=1");
  }
  return go("/forgot-password?expired=1");
}
