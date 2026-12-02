-- Compañeros con acceso limitado al portal (rol "equipo"): solo mapa de inmobiliarias y visitas.
-- Ejecutar en Supabase ANTES de desplegar este cambio.
-- Guarda solo el hash de la clave (scrypt). El propietario crea y desactiva cuentas desde /admin > Equipo.
-- No toca reservas, pagos ni ninguna tabla existente.

create table if not exists public.admin_equipo (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  nombre text not null default '' check (char_length(nombre) <= 80),
  password_hash text not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_equipo enable row level security;

drop policy if exists "Service role manages admin_equipo" on public.admin_equipo;
create policy "Service role manages admin_equipo"
on public.admin_equipo
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');
