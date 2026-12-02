-- Sección privada "Inmobiliarias" (/admin/inmobiliarias): mapa para repartir folletos.
-- Ejecutar una vez en Supabase antes de usar la sección.
-- Tabla independiente: no modifica reservas ni ninguna otra tabla.
-- Contiene datos de contacto: acceso cerrado al público, solo el servidor (service role).

create table if not exists public.inmobiliarias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 200),
  web text,
  email text,
  email_tipo text check (email_tipo is null or email_tipo in ('general', 'personal')),
  telefono text,
  direccion text not null default '',
  codigo_postal text,
  distrito text,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  franquicia boolean not null default false,
  fuente text,
  visitada boolean not null default false,
  fecha_visita date,
  notas text check (notas is null or char_length(notas) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (nombre, direccion)
);

create index if not exists inmobiliarias_visitada_idx on public.inmobiliarias (visitada);

alter table public.inmobiliarias enable row level security;

drop policy if exists "Service role manages inmobiliarias" on public.inmobiliarias;
create policy "Service role manages inmobiliarias"
on public.inmobiliarias
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');
