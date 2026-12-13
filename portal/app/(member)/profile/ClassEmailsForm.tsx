"use client";
import { useActionState } from "react";
import { setEmailSettings } from "./actions";
import { FormMessage } from "@/app/components/FormMessage";
import { SubmitButton } from "@/app/components/SubmitButton";

/** The member's email switches: new class guides; replies, quotes and mentions; progress reminders. */
/** `blocked`: the address bounces, so the switches stay off until an admin changes it. */
export function ClassEmailsForm({ classes, replies, reminders, blocked = false }: { classes: boolean; replies: boolean; reminders: boolean; blocked?: boolean }) {
  const [state, action] = useActionState(setEmailSettings, undefined);
  return (
    <form action={action}>
      <h2>Emails</h2>
      <FormMessage state={state} />
      <fieldset disabled={blocked} className="plain">
      <label className="check">
        <input type="checkbox" name="email_new_classes" defaultChecked={classes} />
        Email me when a new class guide is posted
      </label>
      <label className="check">
        <input type="checkbox" name="email_replies" defaultChecked={replies} />
        Email me when someone replies to me, quotes me or mentions me
      </label>
      <label className="check">
        <input type="checkbox" name="email_reminders" defaultChecked={reminders} />
        Remind me of classes and homework I have left (twice a week, only when I haven&apos;t signed in for a few days)
      </label>
      </fieldset>
      <p className="hint">Replies always show under Notifications in the portal. Password-reset and confirmation emails always come.</p>
      {!blocked && <SubmitButton pendingText="Saving…">Save email settings</SubmitButton>}
    </form>
  );
}
