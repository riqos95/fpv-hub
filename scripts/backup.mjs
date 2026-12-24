/**
 * Pełna kopia zapasowa danych i plików (Management API + publiczne adresy plików).
 * UWAGA: wynik zawiera e-maile, skróty haseł i prywatne wiadomości. Nigdy nie zapisuj go w repozytorium.
 * Użycie: bash scripts/with-supabase-env.sh node scripts/backup.mjs /nowy/katalog/poza/repo
 * Odtworzenie: baza z tym samym schematem i pustymi tabelami → restore.sql → pliki z files/<bucket>/ do Storage.
 * restore.sql tylko dodaje wiersze: przy konflikcie z istniejącymi danymi przerywa i niczego nie zmienia.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_REF: ref, NEXT_PUBLIC_SUPABASE_URL: url } = process.env;
const out = process.argv[2] && path.resolve(process.argv[2]);
if (!token || !ref || !url || !out) throw new Error("Użycie: bash scripts/with-supabase-env.sh node scripts/backup.mjs <katalog>");
if (out.startsWith(path.resolve(import.meta.dirname, ".."))) throw new Error("Katalog kopii musi być poza repozytorium.");

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`SQL: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

// Pomijamy sesje, tokeny i sekrety (powstają od nowa) oraz dzienną sól statystyk odwiedzin.
const tables = (
  await sql(`select n.nspname || '.' || c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and (n.nspname = 'public' or (n.nspname = 'private' and c.relname not in ('visit_salts', 'visit_seen', 'message_presence'))
      or (n.nspname = 'auth' and c.relname in ('users', 'identities', 'mfa_factors'))) order by 1`)
).map((r) => r.t);

mkdirSync(path.join(out, "files"), { recursive: true, mode: 0o700 });
const counts = {};
let data = "";
for (const t of tables) {
  const [{ rows }] = await sql(`select coalesce(jsonb_agg(to_jsonb(x)), '[]') as rows from ${t} x`);
  counts[t] = rows.length;
  const json = JSON.stringify(rows);
  if (json.includes("$bk$")) throw new Error(`${t}: niedozwolony ciąg w danych`);
  data += `insert into _backup values ('${t}', $bk$${json}$bk$);\n`;
}
const restore = `-- Kopia FPV HUB. Uruchom na bazie z tym samym schematem i pustymi tabelami.
begin;
set local session_replication_role = replica;
create temp table _backup (t text, rows jsonb) on commit drop;
${data}
do $do$
declare b record; cols text;
begin
  for b in select * from _backup loop
    if to_regclass(b.t) is null then raise notice 'pominięto %', b.t; continue; end if;
    select string_agg(quote_ident(attname), ',') into cols from pg_attribute
      where attrelid = to_regclass(b.t) and attnum > 0 and not attisdropped and attgenerated = '';
    execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_recordset(null::%s, $1)', b.t, cols, cols, b.t) using b.rows;
  end loop;
end $do$;
commit;
`;
writeFileSync(path.join(out, "restore.sql"), restore, { mode: 0o600 });

const objects = await sql("select bucket_id, name, (metadata->>'size')::bigint as size, metadata->>'mimetype' as type from storage.objects order by 1, 2");
let bytes = 0;
for (const o of objects) {
  const dest = path.join(out, "files", o.bucket_id, o.name);
  if (!dest.startsWith(path.join(out, "files") + path.sep)) throw new Error("Zła ścieżka pliku");
  const res = await fetch(`${url}/storage/v1/object/public/${o.bucket_id}/${o.name.split("/").map(encodeURIComponent).join("/")}`);
  if (!res.ok) throw new Error(`Plik ${o.bucket_id}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length !== Number(o.size)) throw new Error(`Plik ${o.bucket_id}: zły rozmiar`);
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, buf);
  bytes += buf.length;
}
writeFileSync(path.join(out, "manifest.json"), JSON.stringify({ createdAt: new Date().toISOString(), counts, files: objects }, null, 1));
writeFileSync(
  path.join(out, "CZYTAJ.txt"),
  `Kopia zapasowa FPV HUB, ${new Date().toISOString().slice(0, 10)}.
Zawiera prywatne dane użytkowników: e-maile, skróty haseł i wiadomości. NIE udostępniaj nikomu i nie wrzucaj do internetu.
restore.sql - wszystkie dane, files/ - zdjęcia i filmy, manifest.json - spis.
Aby odtworzyć apkę, daj ten plik Claude w projekcie fpv-hub (instrukcja: scripts/backup.mjs).
`,
);
console.log(`kopia: ${tables.length} tabel, ${Object.values(counts).reduce((a, b) => a + b, 0)} wierszy, ${objects.length} plików (${bytes} B)`);
