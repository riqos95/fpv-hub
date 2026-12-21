#!/usr/bin/env node
/**
 * Powiadomienia na telefon: wdraża Edge Function `push` i (tylko za pierwszym razem) tworzy klucze.
 * Klucz prywatny VAPID i sekret wywołania trafiają wyłącznie do sekretów funkcji i Vault w Supabase;
 * skrypt ich nie wypisuje ani nie zapisuje na dysku. Klucz publiczny zapisuje w packages/core/src/push-key.ts.
 *
 *   bash scripts/with-supabase-env.sh node scripts/push-setup.mjs            # wdrożenie (i klucze, jeśli ich brak)
 *   bash scripts/with-supabase-env.sh node scripts/push-setup.mjs --rotate   # nowe klucze: wszyscy muszą włączyć powiadomienia ponownie
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) {
  console.error("Missing env: SUPABASE_PROJECT_REF, SUPABASE_ACCESS_TOKEN");
  process.exit(2);
}
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SUBJECT = "https://fpv-hub-woad.vercel.app";

async function api(path, init = {}) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}
const b64url = (b) => Buffer.from(b).toString("base64url");

const names = new Set((await api("/secrets")).map((s) => s.name));
const needed = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "PUSH_HOOK_SECRET"];
if (process.argv.includes("--rotate") || !needed.every((n) => names.has(n))) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64url(await crypto.subtle.exportKey("raw", pair.publicKey));
  const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const hook = b64url(crypto.getRandomValues(new Uint8Array(32)));
  await api("/secrets", {
    method: "POST",
    body: JSON.stringify([
      { name: "VAPID_PUBLIC_KEY", value: publicKey },
      { name: "VAPID_PRIVATE_KEY", value: d },
      { name: "VAPID_SUBJECT", value: SUBJECT },
      { name: "PUSH_HOOK_SECRET", value: hook },
    ]),
  });
  await api("/database/query", {
    method: "POST",
    body: JSON.stringify({
      query: `begin;
        delete from vault.secrets where name in ('push_function_url', 'push_hook_secret');
        select vault.create_secret('https://${ref}.supabase.co/functions/v1/push', 'push_function_url');
        select vault.create_secret('${hook}', 'push_hook_secret');
        commit;`,
    }),
  });
  await writeFile(
    join(ROOT, "packages/core/src/push-key.ts"),
    `/** Publiczny klucz VAPID (powiadomienia na telefon). Jawny z założenia; ustawia go scripts/push-setup.mjs. */\nexport const VAPID_PUBLIC_KEY =\n  "${publicKey}";\n`,
  );
  console.log("keys: created");
} else {
  console.log("keys: already set");
}

const dir = join(ROOT, "supabase/functions/push");
const form = new FormData();
form.append("metadata", JSON.stringify({ name: "push", entrypoint_path: "index.ts", verify_jwt: false }));
for (const f of (await readdir(dir)).filter((x) => x.endsWith(".ts"))) {
  form.append("file", new Blob([await readFile(join(dir, f))], { type: "application/typescript" }), f);
}
const fn = await api("/functions/deploy?slug=push", { method: "POST", body: form });
console.log(`function: deployed, version ${fn.version}`);
