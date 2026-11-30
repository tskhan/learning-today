import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createMember } from "../helpers/members";

const later = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

async function recipients(inactiveBefore = later(3), remindedBefore = later(3)) {
  const { data, error } = await adminClient().rpc("reminder_recipients", { inactive_before: inactiveBefore, reminded_before: remindedBefore });
  if (error) throw error;
  return new Set((data as Array<{ id: string }>).map((r) => r.id));
}

describe("progress reminders (1 Dec 2026)", () => {
  it("members switch reminders off and on for themselves, but can't change when they were reminded", async () => {
    const m = await createMember();
    expect((await m.client.from("profiles").update({ email_reminders: false }).eq("id", m.id)).error).toBeNull();
    const { data } = await adminClient().from("profiles").select("email_reminders").eq("id", m.id).single();
    expect(data!.email_reminders).toBe(false);
    expect((await m.client.from("profiles").update({ reminded_at: new Date().toISOString() }).eq("id", m.id)).error).not.toBeNull();
  });

  it("lists active students who want reminders, haven't signed in since the cut-off and weren't just reminded", async () => {
    const keen = await createMember();
    const off = await createMember();
    const removed = await createMember({ status: "removed" });
    const admin = await createMember({ role: "admin" });
    const reminded = await createMember();
    await adminClient().from("profiles").update({ email_reminders: false }).eq("id", off.id);
    await adminClient().from("profiles").update({ reminded_at: later(1) }).eq("id", reminded.id);

    const due = await recipients(later(3), later(0.5));
    expect(due.has(keen.id)).toBe(true);
    expect(due.has(off.id)).toBe(false);
    expect(due.has(removed.id)).toBe(false);
    expect(due.has(admin.id)).toBe(false);
    expect(due.has(reminded.id)).toBe(false);
    // Signed in just now: not inactive yet.
    expect((await recipients(later(-1))).has(keen.id)).toBe(false);
  });

  it("only the server can ask who to remind (sign-in times and emails stay private)", async () => {
    const m = await createMember();
    expect((await m.client.rpc("reminder_recipients", { inactive_before: later(3), reminded_before: later(3) })).error).not.toBeNull();
    expect((await anonClient().rpc("reminder_recipients", { inactive_before: later(3), reminded_before: later(3) })).error).not.toBeNull();
  });
});
