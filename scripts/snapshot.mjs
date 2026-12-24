/**
 * Zapisana kopia publicznych treści (poradniki, części) dla trybu awaryjnego: apps/web/src/data/snapshot.json.
 * Czyta kluczem anon, czyli tylko to, co widzi każdy gość. Bez autorów, opinii, zdjęć i innych danych użytkowników.
 * Użycie: bash scripts/with-supabase-env.sh node scripts/snapshot.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error("Brak NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY");

async function rest(p, body) {
  const res = await fetch(`${url}/rest/v1/${p}`, {
    method: body ? "POST" : "GET",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${p.split("?")[0]}: HTTP ${res.status}`);
  return res.json();
}

const articles = await rest(
  "articles?select=id,slug,title,excerpt,body,level,is_demo,published_at,edited_at,created_at,category:article_categories(slug,name_pl,name_en)&published_at=not.is.null&author_id=is.null&order=published_at.desc,id",
);
const categories = await rest("component_categories?select=id,slug,name_pl,name_en,icon,spec_fields,position&order=position,slug");
const rows = await rest(
  "components?select=id,name,manufacturer,price_pln,is_demo,verified,rating_avg,review_count,specs,created_at,from_build,description,compatibility,source_url,category_id&status=eq.approved&order=name,id&limit=1000",
);
const prices = await rest("rpc/component_build_prices", { p_ids: rows.map((r) => r.id) });
const byId = new Map(prices.map((p) => [p.component_id, { median: Number(p.price_median), count: p.build_count }]));
const components = rows.map((r) => ({ ...r, build_price: byId.get(r.id) ?? null }));
// Pusta kopia byłaby gorsza niż stara: przerywamy.
if (!articles.length || !components.length) throw new Error("Pusta odpowiedź, zostaje poprzednia kopia.");

const out = path.join(import.meta.dirname, "../apps/web/src/data/snapshot.json");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({ savedAt: new Date().toISOString(), articles, categories, components }, null, 1)}\n`);
console.log(`snapshot: ${articles.length} poradników, ${components.length} części, ${categories.length} kategorii`);
