import { describe, expect, it } from "vitest";
import { adminClient, createClassFixture, createMember } from "../helpers/members";

describe("draft classes and bounced addresses (13 Dec 2026, second round)", () => {
  it("a homework tick can't be moved to another homework, nor changed on a draft class", async () => {
    const published = await createClassFixture({ homework: [{}] });
    const draft = await createClassFixture({ status: "draft", homework: [{}] });
    const student = await createMember();
    const hw = published.homeworkIds[0];
    expect((await student.client.from("homework_status").insert({ user_id: student.id, homework_id: hw })).error).toBeNull();

    const moved = await student.client.from("homework_status").update({ homework_id: draft.homeworkIds[0] }).eq("user_id", student.id).eq("homework_id", hw).select("homework_id");
    expect(moved.error).not.toBeNull();
    // its own columns still change
    const noted = await student.client.from("homework_status").update({ note: "Done on Sunday" }).eq("user_id", student.id).eq("homework_id", hw).select("homework_id");
    expect(noted.error).toBeNull();
    expect(noted.data).toHaveLength(1);

    // once the class goes back to draft, the tick can't be changed
    await adminClient().from("classes").update({ status: "draft" }).eq("id", published.classId);
    const later = await student.client.from("homework_status").update({ note: "Changed" }).eq("user_id", student.id).eq("homework_id", hw).select("homework_id");
    expect(later.data ?? []).toHaveLength(0);
  });

  it("students don't see ticks on a draft class's homework; admins do", async () => {
    const cls = await createClassFixture({ homework: [{}] });
    const ticker = await createMember();
    expect((await ticker.client.from("homework_status").insert({ user_id: ticker.id, homework_id: cls.homeworkIds[0] })).error).toBeNull();
    await adminClient().from("classes").update({ status: "draft" }).eq("id", cls.classId);
    const classmate = await createMember();
    const admin = await createMember({ role: "admin" });
    const read = (c: typeof admin.client) => c.from("homework_status").select("user_id").eq("homework_id", cls.homeworkIds[0]);
    expect((await read(classmate.client)).data).toEqual([]);
    expect((await read(admin.client)).data).toHaveLength(1);
  });

  it("only admins can link a discussion to a draft class", async () => {
    const draft = await createClassFixture({ status: "draft" });
    const published = await createClassFixture();
    const student = await createMember();
    const admin = await createMember({ role: "admin" });
    const start = (m: typeof student, classId: number) => m.client.from("threads").insert({ title: "About this class", body_md: "Question", class_id: classId });
    expect((await start(student, draft.classId)).error).not.toBeNull();
    expect((await start(student, published.classId)).error).toBeNull();
    expect((await start(admin, draft.classId)).error).toBeNull();
  });

  it("read markers only for discussions that exist", async () => {
    const student = await createMember();
    const { error } = await student.client.from("thread_reads").insert({ user_id: student.id, thread_id: 987654321 });
    expect(error).not.toBeNull();
  });

  it("a member whose address bounced can't turn emails back on, even through the Data API", async () => {
    const m = await createMember();
    await adminClient().from("profiles").update({ email_new_classes: false, email_replies: false, email_reminders: false }).eq("id", m.id);
    await adminClient().from("email_problems").insert({ user_id: m.id, email: m.email.toLowerCase(), kind: "bounced" });
    expect((await m.client.from("profiles").update({ email_replies: true }).eq("id", m.id)).error).not.toBeNull();
    // other changes still work, and so does the server
    expect((await m.client.from("profiles").update({ full_name: "Renamed Member" }).eq("id", m.id)).error).toBeNull();
    expect((await adminClient().from("profiles").update({ email_replies: true }).eq("id", m.id)).error).toBeNull();

    // a spam report (not a bounce) doesn't stop them
    const other = await createMember();
    await adminClient().from("profiles").update({ email_replies: false }).eq("id", other.id);
    await adminClient().from("email_problems").insert({ user_id: other.id, email: other.email.toLowerCase(), kind: "complained" });
    expect((await other.client.from("profiles").update({ email_replies: true }).eq("id", other.id)).error).toBeNull();
  });
});
