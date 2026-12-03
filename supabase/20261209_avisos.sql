-- Avisos al móvil de las visitas de la agenda (notificaciones web push).
-- Todo con acceso solo por la clave de servicio: contiene claves y direcciones de dispositivos.

-- Ajustes internos: claves VAPID (las crea la web la primera vez) y secreto del programador.
create table if not exists public.push_config (
  clave text primary key,
  valor text not null
);

insert into public.push_config (clave, valor)
values ('cron_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (clave) do nothing;

-- Dispositivos que han activado los avisos (uno por navegador o móvil).
create table if not exists public.push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists push_suscripciones_email_idx on public.push_suscripciones (email);

-- Avisos ya enviados: evita repetirlos si el programador se ejecuta dos veces.
create table if not exists public.push_avisos (
  visita_id uuid not null references public.visitas (id) on delete cascade,
  tipo text not null check (tipo in ('1d', '1h')),
  enviado_at timestamptz not null default now(),
  primary key (visita_id, tipo)
);

alter table public.push_config enable row level security;
alter table public.push_suscripciones enable row level security;
alter table public.push_avisos enable row level security;

drop policy if exists "Service role manages push_config" on public.push_config;
create policy "Service role manages push_config"
on public.push_config for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

drop policy if exists "Service role manages push_suscripciones" on public.push_suscripciones;
create policy "Service role manages push_suscripciones"
on public.push_suscripciones for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

drop policy if exists "Service role manages push_avisos" on public.push_avisos;
create policy "Service role manages push_avisos"
on public.push_avisos for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');
