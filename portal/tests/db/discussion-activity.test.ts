import { describe, expect, it } from "vitest";
import { adminClient, createMember } from "../helpers/members";

type Client = Awaited<ReturnType<typeof createMember>>["client"];

async function newThread(client: Client, title = "A question") {
  const { data, error } = await client.from("threads").insert({ title, body_md: "How do I…?" }).select("id").single();
  if (error) throw error;
  return data.id as number;
}
async function reply(client: Client, threadId: number, body = "Like this.", replyTo: number | null = null) {
  const { data, error } = await client.from("posts").insert({ thread_id: threadId, body_md: body, reply_to: replyTo, quoted: replyTo !== null }).select("id").single();
  if (error) throw error;
  return data.id as number;
}
async function activity(client: Client, threadId: number) {
  const { data, error } = await client.rpc("thread_activity");
  if (error) throw error;
  return (data as Array<{ thread_id: number; unread_count: number; is_new: boolean }>).find((r) => r.thread_id === threadId);
}

describe("discussion activity (29 Nov 2026)", () => {
  it("counts replies since my last visit, not my own, and a new thread from someone else is new", async () => {
    const asker = await createMember();
    const helper = await createMember();
    const t = await newThread(asker.client);
    expect(await activity(helper.client, t)).toMatchObject({ unread_count: 0, is_new: true });
    expect(await activity(asker.client, t)).toMatchObject({ unread_count: 0, is_new: false });

    await reply(helper.client, t);
    await reply(helper.client, t);
    expect((await activity(asker.client, t))?.unread_count).toBe(2);
    expect((await activity(helper.client, t))?.unread_count).toBe(0);

    expect((await asker.client.rpc("mark_thread_read", { p_thread: t })).error).toBeNull();
    expect((await activity(asker.client, t))?.unread_count).toBe(0);
    await reply(helper.client, t, "One more");
    expect((await activity(asker.client, t))?.unread_count).toBe(1);

    expect((await helper.client.rpc("mark_thread_read", { p_thread: t })).error).toBeNull();
    expect((await activity(helper.client, t))?.is_new).toBe(false);
  });

  it("activity from before a member's reads_since counts as read (no flood of 'new' on day one)", async () => {
    const old = await createMember();
    const t = await newThread(old.client);
    await reply(old.client, t);
    const late = await createMember();
    expect(await activity(late.client, t)).toMatchObject({ unread_count: 0, is_new: false });
  });

  it("a member's read markers are private", async () => {
    const a = await createMember();
    const b = await createMember();
    const t = await newThread(a.client);
    await a.client.rpc("mark_thread_read", { p_thread: t });
    const { data } = await b.client.from("thread_reads").select("user_id");
    expect((data ?? []).some((r) => r.user_id === a.id)).toBe(false);
  });

  it("a reply notifies the thread's author; quoting notifies the quoted author; never yourself; one notice each", async () => {
    const asker = await createMember();
    const helper = await createMember();
    const third = await createMember();
    const t = await newThread(asker.client);
    const helperPost = await reply(helper.client, t);
    await reply(asker.client, t, "Thanks!"); // own thread: no notice to yourself
    await reply(third.client, t, "Agree", helperPost);

    const notices = async (m: Awaited<ReturnType<typeof createMember>>) =>
      ((await m.client.from("notifications").select("kind, thread_id, actor_id, read_at").eq("thread_id", t)).data ?? []);
    const forAsker = await notices(asker);
    expect(forAsker.map((n) => n.kind).sort()).toEqual(["reply", "reply"]);
    expect(forAsker.every((n) => n.actor_id !== asker.id)).toBe(true);
    const forHelper = await notices(helper);
    expect(forHelper.map((n) => n.kind)).toEqual(["quote"]);
    expect(await notices(third)).toEqual([]);

    // quoting the thread author's own reply gives them one notice, as a quote
    const askerPost = await reply(asker.client, t, "Here's what I tried");
    await reply(helper.client, t, "Try this instead", askerPost);
    const latest = (await asker.client.from("notifications").select("kind").eq("thread_id", t).order("id", { ascending: false }).limit(1)).data;
    expect(latest?.[0].kind).toBe("quote");
    expect((await notices(asker)).length).toBe(3);
  });

  it("notifications are private, and only their read time can be changed", async () => {
    const asker = await createMember();
    const helper = await createMember();
    const t = await newThread(asker.client);
    await reply(helper.client, t);
    expect(((await helper.client.from("notifications").select("id").eq("thread_id", t)).data ?? []).length).toBe(0);
    const { data: mine } = await asker.client.from("notifications").select("id").eq("thread_id", t).single();
    expect((await asker.client.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", mine!.id)).error).toBeNull();
    expect((await asker.client.from("notifications").update({ kind: "quote" }).eq("id", mine!.id)).error).not.toBeNull();
    expect((await helper.client.from("notifications").insert({ user_id: asker.id, kind: "reply", thread_id: t })).error).not.toBeNull();
  });

  it("the asker or an admin can mark one reply as the answer; nobody else; it clears if the reply is deleted", async () => {
    const asker = await createMember();
    const helper = await createMember();
    const other = await createMember();
    const admin = await createMember({ role: "admin" });
    const t = await newThread(asker.client);
    const answer = await reply(helper.client, t);
    const elsewhere = await reply(helper.client, await newThread(other.client));

    expect((await other.client.rpc("set_thread_answer", { p_thread: t, p_post: answer })).error).not.toBeNull();
    expect((await asker.client.rpc("set_thread_answer", { p_thread: t, p_post: elsewhere })).error).not.toBeNull();
    expect((await asker.client.rpc("set_thread_answer", { p_thread: t, p_post: answer })).error).toBeNull();
    const read = async () => (await adminClient().from("threads").select("answer_post_id, edited_at").eq("id", t).single()).data;
    expect(await read()).toMatchObject({ answer_post_id: answer, edited_at: null });
    expect((await admin.client.rpc("set_thread_answer", { p_thread: t, p_post: null })).error).toBeNull();
    expect((await read())?.answer_post_id).toBeNull();
    expect((await asker.client.from("threads").update({ answer_post_id: answer }).eq("id", t)).error).not.toBeNull();

    await asker.client.rpc("set_thread_answer", { p_thread: t, p_post: answer });
    await helper.client.from("posts").delete().eq("id", answer);
    expect((await read())?.answer_post_id).toBeNull();
  });

  it("each member can turn reply emails off", async () => {
    const m = await createMember();
    expect((await m.client.from("profiles").update({ email_replies: false }).eq("id", m.id)).error).toBeNull();
    expect((await adminClient().from("profiles").select("email_replies").eq("id", m.id).single()).data?.email_replies).toBe(false);
  });
});
