-- Bez własnego miasta odległość ma być pusta: least() pomija null i dawało 20 015 km (pół obwodu Ziemi).
create or replace function public.crew_nearby(p_radius integer default null)
returns table (user_id uuid, username text, display_name text, avatar_path text, points integer, experience_level text,
               favorite_style text, city text, region text, note text, distance_km integer)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.display_name, p.avatar_path, p.points, p.experience_level, p.favorite_style, x.name, x.region, x.note, x.km
    from (
      select c.user_id, c.note, c.updated_at, t.name, t.region,
             case when o.lat is not null then round(6371 * 2 * asin(least(1, sqrt(
               power(sin(radians(t.lat - o.lat) / 2), 2) + cos(radians(o.lat)) * cos(radians(t.lat)) * power(sin(radians(t.lng - o.lng) / 2), 2)
             ))))::int end as km
        from public.crew_profiles c
        join public.cities t on t.id = c.city_id
        left join (select ct.lat, ct.lng from public.crew_profiles m join public.cities ct on ct.id = m.city_id where m.user_id = auth.uid()) o on true
       where c.user_id <> auth.uid()
    ) x
    join public.profiles p on p.id = x.user_id
   where private.crew_visible(x.user_id) and (p_radius is null or x.km <= p_radius)
   order by x.km nulls last, x.updated_at desc
   limit 100
$$;
