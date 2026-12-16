#!/usr/bin/env node
/**
 * Wgrywa brakujące migracje z supabase/migrations do projektu Supabase przez Management API.
 * Historia w supabase_migrations.schema_migrations (zgodna z Supabase CLI).
 * Każda migracja w jednej transakcji: błąd = brak częściowych zmian.
 *
 *   SUPABASE_ACCESS_TOKEN=<token sbp_...> SUPABASE_PROJECT_REF=<ref> node scripts/db-migrate.mjs [--dry-run]
 */
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
const dryRun = process.argv.includes("--dry-run");
if (!ref || !token) {
  console.error("Missing env: SUPABASE_PROJECT_REF, SUPABASE_ACCESS_TOKEN");
  process.exit(2);
}

async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body}`);
  return JSON.parse(body);
}

/** Literał tekstowy SQL w cudzysłowie dolarowym z unikalnym znacznikiem. */
function dollarQuote(text) {
  let tag = "mig";
  while (text.includes("$" + tag + "$")) tag += "x";
  const fence = "$" + tag + "$";
  return fence + text + fence;
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "../supabase/migrations");
const files = (await readdir(dir)).filter((f) => /^\d{14}_.+\.sql$/.test(f)).sort();

await query(
  "create schema if not exists supabase_migrations;" +
    "create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);",
);
const applied = new Set((await query("select version from supabase_migrations.schema_migrations")).map((r) => r.version));
const pending = files.filter((f) => !applied.has(f.slice(0, 14)));

if (!pending.length) {
  console.log("Database is up to date.");
  process.exit(0);
}

for (const file of pending) {
  const version = file.slice(0, 14);
  const name = file.slice(15, -4).replace(/'/g, "''");
  const sql = await readFile(join(dir, file), "utf8");
  if (dryRun) {
    console.log(`would apply: ${file}`);
    continue;
  }
  process.stdout.write(`apply: ${file} ... `);
  await query(
    `begin;\n${sql}\n;\ninsert into supabase_migrations.schema_migrations (version, name, statements) ` +
      `values ('${version}', '${name}', array[${dollarQuote(sql)}]);\ncommit;`,
  );
  console.log("ok");
}
