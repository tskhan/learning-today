"use client";
import { useKeptActionState } from "@/app/components/useKeptActionState";
import { resendConfirmation, verifyEmail } from "../actions";
import { FormMessage } from "@/app/components/FormMessage";
import { SubmitButton } from "@/app/components/SubmitButton";

/** The email field: shown when the page didn't get one, hidden otherwise. */
function EmailField({ email, id }: { email: string; id: string }) {
  if (email) return <input type="hidden" name="email" value={email} />;
  return (
    <div className="form-row">
      <label htmlFor={id}>Email</label>
      <input id={id} name="email" type="email" autoComplete="email" required />
    </div>
  );
}

export function VerifyForm({ email }: { email: string }) {
  const [state, action] = useKeptActionState(verifyEmail, ["code"]);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <EmailField email={email} id="verify-email" />
      <div className="form-row">
        <label htmlFor="code">Confirmation code</label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="123456"
          defaultValue={state?.values?.code ?? ""}
          required
        />
      </div>
      <SubmitButton pendingText="Checking…">Confirm email</SubmitButton>
    </form>
  );
}

export function ResendForm({ email }: { email: string }) {
  const [state, action] = useKeptActionState(resendConfirmation, []);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <EmailField email={email} id="resend-email" />
      <button type="submit" className="link-button">Send a new code</button>
    </form>
  );
}
