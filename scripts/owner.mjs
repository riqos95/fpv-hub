#!/usr/bin/env node
/**
 * Nadanie pierwszego ownera / odzyskanie dostępu ownera. Uruchamiać WYŁĄCZNIE lokalnie
 * lub na zaufanym serwerze. Klucz service_role czytany ze zmiennych środowiskowych,
 * nigdy z kodu ani z repozytorium.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=<secret> \
 *   OWNER_USER_ID=<uuid> node scripts/owner.mjs bootstrap
 *
 *   ... node scripts/owner.mjs recover   # przeniesienie roli owner na OWNER_USER_ID
 *
 * Alternatywa bez klucza w terminalu: SQL Editor w panelu Supabase
 *   select public.bootstrap_owner('<uuid>');
 */
import { createClient } from "@supabase/supabase-js";

const [, , command] = process.argv;
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const userId = process.env.OWNER_USER_ID;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

if (!["bootstrap", "recover"].includes(command ?? "")) {
  console.error("Usage: node scripts/owner.mjs <bootstrap|recover>");
  process.exit(2);
}
if (!url || !key || !userId || !UUID.test(userId)) {
  console.error("Missing/invalid env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OWNER_USER_ID (uuid)");
  process.exit(2);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: user, error: userErr } = await admin.auth.admin.getUserById(userId);
if (userErr || !user?.user) {
  console.error(`User ${userId} not found: ${userErr?.message ?? ""}`);
  process.exit(1);
}

const fn = command === "bootstrap" ? "bootstrap_owner" : "recover_owner";
const args = command === "bootstrap" ? { p_user: userId } : { p_new_owner: userId };
const { error } = await admin.rpc(fn, args);
if (error) {
  console.error(`${fn} failed: ${error.message}`);
  process.exit(1);
}
console.log(`OK: ${user.user.email} is now the owner (${fn}). Entry written to admin_audit_log.`);
console.log("Next: log in, enable MFA (Settings → Security), log in again with the code.");
