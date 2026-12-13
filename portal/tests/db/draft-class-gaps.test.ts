import { describe, expect, it } from "vitest";
import { adminClient, createClassFixture, createMember } from "../helpers/members";

/**
 * The question thread the database opens when a class is published, and one reply in it (written
 * with the server's key). The class is then put back to draft, which hides the thread.
 */
async function classThreadWithReply(classId: number) {
  const admin = adminClient();
  await admin.from("classes").update({ status: "published" }).eq("id", classId);
  const { data: thread } = await admin.from("threads").select("id").eq("class_id", classId).eq("is_class_thread", true).single();
  const author = await createMember({ role: "admin" });
  const { data: post, error } = await admin.from("posts").insert({ thread_id: thread!.id, author_id: author.id, body_md: "Admin note" }).select("id").single();
  if (error) throw error;
  await admin.from("classes").update({ status: "draft" }).eq("id", classId);
  return { threadId: thread!.id as number, postId: post!.id as number };
}

describe("draft classes and old functions (13 Dec 2026)", () => {
  it("students can't read or add reactions in a draft class's question thread", async () => {
    const draft = await createClassFixture({ status: "draft" });
    const { threadId, postId } = await classThreadWithReply(draft.classId);
    const student = await createMember();
    const admin = await createMember({ role: "admin" });
    expect((await admin.client.from("reactions").insert({ post_id: postId, emoji: "👍" })).error).toBeNull();

    expect((await student.client.from("reactions").insert({ post_id: postId, emoji: "💡" })).error).not.toBeNull();
    expect((await student.client.from("reactions").insert({ thread_id: threadId, emoji: "💡" })).error).not.toBeNull();
    const { data: seen } = await student.client.from("reactions").select("id").eq("post_id", postId);
    expect(seen).toEqual([]);

    // once the class is published, both work
    await adminClient().from("classes").update({ status: "published" }).eq("id", draft.classId);
    expect((await student.client.from("reactions").insert({ post_id: postId, emoji: "💡" })).error).toBeNull();
    expect((await student.client.from("reactions").select("id").eq("post_id", postId)).data).toHaveLength(2);
  });

  it("homework can be ticked only once its class is published", async () => {
    const draft = await createClassFixture({ status: "draft", homework: [{}] });
    const student = await createMember();
    const tick = () => student.client.from("homework_status").insert({ user_id: student.id, homework_id: draft.homeworkIds[0] });
    expect((await tick()).error).not.toBeNull();
    await adminClient().from("classes").update({ status: "published" }).eq("id", draft.classId);
    expect((await tick()).error).toBeNull();
  });

  it("post_in_thread() says nothing about draft threads or to removed members", async () => {
    const draft = await createClassFixture({ status: "draft" });
    const { threadId, postId } = await classThreadWithReply(draft.classId);
    const student = await createMember();
    const admin = await createMember({ role: "admin" });
    expect((await student.client.rpc("post_in_thread", { p_post: postId, p_thread: threadId })).data).toBe(false);
    expect((await admin.client.rpc("post_in_thread", { p_post: postId, p_thread: threadId })).data).toBe(true);

    await adminClient().from("classes").update({ status: "published" }).eq("id", draft.classId);
    expect((await student.client.rpc("post_in_thread", { p_post: postId, p_thread: threadId })).data).toBe(true);
    const removed = await createMember({ status: "removed" });
    expect((await removed.client.rpc("post_in_thread", { p_post: postId, p_thread: threadId })).data).toBe(false);
  });
});
