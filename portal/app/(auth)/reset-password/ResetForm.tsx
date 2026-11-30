"use client";
import { useActionState } from "react";
import { setNewPassword } from "../actions";
import { FormMessage } from "@/app/components/FormMessage";
import { FormStamp } from "@/app/components/FormStamp";
import { SubmitButton } from "@/app/components/SubmitButton";
import { PasswordFields } from "@/app/components/PasswordFields";

export function ResetForm({ formToken }: { formToken: string }) {
  const [state, action] = useActionState(setNewPassword, undefined);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <FormStamp key={state?.token ?? formToken} token={state?.token ?? formToken} />
      <PasswordFields key={`password-${state?.token ?? formToken}`} label="New password" confirmLabel="Confirm new password" />
      <SubmitButton pendingText="Saving…">Save new password</SubmitButton>
    </form>
  );
}
