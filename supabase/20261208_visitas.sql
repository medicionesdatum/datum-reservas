-- Visitas que el equipo apunta fuera de las reservas web (agenda compartida).
-- Contiene nombres y direcciones de clientes: acceso solo con la clave de servicio.

create table if not exists public.visitas (
  id uuid primary key default gen_random_uuid(),
  cliente text not null check (char_length(cliente) between 1 and 120),
  telefono text check (telefono is null or char_length(telefono) <= 40),
  direccion text not null default '' check (char_length(direccion) <= 200),
  fecha date not null,
  hora text not null check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  hora_fin text check (hora_fin is null or hora_fin ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tecnico text check (tecnico is null or char_length(tecnico) <= 40),
  notas text check (notas is null or char_length(notas) <= 1000),
  creado_por text,
  estado text not null default 'programada' check (estado in ('programada', 'realizada', 'cancelada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists visitas_fecha_idx on public.visitas (fecha, hora);

alter table public.visitas enable row level security;

drop policy if exists "Service role manages visitas" on public.visitas;
create policy "Service role manages visitas"
on public.visitas
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

-- Una visita que cae en un horario de reserva lo bloquea en la web para que nadie lo reserve.
alter table public.blocked_slots
  add column if not exists visita_id uuid references public.visitas (id) on delete cascade;
