-- Coordenadas de las visitas de la agenda, solo para ubicarlas en el mapa (no se muestran).
-- Se rellenan solas al guardar una visita con dirección.

alter table public.visitas
  add column if not exists lat double precision,
  add column if not exists lon double precision;
