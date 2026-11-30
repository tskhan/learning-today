"use client";
import { useActionState } from "react";
import { setEmailSettings } from "./actions";
import { FormMessage } from "@/app/components/FormMessage";
import { SubmitButton } from "@/app/components/SubmitButton";

/** The member's email switches: new class guides, and replies to them or quotes of them. */
export function ClassEmailsForm({ classes, replies }: { classes: boolean; replies: boolean }) {
  const [state, action] = useActionState(setEmailSettings, undefined);
  return (
    <form action={action}>
      <h2>Emails</h2>
      <FormMessage state={state} />
      <label className="check">
        <input type="checkbox" name="email_new_classes" defaultChecked={classes} />
        Email me when a new class guide is posted
      </label>
      <label className="check">
        <input type="checkbox" name="email_replies" defaultChecked={replies} />
        Email me when someone replies to me or quotes me
      </label>
      <p className="hint">Replies always show under Notifications in the portal. Password-reset and confirmation emails always come.</p>
      <SubmitButton pendingText="Saving…">Save email settings</SubmitButton>
    </form>
  );
}
