-- Mediciones numeradas (primer paso del planificador dentro de la web).
-- Ejecutar en Supabase ANTES de desplegar este cambio. No toca reservas, pagos ni tablas existentes.
-- El número lo asigna la base de datos con una secuencia: no se repite aunque dos personas
-- añadan una medición a la vez. Los datos históricos se cargan aparte (fuera del repositorio).

create sequence if not exists public.mediciones_numero_seq start 1;

create table if not exists public.mediciones (
  id uuid primary key default gen_random_uuid(),
  numero integer not null default nextval('public.mediciones_numero_seq') check (numero > 0),
  -- Para el caso excepcional de dos trabajos con el mismo número histórico (p. ej. 049 y 049-B).
  sufijo text not null default '' check (sufijo ~ '^[A-Z]{0,2}$'),
  direccion text not null default '' check (char_length(direccion) <= 200),
  fecha_medicion date,
  -- "Sin med (fecha)": se citó la visita pero no hizo falta medir.
  sin_medicion boolean not null default false,
  -- Entrega parcial (p. ej. solo la planta) y entrega final.
  fecha_entrega_parcial date,
  fecha_entrega date,
  estado text not null default 'pendiente_medicion_planos'
    check (estado in ('pendiente_medicion_planos', 'pendiente_planos', 'hecho', 'cancelado')),
  responsables text[] not null default '{}' check (cardinality(responsables) <= 6),
  -- true: "Jonathan o Dani" (cualquiera de los dos); false: todos los indicados.
  responsable_o boolean not null default false,
  notas text check (notas is null or char_length(notas) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (numero, sufijo)
);

alter sequence public.mediciones_numero_seq owned by public.mediciones.numero;

create index if not exists mediciones_estado_idx on public.mediciones (estado);
create index if not exists mediciones_fecha_entrega_idx on public.mediciones (fecha_entrega);

alter table public.mediciones enable row level security;

drop policy if exists "Service role manages mediciones" on public.mediciones;
create policy "Service role manages mediciones"
on public.mediciones
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');
