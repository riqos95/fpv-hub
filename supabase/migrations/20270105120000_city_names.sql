-- Literówki w danych GeoNames (kolumna search bez zmian: nie zawiera polskich znaków).
update public.cities set name = 'Bielsko-Biała' where name = 'Bielsko-Biala' and region = 'śląskie';
update public.cities set name = 'Goniądz' where name = 'Goniadz' and region = 'podlaskie';
update public.cities set name = 'Bożków' where name = 'Bozkow' and region = 'dolnośląskie';
