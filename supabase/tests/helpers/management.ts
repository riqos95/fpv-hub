/**
 * Pomocnicze operacje testowe przez Supabase Management API (token tylko w środowisku testów).
 * Konta testowe tworzone są bezpośrednio w bazie (potwierdzone, bez wysyłki e-maili),
 * dzięki czemu testy nie zużywają limitu poczty i nie generują odbić.
 * Wszystkie konta testowe mają adres TEST_EMAIL_PREFIX…@example.com i są usuwane po testach.
 */
export const TEST_EMAIL_PREFIX = "fpvtest-";

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;

export const managementAvailable = Boolean(ref && token);

export async function sql<T = Record<string, unknown>>(query: string): Promise<T[]> {
  if (!ref || !token) throw new Error("SUPABASE_PROJECT_REF / SUPABASE_ACCESS_TOKEN not set");
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Management API ${res.status}: ${body}`);
  return JSON.parse(body) as T[];
}

const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;

export type TestUser = { id: string; email: string; password: string; username: string };

/** Tworzy potwierdzone konto (auth.users + auth.identities); profil tworzy trigger bazy. */
export async function createTestUser(tag: string): Promise<TestUser> {
  const id = crypto.randomUUID();
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const email = `${TEST_EMAIL_PREFIX}${tag}-${suffix}@example.com`;
  const password = `Test${suffix}x9`;
  const username = `t_${tag}_${suffix}`.slice(0, 24).toLowerCase();
  await sql(`
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', ${lit(id)}, 'authenticated', 'authenticated', ${lit(email)},
      extensions.crypt(${lit(password)}, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('username', ${lit(username)}), now(), now(),
      '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), ${lit(id)}, ${lit(id)},
      jsonb_build_object('sub', ${lit(id)}, 'email', ${lit(email)}, 'email_verified', true), 'email', now(), now(), now());
  `);
  return { id, email, password, username };
}

/**
 * Usuwa konta testowe (kaskada: profile, role, blokady, czynniki MFA, sesje, treści).
 * Z `tag` usuwa tylko konta danego pliku testów (pliki mogą działać równolegle).
 */
export async function deleteTestUsers(tag?: string): Promise<number> {
  if (tag !== undefined && !/^[a-z0-9]+$/.test(tag)) throw new Error("invalid tag");
  const pattern = tag ? `${TEST_EMAIL_PREFIX}${tag}-%@example.com` : `${TEST_EMAIL_PREFIX}%@example.com`;
  // Części zgłoszone przez konta testowe (created_by -> on delete set null) kasujemy przed kontami.
  await sql(`delete from public.components where created_by in (select id from auth.users where email like '${pattern}')`);
  const rows = await sql<{ n: number }>(`
    with u as (select id from auth.users where email like '${pattern}'),
    -- Zgłoszenia zostają po usunięciu konta (historia moderacji), więc testowe kasujemy jawnie.
    r as (delete from public.reports where reporter_id in (select id from u) returning 1),
    d as (delete from auth.users where id in (select id from u) returning 1)
    select count(*)::int as n from d`);
  return rows[0]?.n ?? 0;
}

/**
 * Ścieżki plików kont testowych w buckecie. Pliki nie znikają razem z kontem, więc testy
 * usuwają je przez Storage API (removeUserFiles) przed usunięciem kont.
 */
export async function testUserStoragePaths(bucket: string, tag: string): Promise<string[]> {
  if (!/^[a-z0-9-]+$/.test(bucket) || !/^[a-z0-9]+$/.test(tag)) throw new Error("invalid args");
  const rows = await sql<{ name: string }>(`
    select o.name from storage.objects o
    where o.bucket_id = '${bucket}'
      and split_part(o.name, '/', 1) in (select id::text from auth.users where email like '${TEST_EMAIL_PREFIX}${tag}-%@example.com')`);
  return rows.map((r) => r.name);
}

/** Usuwa wszystkie pliki użytkownika w buckecie przez Storage API (zalogowany jako ten użytkownik). */
export async function removeUserFiles(user: TestUser, bucket: string): Promise<number> {
  const url = process.env.SUPABASE_TEST_URL;
  const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
  if (!url || !anonKey) return 0;
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) return 0;
  const rows = await sql<{ name: string }>(
    `select name from storage.objects where bucket_id = ${lit(bucket)} and split_part(name, '/', 1) = ${lit(user.id)}`,
  );
  if (rows.length) await client.storage.from(bucket).remove(rows.map((r) => r.name));
  await client.auth.signOut();
  return rows.length;
}

/** Prefiks nazw części testowych (tworzonych bezpośrednio w bazie, poza prawdziwym katalogiem). */
export const TEST_COMPONENT_PREFIX = "E2E-";

/**
 * Tworzy zatwierdzoną część testową w katalogu (np. z ceną i masą do testów kosztu i masy buildu),
 * żeby testy nie zmieniały liczników prawdziwych części. Usuwa ją deleteTestComponents(tag).
 */
export async function createTestComponent(
  tag: string,
  o: { category: string; name: string; pricePln?: number | null; specs?: Record<string, unknown> },
): Promise<{ id: string; name: string }> {
  if (!/^[a-z0-9]+$/.test(tag) || !/^[a-z-]+$/.test(o.category)) throw new Error("invalid args");
  const id = crypto.randomUUID();
  const name = `${TEST_COMPONENT_PREFIX}${tag} ${o.name}`;
  await sql(`
    insert into public.components (id, category_id, name, manufacturer, specs, price_pln, source_url, status, verified, is_demo)
    values (${lit(id)}, (select id from public.component_categories where slug = ${lit(o.category)}), ${lit(name)}, 'Test',
      ${lit(JSON.stringify(o.specs ?? {}))}::jsonb, ${o.pricePln ?? "null"}, 'https://example.com/test', 'approved', false, false)`);
  return { id, name };
}

export async function deleteTestComponents(tag: string): Promise<void> {
  if (!/^[a-z0-9]+$/.test(tag)) throw new Error("invalid tag");
  await sql(`delete from public.components where name like '${TEST_COMPONENT_PREFIX}${tag} %'`);
}
