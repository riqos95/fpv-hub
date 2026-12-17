#!/usr/bin/env node
/**
 * Wgrywa dane przykładowe (supabase/seed/*.sql) do projektu Supabase przez Management API.
 * Pliki seed są idempotentne (stałe UUID, on conflict do nothing), więc można je uruchamiać wielokrotnie.
 * Każdy plik w jednej transakcji.
 *
 *   SUPABASE_ACCESS_TOKEN=<token sbp_...> SUPABASE_PROJECT_REF=<ref> node scripts/db-seed.mjs
 */
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) {
  console.error("Missing env: SUPABASE_PROJECT_REF, SUPABASE_ACCESS_TOKEN");
  process.exit(2);
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "../supabase/seed");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
for (const file of files) {
  const sql = await readFile(join(dir, file), "utf8");
  process.stdout.write(`seed: ${file} ... `);
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: `begin;\n${sql}\n;\ncommit;` }),
  });
  if (!res.ok) {
    console.log("FAILED");
    console.error(`HTTP ${res.status}: ${await res.text()}`);
    process.exit(1);
  }
  console.log("ok");
}
