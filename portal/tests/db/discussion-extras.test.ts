import { describe, expect, it } from "vitest";
import { adminClient, anonClient, createMember } from "../helpers/members";

type Client = Awaited<ReturnType<typeof createMember>>["client"];
async function newThread(client: Client, extra: Record<string, unknown> = {}) {
  const { data, error } = await client.from("threads").insert({ title: "Topic test", body_md: "Body", ...extra }).select("id, topic").single();
  if (error) throw error;
  return data as { id: number; topic: string };
}

describe("discussion extras (30 Nov 2026)", () => {
  it("a discussion has a topic, General by default, from a fixed list; the author can change it", async () => {
    const m = await createMember();
    expect((await newThread(m.client)).topic).toBe("General");
    const t = await newThread(m.client, { topic: "Homework help" });
    expect(t.topic).toBe("Homework help");
    expect((await newThread(m.client, { topic: "Exam preparation" })).topic).toBe("Exam preparation");
    await expect(newThread(m.client, { topic: "Memes" })).rejects.toBeTruthy();
    expect((await m.client.from("threads").update({ topic: "Tools & setup" }).eq("id", t.id)).error).toBeNull();
  });

  it("members react to posts and discussions with the five emoji, once each, and can take it back", async () => {
    const a = await createMember();
    const b = await createMember();
    const t = await newThread(a.client);
    const { data: p } = await a.client.from("posts").insert({ thread_id: t.id, body_md: "Reply" }).select("id").single();
    expect((await b.client.from("reactions").insert({ post_id: p!.id, emoji: "👍" })).error).toBeNull();
    expect((await b.client.from("reactions").insert({ thread_id: t.id, emoji: "💡" })).error).toBeNull();
    expect((await b.client.from("reactions").insert({ post_id: p!.id, emoji: "👍" })).error).not.toBeNull(); // twice
    expect((await b.client.from("reactions").insert({ post_id: p!.id, emoji: "🔥" })).error).not.toBeNull(); // not in the list
    expect((await b.client.from("reactions").insert({ post_id: p!.id, thread_id: t.id, emoji: "❤️" })).error).not.toBeNull(); // one target
    expect((await b.client.from("reactions").insert({ post_id: p!.id, emoji: "😂", user_id: a.id })).error).not.toBeNull(); // as someone else
    const { data: seen } = await a.client.from("reactions").select("emoji, user_id").eq("post_id", p!.id);
    expect(seen).toEqual([{ emoji: "👍", user_id: b.id }]);
    await a.client.from("reactions").delete().eq("post_id", p!.id); // can't remove someone else's
    expect(((await adminClient().from("reactions").select("id").eq("post_id", p!.id)).data ?? []).length).toBe(1);
    await b.client.from("reactions").delete().eq("post_id", p!.id).eq("emoji", "👍");
    expect(((await adminClient().from("reactions").select("id").eq("post_id", p!.id)).data ?? []).length).toBe(0);
    expect(((await anonClient().from("reactions").select("id")).data ?? []).length).toBe(0);
  });

  it("reactions go when their post is deleted", async () => {
    const a = await createMember();
    const t = await newThread(a.client);
    const { data: p } = await a.client.from("posts").insert({ thread_id: t.id, body_md: "Reply" }).select("id").single();
    await a.client.from("reactions").insert({ post_id: p!.id, emoji: "🙏" });
    await a.client.from("posts").delete().eq("id", p!.id);
    expect(((await adminClient().from("reactions").select("id").eq("post_id", p!.id)).data ?? []).length).toBe(0);
  });

  it("notifications can be mentions (made by the server)", async () => {
    const a = await createMember();
    const b = await createMember();
    const t = await newThread(a.client);
    const { error } = await adminClient().from("notifications").insert({ user_id: b.id, kind: "mention", thread_id: t.id, actor_id: a.id });
    expect(error).toBeNull();
    expect((await a.client.from("notifications").insert({ user_id: b.id, kind: "mention", thread_id: t.id })).error).not.toBeNull();
  });
});
