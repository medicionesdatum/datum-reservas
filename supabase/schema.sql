create table if not exists public.reservations (
  id uuid primary key,
  created_at timestamptz not null default now(),
  customer_name text not null,
  email text not null,
  phone text not null,
  full_address text not null,
  street text,
  number text,
  floor text,
  postal_code text not null,
  requires_invoice boolean not null default false,
  billing_name text,
  billing_tax_id text,
  billing_address text,
  billing_postal_code text,
  billing_city text,
  surface numeric not null,
  property_floors integer not null,
  service_id text not null check (service_id in ('basic', 'point_cloud', 'plans_floor', 'facades', 'plans_2d', 'revit_3d')),
  range_label text not null,
  base_price numeric not null,
  additional_plans integer not null default 0,
  additional_sections integer not null default 0,
  additional_elevations integer not null default 0,
  additional_unit_price numeric not null,
  additional_total numeric not null,
  representation text not null check (representation in ('geometria_real', 'representacion_ortogonalizada')),
  visit_date date not null,
  visit_time text not null,
  taxable_base numeric not null,
  discount_amount numeric not null default 0,
  coupon_code text,
  vat numeric not null,
  total numeric not null,
  deposit numeric not null,
  pending_balance numeric not null,
  payment_status text not null default 'pendiente',
  operational_status text not null default 'pendiente_de_pago',
  payment_expires_at timestamptz not null default (now() + interval '30 minutes'),
  deposit_payment_link text,
  deposit_square_reference text,
  final_payment_link text,
  final_square_reference text,
  notes text,
  internal_notes text,
  accepts_marketing boolean not null default false
);

alter table public.reservations
add column if not exists payment_expires_at timestamptz;

alter table public.reservations
add column if not exists requires_invoice boolean not null default false,
add column if not exists billing_name text,
add column if not exists billing_tax_id text,
add column if not exists billing_address text,
add column if not exists billing_postal_code text,
add column if not exists billing_city text;

update public.reservations
set payment_expires_at = created_at + interval '30 minutes'
where payment_expires_at is null;

alter table public.reservations
alter column payment_expires_at set default (now() + interval '30 minutes'),
alter column payment_expires_at set not null;

drop index if exists public.reservations_visit_slot_active_idx;
create unique index reservations_visit_slot_active_idx
on public.reservations (visit_date, visit_time)
where operational_status not in ('cancelado', 'reprogramado', 'pago_caducado');

alter table public.reservations enable row level security;

drop policy if exists "Service role manages reservations" on public.reservations;
create policy "Service role manages reservations"
on public.reservations
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create table if not exists public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  visit_date date not null,
  visit_time text not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (visit_date, visit_time)
);

alter table public.blocked_slots enable row level security;

drop policy if exists "Service role manages blocked slots" on public.blocked_slots;
create policy "Service role manages blocked slots"
on public.blocked_slots
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create table if not exists public.square_webhook_events (
  event_id text primary key,
  event_type text not null,
  payment_id text,
  reservation_id uuid,
  processed_at timestamptz not null default now()
);

alter table public.square_webhook_events enable row level security;

drop policy if exists "Service role manages Square webhook events" on public.square_webhook_events;
create policy "Service role manages Square webhook events"
on public.square_webhook_events
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create table if not exists public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  type text not null check (type in ('percentage', 'fixed')),
  value numeric not null check (value > 0),
  active boolean not null default true,
  starts_at timestamptz,
  expires_at timestamptz,
  max_uses integer check (max_uses is null or max_uses > 0),
  times_used integer not null default 0 check (times_used >= 0),
  one_per_email boolean not null default false,
  min_taxable_base numeric not null default 0 check (min_taxable_base >= 0),
  created_at timestamptz not null default now()
);

alter table public.discount_codes
add column if not exists one_per_email boolean not null default false;

create unique index if not exists discount_codes_code_unique_idx
on public.discount_codes (upper(code));

alter table public.discount_codes enable row level security;

drop policy if exists "Service role manages discount codes" on public.discount_codes;
create policy "Service role manages discount codes"
on public.discount_codes
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create table if not exists public.discount_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  discount_code_id uuid not null references public.discount_codes(id) on delete cascade,
  reservation_id uuid references public.reservations(id) on delete set null,
  email text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists discount_code_redemptions_email_unique_idx
on public.discount_code_redemptions (discount_code_id, lower(email));

alter table public.discount_code_redemptions enable row level security;

drop policy if exists "Service role manages discount code redemptions" on public.discount_code_redemptions;
create policy "Service role manages discount code redemptions"
on public.discount_code_redemptions
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create or replace function public.increment_discount_code_usage(target_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.discount_codes
  set times_used = times_used + 1
  where id = target_id;
$$;

revoke all on function public.increment_discount_code_usage(uuid) from public, anon, authenticated;
grant execute on function public.increment_discount_code_usage(uuid) to service_role;

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) between 5 and 160),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  excerpt text not null check (char_length(excerpt) between 20 and 500),
  content text not null check (char_length(content) between 80 and 60000),
  cover_image_url text,
  category text not null default 'Innovación' check (char_length(category) between 1 and 80),
  author_name text not null default 'Equipo DATUM' check (char_length(author_name) between 1 and 120),
  is_published boolean not null default false,
  published_at timestamptz,
  constraint blog_posts_slug_unique unique (slug),
  constraint blog_posts_publish_state check (
    (is_published = false and published_at is null)
    or (is_published = true and published_at is not null)
  )
);

create index if not exists blog_posts_publication_idx
on public.blog_posts (published_at desc)
where is_published = true;

create or replace function public.set_blog_post_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists blog_posts_set_updated_at on public.blog_posts;
create trigger blog_posts_set_updated_at
before update on public.blog_posts
for each row execute function public.set_blog_post_updated_at();

alter table public.blog_posts enable row level security;

drop policy if exists "Service role manages blog posts" on public.blog_posts;
create policy "Service role manages blog posts"
on public.blog_posts
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'blog-images',
  'blog-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
