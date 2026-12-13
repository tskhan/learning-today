import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createClassFixture, createMember } from "../helpers/members";
import { randomUUID } from "node:crypto";

describe("counts, triggers and lookups (13 Dec 2026)", () => {
  it("admin_member_counts() adds up reviews and ticks per member, for the server only", async () => {
    const cls = await createClassFixture({ homework: [{}, {}] });
    const m = await createMember();
    await m.client.from("class_reviews").insert({ user_id: m.id, class_id: cls.classId });
    for (const h of cls.homeworkIds) await m.client.from("homework_status").insert({ user_id: m.id, homework_id: h });
    const { data, error } = await adminClient().rpc("admin_member_counts").eq("user_id", m.id);
    expect(error).toBeNull();
    expect(data).toEqual([{ user_id: m.id, reviewed: 1, done: 2 }]);
    expect((await m.client.rpc("admin_member_counts")).error).not.toBeNull();
    const admin = await createMember({ role: "admin" });
    expect((await admin.client.rpc("admin_member_counts")).error).not.toBeNull();
  });

  it("admin_class_handin_counts() counts ticks per class with homework, for the server only", async () => {
    const withHw = await createClassFixture({ homework: [{}] });
    const without = await createClassFixture();
    const a = await createMember();
    const b = await createMember();
    for (const m of [a, b]) await m.client.from("homework_status").insert({ user_id: m.id, homework_id: withHw.homeworkIds[0] });
    const { data } = await adminClient().rpc("admin_class_handin_counts").in("class_id", [withHw.classId, without.classId]);
    expect(data).toEqual([{ class_id: withHw.classId, done: 2 }]);
    expect((await a.client.rpc("admin_class_handin_counts")).error).not.toBeNull();
  });

  it("thread_activity(ids) answers for just those discussions, like thread_activity()", async () => {
    const author = await createMember();
    const reader = await createMember();
    await adminClient().from("profiles").update({ reads_since: "2000-01-01" }).eq("id", reader.id);
    const ids: number[] = [];
    for (const title of ["One", "Two"]) {
      const { data } = await author.client.from("threads").insert({ title, body_md: "B" }).select("id").single();
      ids.push(data!.id);
    }
    await author.client.from("posts").insert({ thread_id: ids[0], body_md: "A reply" });
    const { data: some, error } = await reader.client.rpc("thread_activity", { p_thread_ids: [ids[0]] });
    expect(error).toBeNull();
    expect(some).toEqual([{ thread_id: ids[0], unread_count: 1, is_new: true }]);
    const { data: all } = await reader.client.rpc("thread_activity");
    expect((all as Array<{ thread_id: number }>).find((r) => r.thread_id === ids[0])).toEqual(some![0]);
    expect((await anonClient().rpc("thread_activity", { p_thread_ids: ids })).error).not.toBeNull();
  });

  it("changing only a message's pictures marks it edited", async () => {
    const m = await createMember();
    const path = `${m.id}/${randomUUID()}.png`;
    const { data: t } = await m.client.from("threads").insert({ title: "Pictures", body_md: "Same words" }).select("id").single();
    const { data: p } = await m.client.from("posts").insert({ thread_id: t!.id, body_md: "Same reply" }).select("id").single();
    await m.client.from("threads").update({ images: [path] }).eq("id", t!.id);
    await m.client.from("posts").update({ images: [path] }).eq("id", p!.id);
    expect((await adminClient().from("threads").select("edited_at").eq("id", t!.id).single()).data!.edited_at).not.toBeNull();
    expect((await adminClient().from("posts").select("edited_at").eq("id", p!.id).single()).data!.edited_at).not.toBeNull();
  });

  it("a class's question thread belongs to the portal, not to the admin who published it", async () => {
    const admin = await createMember({ role: "admin" });
    const cls = await createClassFixture({ status: "draft" });
    await admin.client.from("classes").update({ status: "published" }).eq("id", cls.classId);
    const { data: thread } = await adminClient().from("threads").select("id, author_id").eq("class_id", cls.classId).eq("is_class_thread", true).single();
    expect(thread!.author_id).toBeNull();
    // a student's reply notifies nobody as "the discussion's author"
    const s = await createMember();
    const { data: post } = await s.client.from("posts").insert({ thread_id: thread!.id, body_md: "A question" }).select("id").single();
    const { data: notices } = await adminClient().from("notifications").select("user_id").eq("post_id", post!.id);
    expect(notices).toEqual([]);
    // admins still pin it (through the server) and nobody edits it as its author
    const { data: edited } = await admin.client.from("threads").update({ title: "Changed" }).eq("id", thread!.id).select("id");
    expect(edited ?? []).toEqual([]);
  });

  it("user_emails() and user_id_by_email() find addresses, for the server only", async () => {
    const m = await createMember();
    const { data: emails } = await adminClient().rpc("user_emails", { p_ids: [m.id] });
    expect(emails).toEqual([{ id: m.id, email: m.email }]);
    expect((await adminClient().rpc("user_id_by_email", { p_email: ` ${m.email.toUpperCase()} ` })).data).toBe(m.id);
    expect((await adminClient().rpc("user_id_by_email", { p_email: "nobody@test.dev" })).data).toBeNull();
    expect((await m.client.rpc("user_emails", { p_ids: [m.id] })).error).not.toBeNull();
    expect((await anonClient().rpc("user_id_by_email", { p_email: m.email })).error).not.toBeNull();
  });
});
