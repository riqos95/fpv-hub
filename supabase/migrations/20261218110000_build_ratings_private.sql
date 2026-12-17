-- Oceny buildów są prywatne: użytkownik widzi tylko własną ocenę.
-- Publiczne są wyłącznie zagregowane wartości w `builds.rating_avg` / `rating_count`
-- (liczone triggerem security definer), więc nie da się ustalić, kto jak ocenił.
drop policy "build_ratings: read with build" on public.build_ratings;
create policy "build_ratings: user reads own"
  on public.build_ratings for select to authenticated
  using (user_id = (select auth.uid()));
revoke select on public.build_ratings from anon;
