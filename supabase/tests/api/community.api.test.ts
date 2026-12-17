import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, managementAvailable, removeUserFiles, type TestUser } from "../helpers/management";

/**
 * Społeczność przez bezpośrednie API (PostgREST + Storage) z kluczem publicznym, bez UI.
 * Sprawdza, że zabezpieczenia działają na prawdziwym projekcie, nie tylko w interfejsie.
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "comm";
const BUCKET = "post-media";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

async function login(tag: string) {
  const account = await createTestUser(tag);
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
  return { client, id: data.user.id, account };
}

// Najmniejszy poprawny plik WebP (1×1 px).
const WEBP = Uint8Array.from(
  atob("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA"),
  (c) => c.charCodeAt(0),
);

describe.skipIf(!enabled)("Supabase API: community security", () => {
  let alice: Awaited<ReturnType<typeof login>>;
  let bob: Awaited<ReturnType<typeof login>>;
  const anon = enabled ? mk() : (null as unknown as SupabaseClient);
  let publicPost = "";
  let draft = "";

  beforeAll(async () => {
    alice = await login(TAG);
    bob = await login(TAG);
  });

  afterAll(async () => {
    const accounts: TestUser[] = [alice?.account, bob?.account].filter(Boolean);
    for (const a of accounts) await removeUserFiles(a, BUCKET);
    await alice?.client.auth.signOut();
    await bob?.client.auth.signOut();
    await deleteTestUsers(TAG);
  });

  it("author publishes; everyone reads; others cannot edit or delete", async () => {
    const { data, error } = await alice.client
      .from("posts")
      .insert({ body: "Test API: pierwszy lot", category: "flight", published_at: new Date().toISOString() })
      .select("id, author_id")
      .single();
    expect(error).toBeNull();
    expect(data?.author_id).toBe(alice.id);
    publicPost = data!.id;

    const read = await anon.from("posts").select("id").eq("id", publicPost);
    expect(read.data).toHaveLength(1);

    const upd = await bob.client.from("posts").update({ body: "hacked" }).eq("id", publicPost).select();
    expect(upd.data ?? []).toHaveLength(0);
    const del = await bob.client.from("posts").delete().eq("id", publicPost).select();
    expect(del.data ?? []).toHaveLength(0);
    const spoof = await bob.client.from("posts").insert({ body: "as alice", author_id: alice.id, published_at: new Date().toISOString() });
    expect(spoof.error?.code).toBe("42501");
    const counters = await alice.client.from("posts").update({ reaction_count: 999 } as never).eq("id", publicPost);
    expect(counters.error?.code).toBe("42501");
  });

  it("drafts are private; media only into own draft folder", async () => {
    const { data } = await alice.client.from("posts").insert({ body: "Szkic z plikiem", category: "build" }).select("id").single();
    draft = data!.id;
    expect((await anon.from("posts").select("id").eq("id", draft)).data).toHaveLength(0);
    expect((await bob.client.from("posts").select("id").eq("id", draft)).data).toHaveLength(0);

    const own = await alice.client.storage.from(BUCKET).upload(`${alice.id}/${draft}/0.webp`, WEBP, { contentType: "image/webp" });
    expect(own.error).toBeNull();
    const intoOther = await bob.client.storage.from(BUCKET).upload(`${alice.id}/${draft}/x.webp`, WEBP, { contentType: "image/webp" });
    expect(intoOther.error).not.toBeNull();
    const bobsFolder = await bob.client.storage.from(BUCKET).upload(`${bob.id}/${draft}/x.webp`, WEBP, { contentType: "image/webp" });
    expect(bobsFolder.error).not.toBeNull();
    const intoPublished = await alice.client.storage.from(BUCKET).upload(`${alice.id}/${publicPost}/x.webp`, WEBP, { contentType: "image/webp" });
    expect(intoPublished.error).not.toBeNull();
    const wrongType = await alice.client.storage
      .from(BUCKET)
      .upload(`${alice.id}/${draft}/x.html`, new TextEncoder().encode("<script>alert(1)</script>"), { contentType: "text/html" });
    expect(wrongType.error).not.toBeNull();

    const fake = await alice.client.from("post_media").insert({ post_id: draft, kind: "image", path: `${alice.id}/${draft}/missing.webp` });
    expect(fake.error).not.toBeNull();
    const attach = await alice.client.from("post_media").insert({ post_id: draft, kind: "image", path: `${alice.id}/${draft}/0.webp`, position: 0 });
    expect(attach.error).toBeNull();
    const pub = await alice.client.from("posts").update({ published_at: new Date().toISOString() }).eq("id", draft).select("id");
    expect(pub.data).toHaveLength(1);

    const media = await anon.from("post_media").select("path").eq("post_id", draft);
    expect(media.data).toHaveLength(1);
    const file = await fetch(`${url}/storage/v1/object/public/${BUCKET}/${alice.id}/${draft}/0.webp`);
    expect(file.status).toBe(200);
  });

  it("comments, reactions, follows notify the author; counters are maintained", async () => {
    expect((await bob.client.from("comments").insert({ post_id: publicPost, body: "Super!" })).error).toBeNull();
    expect((await bob.client.from("reactions").insert({ post_id: publicPost, kind: "fire" })).error).toBeNull();
    expect((await bob.client.from("reactions").insert({ post_id: publicPost, kind: "like" })).error?.code).toBe("23505");
    expect((await bob.client.from("follows").insert({ followee_id: alice.id })).error).toBeNull();

    const post = await anon.from("posts").select("comment_count, reaction_count").eq("id", publicPost).single();
    expect(post.data).toEqual({ comment_count: 1, reaction_count: 1 });

    const mine = await alice.client.from("notifications").select("type").order("id");
    expect(mine.data?.map((n) => n.type).sort()).toEqual(["comment", "follow", "reaction"]);
    expect((await bob.client.from("notifications").select("id").eq("recipient_id", alice.id)).data).toHaveLength(0);
    expect((await bob.client.from("notifications").insert({ recipient_id: alice.id, type: "follow" } as never)).error?.code).toBe("42501");
  });

  it("bookmarks and reports are private; moderation RPC needs staff", async () => {
    expect((await bob.client.from("bookmarks").insert({ post_id: publicPost })).error).toBeNull();
    expect((await alice.client.from("bookmarks").select("id")).data).toHaveLength(0);
    expect((await anon.from("bookmarks").select("id")).error).not.toBeNull();

    expect((await bob.client.from("reports").insert({ target_type: "post", post_id: publicPost, reason: "spam" })).error).toBeNull();
    expect((await alice.client.from("reports").select("id")).data).toHaveLength(0);
    expect((await bob.client.from("reports").update({ status: "resolved" }).eq("post_id", publicPost)).error).not.toBeNull();

    const hide = await alice.client.rpc("mod_set_post_hidden", { p_post: publicPost, p_hidden: true, p_reason: "x" });
    expect(hide.error?.code).toBe("42501");
  });

  it("author deletes post with files", async () => {
    const files = await alice.client.storage.from(BUCKET).list(`${alice.id}/${draft}`);
    expect(files.data?.length).toBe(1);
    const removed = await alice.client.storage.from(BUCKET).remove([`${alice.id}/${draft}/0.webp`]);
    expect(removed.error).toBeNull();
    const del = await alice.client.from("posts").delete().in("id", [draft, publicPost]).select("id");
    expect(del.data).toHaveLength(2);
    expect((await anon.from("comments").select("id").eq("post_id", publicPost)).data).toHaveLength(0);
  });
});
