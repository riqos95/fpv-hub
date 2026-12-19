-- =============================================================================
-- Cena części z buildów: mediana cen jednostkowych podanych przez autorów w opublikowanych,
-- nieukrytych buildach. Pokazywana, gdy część nie ma ceny katalogowej (np. części dodane z buildów).
-- Szkice i ukryte buildy nie są liczone (ceny z nich nie wyciekają nawet w agregacie).
-- =============================================================================
create function public.component_build_prices(p_ids uuid[])
returns table (component_id uuid, price_median numeric, build_count integer)
language sql stable security definer set search_path = ''
as $$
  select bc.component_id,
         round(percentile_cont(0.5) within group (order by bc.price_pln)::numeric, 2) as price_median,
         count(distinct bc.build_id)::int as build_count
    from public.build_components bc
    join public.builds b on b.id = bc.build_id
   where bc.component_id = any (p_ids[1:200])
     and bc.price_pln is not null
     and b.published_at is not null
     and b.hidden_at is null
   group by bc.component_id
$$;
revoke all on function public.component_build_prices(uuid[]) from public;
grant execute on function public.component_build_prices(uuid[]) to anon, authenticated;
