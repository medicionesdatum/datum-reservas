-- Coordenadas de cada medición para pintarla en el mapa. Se calculan al guardar la dirección.
alter table public.mediciones add column if not exists lat double precision;
alter table public.mediciones add column if not exists lon double precision;
