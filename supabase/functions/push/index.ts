/**
 * Edge Function `push`: wysyła powiadomienia na telefon. Wywołuje ją wyłącznie baza (pg_net) z sekretem
 * w nagłówku x-push-secret. Klucz service_role zostaje na serwerze i służy tylko dwóm funkcjom RPC:
 * push_payload i push_forget. Wdrożenie: scripts/push-setup.mjs.
 */
import { buildMessage, type PushData } from "./messages.ts";
import { sendPush } from "./webpush.ts";

type Subscription = { id: string; endpoint: string; p256dh: string; auth: string; locale: string };

const env = (name: string) => {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`missing ${name}`);
  return v;
};

async function sameSecret(a: string, b: string): Promise<boolean> {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function rpc(name: string, args: object): Promise<unknown> {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST" || !(await sameSecret(req.headers.get("x-push-secret") ?? "", env("PUSH_HOOK_SECRET")))) {
    return new Response("forbidden", { status: 403 });
  }
  const { notification = null, test_user = null } = await req.json().catch(() => ({}));
  if (!notification && !test_user) return new Response("bad request", { status: 400 });

  const data = (await rpc("push_payload", { p_notification: notification, p_test_user: test_user })) as
    | (PushData & { subscriptions: Subscription[] })
    | null;
  if (!data) return Response.json({ sent: 0 });

  const vapid = { publicKey: env("VAPID_PUBLIC_KEY"), privateKey: env("VAPID_PRIVATE_KEY"), subject: env("VAPID_SUBJECT") };
  const statuses = await Promise.all(
    data.subscriptions.map(async (s) => {
      const message = buildMessage(data, s.locale);
      if (!message) return 0;
      try {
        return await sendPush(s, JSON.stringify({ ...message, tag: `n-${notification ?? "test"}` }), vapid);
      } catch (e) {
        console.error("push failed", new URL(s.endpoint).host, e instanceof Error ? e.message : e);
        return 0;
      }
    }),
  );
  // 404/410: urządzenie wyłączyło powiadomienia albo odinstalowało aplikację.
  const gone = data.subscriptions.filter((_, i) => statuses[i] === 404 || statuses[i] === 410).map((s) => s.id);
  if (gone.length) await rpc("push_forget", { p_ids: gone });
  return Response.json({ sent: statuses.filter((s) => s >= 200 && s < 300).length, gone: gone.length, statuses });
});
