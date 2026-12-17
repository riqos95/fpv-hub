-- Usuwanie własnych obrazów artykułów bez wymogu roli/MFA: dodawanie nadal wymaga redakcji z MFA,
-- ale własne pliki (np. po odebraniu roli albo przy sprzątaniu) właściciel folderu może zawsze usunąć.
drop policy "article-media: staff deletes own" on storage.objects;
create policy "article-media: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'article-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
