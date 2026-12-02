-- Marca "folleto enviado por email" en /admin/inmobiliarias.
-- Ejecutar en Supabase ANTES de desplegar este cambio (la página lee estas columnas).
-- Solo añade dos columnas a la tabla inmobiliarias; no toca reservas ni datos existentes.

alter table public.inmobiliarias
  add column if not exists folleto_email boolean not null default false,
  add column if not exists fecha_folleto_email date;
