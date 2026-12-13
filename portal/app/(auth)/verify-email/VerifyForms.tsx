"use client";
import { useKeptActionState } from "@/app/components/useKeptActionState";
import { resendConfirmation, verifyEmail } from "../actions";
import { FormMessage } from "@/app/components/FormMessage";
import { FormStamp } from "@/app/components/FormStamp";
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

export function VerifyForm({ email, formToken }: { email: string; formToken: string }) {
  const [state, action] = useKeptActionState(verifyEmail, ["code"]);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <FormStamp key={state?.token ?? formToken} token={state?.token ?? formToken} />
      <EmailField email={email} id="verify-email" />
      <div className="form-row">
        <label htmlFor="code">Confirmation code</label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\s*(\d\s*){6,10}"
          maxLength={14}
          placeholder="12345678"
          defaultValue={state?.values?.code ?? ""}
          required
        />
      </div>
      <SubmitButton pendingText="Checking…">Confirm email</SubmitButton>
    </form>
  );
}

export function ResendForm({ email, formToken }: { email: string; formToken: string }) {
  const [state, action] = useKeptActionState(resendConfirmation, []);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <FormStamp key={state?.token ?? formToken} token={state?.token ?? formToken} />
      <EmailField email={email} id="resend-email" />
      <SubmitButton className="link-button" pendingText="Sending…">Send a new code</SubmitButton>
    </form>
  );
}
