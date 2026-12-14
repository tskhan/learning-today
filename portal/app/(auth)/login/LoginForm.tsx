"use client";
import { useEffect } from "react";
import { clearDrafts } from "@/lib/drafts";
import { useKeptActionState } from "@/app/components/useKeptActionState";
import { logIn } from "../actions";
import { FormMessage } from "@/app/components/FormMessage";
import { FormStamp } from "@/app/components/FormStamp";
import { SubmitButton } from "@/app/components/SubmitButton";

export function LoginForm({ next, formToken }: { next: string; formToken: string }) {
  const [state, action] = useKeptActionState(logIn, ["email"]);
  // Whoever is at this device is signed out now: no unsent text from the last member stays in the
  // browser (a message box being closed while signing out may have saved one just after it was cleared).
  useEffect(() => clearDrafts(), []);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <FormStamp key={state?.token ?? formToken} token={state?.token ?? formToken} />
      <input type="hidden" name="next" value={next} />
      <div className="form-row">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email ?? ""} required />
      </div>
      <div className="form-row">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <SubmitButton pendingText="Logging in…">Log in</SubmitButton>
    </form>
  );
}
