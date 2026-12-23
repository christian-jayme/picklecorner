-- PickleCorner initial schema
-- Run first, then the other migrations in order, then seed.sql.

create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ───────────── Staff & roles ─────────────
-- owner covers managers too: same access
create type staff_role as enum ('owner', 'front_desk');

create table staff_users (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  role staff_role not null default 'front_desk',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.staff_role_of(uid uuid)
returns staff_role language sql stable security definer set search_path = public as $$
  select role from staff_users where id = uid and active
$$;

-- ───────────── Venue setup ─────────────
create table courts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'indoor',          -- indoor | outdoor | covered
  surface text,
  description text,
  image_url text,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Price per hour by court (null = all courts), weekday set and time band
create table rate_rules (
  id uuid primary key default gen_random_uuid(),
  court_id uuid references courts (id) on delete cascade,
  label text not null,                           -- "Peak", "Off-peak", "Morning"
  weekdays int[] not null default '{0,1,2,3,4,5,6}', -- 0 = Sunday
  start_minute int not null check (start_minute between 0 and 1440),
  end_minute int not null check (end_minute between 0 and 1440 and end_minute > start_minute),
  price_per_hour numeric(10,2) not null check (price_per_hour >= 0),
  priority int not null default 0,               -- higher wins on overlap
  effective_from date,
  effective_to date,
  active boolean not null default true
);

-- Holiday / special-date overrides
create table rate_overrides (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  label text not null,
  multiplier numeric(5,2),                       -- e.g. 1.25
  flat_price_per_hour numeric(10,2),
  closed boolean not null default false
);

create table addons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric(10,2) not null,
  unit text not null default 'each',
  active boolean not null default true
);

-- ───────────── Customers ─────────────
create table customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null,
  mobile text not null,
  email text,
  tags text[] not null default '{}',
  notes text,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  unique (mobile)
);

-- ───────────── Promotions ─────────────
create type discount_kind as enum ('percent', 'fixed');

create table promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  kind discount_kind not null,
  value numeric(10,2) not null check (value > 0),
  min_spend numeric(10,2) not null default 0,
  max_discount numeric(10,2),
  starts_at timestamptz,
  ends_at timestamptz,
  weekdays int[],
  start_minute int,
  end_minute int,
  usage_limit int,
  per_customer_limit int,
  first_booking_only boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Automatic promos (no code): happy hour, buy-x-get-y
create table promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind discount_kind not null,
  value numeric(10,2) not null,
  weekdays int[] not null default '{0,1,2,3,4,5,6}',
  start_minute int not null,
  end_minute int not null,
  starts_at timestamptz,
  ends_at timestamptz,
  banner_text text,
  active boolean not null default true
);

-- ───────────── Bookings ─────────────
create type booking_status as enum
  ('held', 'pending_payment', 'pending_proof', 'confirmed', 'checked_in', 'completed', 'no_show', 'cancelled', 'expired');
create type booking_source as enum ('online', 'walk_in', 'phone', 'admin');

create table bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,                -- e.g. PC-7K2Q9X
  court_id uuid not null references courts (id),
  customer_id uuid references customers (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status booking_status not null default 'held',
  source booking_source not null default 'online',
  hold_expires_at timestamptz,
  subtotal numeric(10,2) not null,
  discount numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  promo_code_id uuid references promo_codes (id),
  checkout_group uuid not null,                  -- many courts/slots paid in one checkout
  manage_token text not null default encode(gen_random_bytes(24), 'hex'),
  checked_in_at timestamptz,
  created_by uuid references staff_users (id),
  created_at timestamptz not null default now(),
  -- Database-level guarantee: no two active bookings overlap on a court
  constraint no_overlap exclude using gist (
    court_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('held', 'pending_payment', 'pending_proof', 'confirmed', 'checked_in'))
);
create index bookings_starts_idx on bookings (starts_at);
create index bookings_group_idx on bookings (checkout_group);

create table booking_addons (
  id uuid primary key default gen_random_uuid(),
  checkout_group uuid not null,
  addon_id uuid not null references addons (id),
  quantity int not null check (quantity > 0),
  unit_price numeric(10,2) not null
);

create table court_blocks (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references courts (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  created_by uuid references staff_users (id)
);

-- ───────────── Payments ─────────────
create type payment_method as enum ('qrph', 'gcash', 'paymaya', 'card', 'cash', 'manual_transfer');
create type payment_status as enum ('pending', 'paid', 'failed', 'refunded', 'partially_refunded');

create table payments (
  id uuid primary key default gen_random_uuid(),
  checkout_group uuid not null,
  provider text not null default 'paymongo',
  provider_checkout_id text,
  provider_payment_id text,
  method payment_method,
  amount numeric(10,2) not null,
  fee numeric(10,2),
  status payment_status not null default 'pending',
  proof_url text,                                -- manual transfer screenshot
  proof_reference text,
  reviewed_by uuid references staff_users (id),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments (id),
  amount numeric(10,2) not null,
  as_credit boolean not null default false,
  reason text,
  provider_refund_id text,
  created_by uuid references staff_users (id),
  created_at timestamptz not null default now()
);

create table promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references promo_codes (id),
  customer_id uuid references customers (id),
  checkout_group uuid not null,
  amount numeric(10,2) not null,
  created_at timestamptz not null default now()
);

-- Idempotency for webhooks
create table webhook_events (
  id text primary key,                           -- provider event id
  type text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);

-- ───────────── Content & settings ─────────────
create table cms_sections (
  key text primary key,                          -- hero, about, faq, ...
  draft jsonb not null default '{}',
  published jsonb not null default '{}',
  updated_by uuid references staff_users (id),
  updated_at timestamptz not null default now()
);

create table settings (
  key text primary key,
  value jsonb not null
);

create table audit_log (
  id bigint generated always as identity primary key,
  actor uuid references staff_users (id),
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- ───────────── Row level security ─────────────
alter table staff_users enable row level security;
alter table courts enable row level security;
alter table rate_rules enable row level security;
alter table rate_overrides enable row level security;
alter table addons enable row level security;
alter table customers enable row level security;
alter table promo_codes enable row level security;
alter table promotions enable row level security;
alter table bookings enable row level security;
alter table booking_addons enable row level security;
alter table court_blocks enable row level security;
alter table payments enable row level security;
alter table refunds enable row level security;
alter table promo_redemptions enable row level security;
alter table webhook_events enable row level security;
alter table cms_sections enable row level security;
alter table settings enable row level security;
alter table audit_log enable row level security;

-- Public read for catalogue data
create policy "public read courts" on courts for select using (active);
create policy "public read rates" on rate_rules for select using (active);
create policy "public read overrides" on rate_overrides for select using (true);
create policy "public read addons" on addons for select using (active);
create policy "public read promotions" on promotions for select using (active);

-- Staff access
create policy "staff read all bookings" on bookings for select
  using (staff_role_of(auth.uid()) is not null);
create policy "staff write bookings" on bookings for all
  using (staff_role_of(auth.uid()) is not null)
  with check (staff_role_of(auth.uid()) is not null);
create policy "staff read customers" on customers for select
  using (staff_role_of(auth.uid()) is not null);
create policy "staff read payments" on payments for select
  using (staff_role_of(auth.uid()) is not null);
create policy "staff manage blocks" on court_blocks for all
  using (staff_role_of(auth.uid()) is not null);

-- Owner / manager: pricing, promos, content
create policy "managers manage courts" on courts for all
  using (staff_role_of(auth.uid()) = 'owner');
create policy "managers manage rates" on rate_rules for all
  using (staff_role_of(auth.uid()) = 'owner');
create policy "managers manage overrides" on rate_overrides for all
  using (staff_role_of(auth.uid()) = 'owner');
create policy "managers manage promo codes" on promo_codes for all
  using (staff_role_of(auth.uid()) = 'owner');
create policy "managers manage promotions" on promotions for all
  using (staff_role_of(auth.uid()) = 'owner');
create policy "managers manage cms" on cms_sections for all
  using (staff_role_of(auth.uid()) = 'owner');

-- Owner only
create policy "owner manages staff" on staff_users for all
  using (staff_role_of(auth.uid()) = 'owner');
create policy "staff read self" on staff_users for select using (id = auth.uid());
create policy "owner manages settings" on settings for all
  using (staff_role_of(auth.uid()) = 'owner');
create policy "owner reads audit" on audit_log for select
  using (staff_role_of(auth.uid()) = 'owner');
create policy "owner manages refunds" on refunds for all
  using (staff_role_of(auth.uid()) = 'owner');

-- Public booking writes go through server routes using the service role key
-- (holds, checkout, webhooks), so no anon insert policies are granted.

-- ───────────── Public availability view (no customer data) ─────────────
create view public_busy_slots with (security_invoker = false) as
  select court_id, starts_at, ends_at from bookings
  where status in ('pending_proof', 'confirmed', 'checked_in')
     or (status in ('held', 'pending_payment') and hold_expires_at > now())
  union all
  select court_id, starts_at, ends_at from court_blocks;
grant select on public_busy_slots to anon, authenticated;

-- Published content only: drafts stay private to staff
create view public_cms with (security_invoker = false) as
  select key, published from cms_sections;
grant select on public_cms to anon, authenticated;

-- Release expired holds (schedule every minute via pg_cron or a Vercel schedule)
create or replace function release_expired_holds() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update bookings set status = 'expired'
  where status in ('held', 'pending_payment') and hold_expires_at < now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function release_expired_holds() from public, anon, authenticated;
grant execute on function release_expired_holds() to service_role;
