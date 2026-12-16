#!/usr/bin/env node
/**
 * Uruchamia testy pgTAP (supabase/tests/database) na prawdziwym projekcie Supabase przez Management API.
 * Bezpieczne dla danych: każdy plik działa w jednej transakcji zakończonej CELOWYM wyjątkiem,
 * który niesie wynik TAP — Postgres zawsze wycofuje wszystkie zmiany (także testowych użytkowników).
 *
 *   SUPABASE_ACCESS_TOKEN=<token> SUPABASE_PROJECT_REF=<ref> node scripts/test-db-remote.mjs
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

const MARK = "__TAP_RESULT__";

async function run(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  return { ok: res.ok, status: res.status, body: await res.text() };
}

/** Każde zapytanie testowe `select ...` na początku linii trafia do tabeli wyników. */
function instrument(source) {
  return source
    .split("\n")
    .filter((l) => !/^\s*(begin|rollback|commit);\s*$/i.test(l))
    .map((l) => (/^select /i.test(l) ? l.replace(/^select /i, "insert into private.__tap(line) select ") : l))
    .join("\n");
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "../supabase/tests/database");
const files = (await readdir(dir)).filter((f) => f.endsWith(".test.sql")).sort();
let failed = 0;

for (const file of files) {
  const body = instrument(await readFile(join(dir, file), "utf8"));
  const sql = [
    "begin;",
    "create table private.__tap (n bigint generated always as identity, line text);",
    "grant insert on private.__tap to anon, authenticated, service_role;",
    body,
    "reset role;",
    `do $tap$ declare r text; begin select string_agg(line, E'\\n' order by n) into r from private.__tap; raise exception '${MARK}%', r; end $tap$;`,
  ].join("\n");

  const res = await run(sql);
  const text = res.body.replace(/\\n/g, "\n");
  const start = text.indexOf(MARK);
  if (start < 0) {
    failed++;
    console.log(`not ok - ${file}: unexpected response (HTTP ${res.status})\n${res.body.slice(0, 800)}`);
    continue;
  }
  const tap = text.slice(start + MARK.length).split(/"\s*[,}]/)[0];
  const notOk = tap.split("\n").filter((l) => l.startsWith("not ok"));
  const planned = tap.match(/^1\.\.(\d+)/m)?.[1];
  const passed = tap.split("\n").filter((l) => /^ok \d+/.test(l)).length;
  console.log(`${notOk.length ? "FAIL" : "PASS"} ${file}: ${passed}/${planned ?? "?"} ok`);
  if (notOk.length || String(passed) !== planned) {
    failed++;
    console.log(tap);
  }
}

console.log(failed ? `\n${failed} file(s) failed` : "\nAll remote pgTAP tests passed (changes rolled back).");
process.exit(failed ? 1 : 0);
