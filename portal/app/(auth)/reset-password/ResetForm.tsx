"use client";
import { useActionState } from "react";
import { setNewPassword } from "../actions";
import { FormMessage } from "@/app/components/FormMessage";
import { FormStamp } from "@/app/components/FormStamp";
import { SubmitButton } from "@/app/components/SubmitButton";

export function ResetForm({ formToken }: { formToken: string }) {
  const [state, action] = useActionState(setNewPassword, undefined);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <FormStamp key={state?.token ?? formToken} token={state?.token ?? formToken} />
      <div className="form-row">
        <label htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <div className="form-row">
        <label htmlFor="confirm">Confirm new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <SubmitButton pendingText="Saving…">Save new password</SubmitButton>
    </form>
  );
}
