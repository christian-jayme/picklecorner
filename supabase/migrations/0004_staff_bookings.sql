-- Walk-ins, check-ins, blocks and the booking board for the staff portal. Run after 0003_catalogue.sql.
-- Staff change bookings only through these functions, called by the server after it has checked who is
-- signed in and worked out the price. Each one checks the person's role again.

alter table bookings add column guest_name text;                        -- as given at the counter
alter table bookings add column handled_by uuid references staff_users (id); -- last staff member to change it
create index payments_group_idx on payments (checkout_group);
create index court_blocks_court_idx on court_blocks (court_id, starts_at);

-- No direct writes from a signed-in browser session: that would let someone make up a price
drop policy "staff add bookings" on bookings;
drop policy "staff update bookings" on bookings;
drop policy "staff manage blocks" on court_blocks;
create policy "staff read blocks" on court_blocks for select
  using (staff_role_of(auth.uid()) is not null);

-- A closed court can't be booked. Bookings share the lock with each other, and blocking a court waits
-- for them, so a block and a booking can't both slip through at the same moment.
create or replace function guard_court_closed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock_shared(hashtextextended(new.court_id::text, 0));
  if exists (select 1 from court_blocks where court_id = new.court_id and starts_at < new.ends_at and ends_at > new.starts_at) then
    raise exception 'court_closed' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger guard_court_closed before insert on bookings
  for each row execute function guard_court_closed();

create or replace function require_staff(p_actor uuid) returns staff_role
language plpgsql stable security definer set search_path = public as $$
declare r staff_role := staff_role_of(p_actor);
begin
  if r is null then raise exception 'not_staff' using errcode = 'P0001'; end if;
  return r;
end $$;

-- Everything on the courts from one day to another, Philippine time. One JSON value, so a long
-- report isn't cut off by the API's row limit.
create or replace function staff_board(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public as $$
  with range as (
    select p_from::timestamp at time zone 'Asia/Manila' as a, (p_to + 1)::timestamp at time zone 'Asia/Manila' as z
  ), rows as (
    select b.id, b.reference, b.court_id, b.starts_at, b.ends_at, b.source::text as source, b.total,
      case when b.status in ('held', 'pending_payment', 'pending_proof') then 'held'
           when b.status = 'completed' then 'checked_in' else b.status::text end as status,
      coalesce(b.guest_name, c.full_name, 'Player') as name, coalesce(c.mobile, '') as mobile,
      p.method::text as method, s.full_name as handled_by
    from range, bookings b
    left join customers c on c.id = b.customer_id
    left join staff_users s on s.id = b.handled_by
    left join lateral (
      select method from payments where checkout_group = b.checkout_group order by (status = 'paid') desc, created_at desc limit 1
    ) p on true
    where b.starts_at >= range.a and b.starts_at < range.z
      and (b.status in ('pending_proof', 'confirmed', 'checked_in', 'completed', 'no_show')
        or (b.status in ('held', 'pending_payment') and b.hold_expires_at > now()))
    union all
    select k.id, '', k.court_id, k.starts_at, k.ends_at, 'walk_in', 0, 'blocked', 'Closed', '', null, s.full_name
    from range, court_blocks k
    left join staff_users s on s.id = k.created_by
    where k.starts_at < range.z and k.ends_at > range.a
  )
  select coalesce(jsonb_agg(to_jsonb(rows) order by starts_at, court_id), '[]'::jsonb) from rows
$$;

-- One paid hour sold at the counter. Checked in straight away when that hour is already running.
create or replace function staff_walk_in(
  p_actor uuid, p_court uuid, p_starts timestamptz, p_reference text, p_name text, p_mobile text, p_price numeric, p_method payment_method
) returns void
language plpgsql security definer set search_path = public as $$
declare
  ends timestamptz := p_starts + interval '1 hour';
  here boolean := now() >= p_starts and now() < p_starts + interval '1 hour';
  grp uuid := gen_random_uuid();
  cust uuid;
begin
  perform require_staff(p_actor);
  -- A lapsed online hold doesn't keep the court
  update bookings set status = 'expired'
    where court_id = p_court and status in ('held', 'pending_payment') and hold_expires_at < now()
      and starts_at < ends and ends_at > p_starts;
  if p_mobile is not null then
    insert into customers (full_name, mobile) values (p_name, p_mobile) on conflict (mobile) do nothing;
    select id into cust from customers where mobile = p_mobile;
  end if;
  insert into bookings (reference, court_id, customer_id, guest_name, starts_at, ends_at, status, source, subtotal, total, checkout_group, checked_in_at, created_by, handled_by)
    values (p_reference, p_court, cust, p_name, p_starts, ends, (case when here then 'checked_in' else 'confirmed' end)::booking_status, 'walk_in',
      p_price, p_price, grp, case when here then now() end, p_actor, p_actor);
  insert into payments (checkout_group, provider, method, amount, status, paid_at)
    values (grp, 'counter', p_method, p_price, 'paid', now());
end $$;

-- Check in, no-show or cancel. All the slots change together or none do.
create or replace function staff_set_status(p_actor uuid, p_ids uuid[], p_status booking_status) returns void
language plpgsql security definer set search_path = public as $$
declare
  actor_role staff_role := require_staff(p_actor);
  allowed booking_status[] := case p_status
    when 'checked_in' then array['confirmed', 'no_show']
    when 'no_show' then array['confirmed']
    when 'cancelled' then array['confirmed', 'checked_in', 'no_show'] end::booking_status[];
  n int;
begin
  if allowed is null then raise exception 'bad_status' using errcode = 'P0001'; end if;
  -- Cancelling a paid online booking means a refund
  if p_status = 'cancelled' and actor_role = 'front_desk' and exists (select 1 from bookings where id = any (p_ids) and source = 'online') then
    raise exception 'needs_manager' using errcode = 'P0001';
  end if;
  update bookings set status = p_status, handled_by = p_actor,
      checked_in_at = case when p_status = 'checked_in' then now() else checked_in_at end
    where id = any (p_ids) and status = any (allowed);
  get diagnostics n = row_count;
  if n = 0 or n <> cardinality(p_ids) then raise exception 'booking_changed' using errcode = 'P0001'; end if;

  if p_status = 'cancelled' then
    -- Counter money goes back over the counter. Online money still has to be refunded in PayMongo.
    update payments p set status = 'refunded' from bookings b
      where b.id = any (p_ids) and b.source <> 'online' and p.checkout_group = b.checkout_group and p.provider = 'counter';
    insert into audit_log (actor, action, entity, entity_id, before)
      select p_actor, case when source = 'online' then 'refund_needed' else 'booking_cancelled' end, 'booking', id::text,
        jsonb_build_object('reference', reference, 'total', total) from bookings where id = any (p_ids);
  end if;
end $$;

create or replace function staff_block(p_actor uuid, p_court uuid, p_starts timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare ends timestamptz := p_starts + interval '1 hour';
begin
  perform require_staff(p_actor);
  perform pg_advisory_xact_lock(hashtextextended(p_court::text, 0));
  if exists (select 1 from court_blocks where court_id = p_court and starts_at < ends and ends_at > p_starts)
    or exists (select 1 from bookings where court_id = p_court and starts_at < ends and ends_at > p_starts
      and (status in ('pending_proof', 'confirmed', 'checked_in') or (status in ('held', 'pending_payment') and hold_expires_at > now()))) then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;
  insert into court_blocks (court_id, starts_at, ends_at, created_by) values (p_court, p_starts, ends, p_actor);
end $$;

create or replace function staff_unblock(p_actor uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_staff(p_actor);
  delete from court_blocks where id = p_id;
  if not found then raise exception 'booking_changed' using errcode = 'P0001'; end if;
end $$;

-- Server only: a browser session can't call any of these
revoke execute on function guard_court_closed(), require_staff(uuid), staff_board(date, date),
  staff_walk_in(uuid, uuid, timestamptz, text, text, text, numeric, payment_method),
  staff_set_status(uuid, uuid[], booking_status), staff_block(uuid, uuid, timestamptz), staff_unblock(uuid, uuid)
  from public, anon, authenticated;
grant execute on function staff_board(date, date),
  staff_walk_in(uuid, uuid, timestamptz, text, text, text, numeric, payment_method),
  staff_set_status(uuid, uuid[], booking_status), staff_block(uuid, uuid, timestamptz), staff_unblock(uuid, uuid)
  to service_role;
