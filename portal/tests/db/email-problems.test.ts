import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createMember } from "../helpers/members";

describe("email problems (4 Dec 2026)", () => {
  it("only the server can read or write them; they go with the member", async () => {
    const m = await createMember();
    const admin = await createMember({ role: "admin" });
    expect((await adminClient().from("email_problems").insert({ user_id: m.id, email: m.email, kind: "bounced", detail: "550 user unknown" })).error).toBeNull();
    for (const client of [m.client, admin.client, anonClient()]) {
      const { data } = await client.from("email_problems").select("user_id");
      expect(data ?? []).toEqual([]);
      expect((await client.from("email_problems").insert({ user_id: m.id, email: "x@y.z", kind: "bounced" })).error).not.toBeNull();
    }
    expect((await adminClient().from("email_problems").insert({ user_id: admin.id, email: "a@b.c", kind: "lost" })).error).not.toBeNull();
    await adminClient().auth.admin.deleteUser(m.id);
    expect(((await adminClient().from("email_problems").select("user_id").eq("user_id", m.id)).data ?? []).length).toBe(0);
  });
});
