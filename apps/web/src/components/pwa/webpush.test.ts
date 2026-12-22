import { describe, expect, it } from "vitest";
import { RANKS } from "@fpv/core";
import en from "../../../messages/en.json";
import pl from "../../../messages/pl.json";
import { buildMessage, RANK_NAMES } from "../../../../../supabase/functions/push/messages";
import { encryptPayload, fromB64url, toB64url, vapidAuthorization } from "../../../../../supabase/functions/push/webpush";

const jwk = (pub: string, d?: string) => {
  const p = fromB64url(pub);
  return { kty: "EC", crv: "P-256", x: toB64url(p.slice(1, 33)), y: toB64url(p.slice(33, 65)), ...(d ? { d } : {}) };
};

describe("web push encryption", () => {
  it("matches the RFC 8291 test vector", async () => {
    const curve = { name: "ECDH", namedCurve: "P-256" };
    const pub = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    const keys = {
      publicKey: await crypto.subtle.importKey("jwk", jwk(pub), curve, true, []),
      privateKey: await crypto.subtle.importKey("jwk", jwk(pub, "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), curve, true, ["deriveBits"]),
    };
    const out = await encryptPayload(
      "When I grow up, I want to be a watermelon",
      {
        p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
        auth: "BTBZMqHH6r4Tts7J_aSIgg",
      },
      { salt: fromB64url("DGv6ra1nlYgDCS1FRnbzlw"), keys },
    );
    expect(toB64url(out)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("signs a VAPID token for the push server origin", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const publicKey = toB64url(await crypto.subtle.exportKey("raw", pair.publicKey));
    const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", { publicKey, privateKey: d!, subject: "https://example.com" }, 0);
    const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
    expect(k).toBe(publicKey);
    const [h, p, s] = token!.split(".");
    expect(JSON.parse(new TextDecoder().decode(fromB64url(p!)))).toEqual({ aud: "https://fcm.googleapis.com", exp: 43200, sub: "https://example.com" });
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, fromB64url(s!), new TextEncoder().encode(`${h}.${p}`));
    expect(ok).toBe(true);
  });
});

describe("push messages", () => {
  it("uses the device language and skips unsupported types", () => {
    const d = { type: "reply", actor: "Ola", snippet: "Super!", path: "/community/post/1" };
    expect(buildMessage(d, "pl")).toEqual({ title: "Ola odpowiedział(a) na Twój komentarz", body: "Super!", url: "/pl/community/post/1" });
    expect(buildMessage({ ...d, actor: null }, "en")?.title).toBe("Someone replied to your comment");
    expect(buildMessage({ ...d, type: "reaction" }, "pl")).toBeNull();
  });
});

describe("new user on the owner's phone", () => {
  it("shows the nick and opens the profile", () => {
    expect(buildMessage({ type: "new_user", actor: "Ola", snippet: null, path: "/u/ola" }, "pl")).toEqual({ title: "Nowy użytkownik: Ola", body: "Zajrzyj na profil i przywitaj się.", url: "/pl/u/ola" });
  });
});

describe("private message on the phone", () => {
  it("names the sender without the text", () => {
    expect(buildMessage({ type: "message", actor: "Ola", snippet: null, path: "/messages/ola" }, "pl")).toEqual({ title: "Ola: nowa wiadomość prywatna", body: "Dotknij, aby przeczytać.", url: "/pl/messages/ola" });
  });
});

describe("mention on the phone", () => {
  it("says who and where, with the text", () => {
    const d = { actor: "Ola", snippet: "Hej @riqos", path: "/community/post/1" };
    expect(buildMessage({ type: "mention", ...d }, "pl")).toEqual({ title: "Ola oznaczył(a) Cię w poście", body: "Hej @riqos", url: "/pl/community/post/1" });
    expect(buildMessage({ type: "mentionComment", ...d }, "en")?.title).toBe("Ola mentioned you in a comment");
  });
});

describe("rank promotion on the phone", () => {
  it("uses the same rank names as the app", () => {
    for (const [l, m] of [["pl", pl], ["en", en]] as const) expect(RANK_NAMES[l]).toEqual(RANKS.map((r) => m.ranks.names[r.key]));
  });
  it("names the new rank and opens the ranks page", () => {
    expect(buildMessage({ type: "rank", actor: null, snippet: "rank_2", path: "/ranks" }, "pl")).toMatchObject({ title: "Awans! Twoja nowa ranga: Kapral", url: "/pl/ranks" });
  });
});
