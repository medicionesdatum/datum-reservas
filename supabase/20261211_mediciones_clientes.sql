-- Mediciones: cliente, importe y enlace con visitas y reservas web.
-- Ejecutar en Supabase ANTES de desplegar este cambio. Solo añade columnas: no toca datos existentes.
--  - cliente: quién encargó el trabajo (p. ej. DIEMAR, Carlos_DOTEC). Sirve para el top de clientes.
--  - importe: total sin IVA del trabajo. Las reservas web lo traen solas; el resto se escribe en la tabla.
--  - visita_id / reserva_id: de dónde viene la medición cuando la crea la agenda o una reserva web.
--    Son únicos: una visita o una reserva nunca crea dos mediciones.

alter table public.mediciones add column if not exists cliente text check (cliente is null or char_length(cliente) <= 120);
alter table public.mediciones add column if not exists importe numeric(10, 2) check (importe is null or importe >= 0);
alter table public.mediciones add column if not exists visita_id uuid unique references public.visitas(id) on delete set null;
alter table public.mediciones add column if not exists reserva_id uuid unique references public.reservations(id) on delete set null;

create index if not exists mediciones_cliente_idx on public.mediciones (cliente);
create index if not exists mediciones_fecha_medicion_idx on public.mediciones (fecha_medicion);
