/**
 * Web Push bez bibliotek, na WebCrypto (Deno i Node):
 *  - szyfrowanie treści aes128gcm (RFC 8291 + RFC 8188),
 *  - podpis VAPID ES256 (RFC 8292).
 * Zgodność z wektorem testowym z RFC 8291 sprawdza packages/core/src/push/webpush.test.ts.
 */
type Bytes = Uint8Array<ArrayBuffer>;

const enc = new TextEncoder();

export function fromB64url(s: string): Bytes {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toB64url(b: Uint8Array | ArrayBuffer): string {
  let bin = "";
  for (const x of b instanceof Uint8Array ? b : new Uint8Array(b)) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

/** Szyfruje treść dla jednej subskrypcji. `test` ustala klucze i sól (tylko dla wektora z RFC). */
export async function encryptPayload(
  payload: string,
  sub: { p256dh: string; auth: string },
  test?: { salt: Bytes; keys: CryptoKeyPair },
): Promise<Bytes> {
  const curve = { name: "ECDH", namedCurve: "P-256" } as const;
  const receiver = fromB64url(sub.p256dh);
  const keys = test?.keys ?? ((await crypto.subtle.generateKey(curve, true, ["deriveBits"])) as CryptoKeyPair);
  const salt = test?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const sender = new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey));
  const receiverKey = await crypto.subtle.importKey("raw", receiver, curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: receiverKey }, keys.privateKey, 256));

  const ikm = await hkdf(fromB64url(sub.auth), shared, concat(enc.encode("WebPush: info\0"), receiver, sender), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0") as Bytes, 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0") as Bytes, 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // 0x02: ostatni (jedyny) rekord.
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(enc.encode(payload), new Uint8Array([2])));
  // Nagłówek: sól (16) | rozmiar rekordu 4096 (4) | długość klucza (1) | klucz nadawcy (65).
  return concat(salt, new Uint8Array([0, 0, 16, 0, sender.length]), sender, new Uint8Array(body));
}

export type Vapid = { publicKey: string; privateKey: string; subject: string };

/** Nagłówek Authorization VAPID dla serwera push (ważny 12 h). */
export async function vapidAuthorization(endpoint: string, vapid: Vapid, now = Date.now()): Promise<string> {
  const pub = fromB64url(vapid.publicKey);
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: toB64url(pub.slice(1, 33)), y: toB64url(pub.slice(33, 65)), d: vapid.privateKey },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const part = (o: object) => toB64url(enc.encode(JSON.stringify(o)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: vapid.subject,
  })}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${toB64url(sig)}, k=${vapid.publicKey}`;
}

/** Wysyła jedno powiadomienie; zwraca kod HTTP serwera push. */
export async function sendPush(
  sub: { endpoint: string; p256dh: string; auth: string },
  payload: string,
  vapid: Vapid,
): Promise<number> {
  const res = await fetch(sub.endpoint, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, vapid),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "high",
    },
    body: await encryptPayload(payload, sub),
    signal: AbortSignal.timeout(8000),
  });
  await res.body?.cancel();
  return res.status;
}
