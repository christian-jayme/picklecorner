-- Half-hour times, and adding or taking off time after booking. Run after 0004_staff_bookings.sql.
-- Added time is saved as its own row with its own payment, under the same reference (PC-ABC123-2).
-- Like 0004, everything here is called by the server only, after it has worked out the price.

-- Walk-ins and blocks can now run for any length
drop function staff_walk_in(uuid, uuid, timestamptz, text, text, text, numeric, payment_method);
drop function staff_block(uuid, uuid, timestamptz);

create or replace function staff_walk_in(
  p_actor uuid, p_court uuid, p_starts timestamptz, p_ends timestamptz, p_reference text, p_name text, p_mobile text, p_price numeric, p_method payment_method
) returns void
language plpgsql security definer set search_path = public as $$
declare
  here boolean := now() >= p_starts and now() < p_ends;
  grp uuid := gen_random_uuid();
  cust uuid;
begin
  perform require_staff(p_actor);
  -- A lapsed online hold doesn't keep the court
  update bookings set status = 'expired'
    where court_id = p_court and status in ('held', 'pending_payment') and hold_expires_at < now()
      and starts_at < p_ends and ends_at > p_starts;
  if p_mobile is not null then
    insert into customers (full_name, mobile) values (p_name, p_mobile) on conflict (mobile) do nothing;
    select id into cust from customers where mobile = p_mobile;
  end if;
  insert into bookings (reference, court_id, customer_id, guest_name, starts_at, ends_at, status, source, subtotal, total, checkout_group, checked_in_at, created_by, handled_by)
    values (p_reference, p_court, cust, p_name, p_starts, p_ends, (case when here then 'checked_in' else 'confirmed' end)::booking_status, 'walk_in',
      p_price, p_price, grp, case when here then now() end, p_actor, p_actor);
  insert into payments (checkout_group, provider, method, amount, status, paid_at)
    values (grp, 'counter', p_method, p_price, 'paid', now());
end $$;

create or replace function staff_block(p_actor uuid, p_court uuid, p_starts timestamptz, p_ends timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_staff(p_actor);
  perform pg_advisory_xact_lock(hashtextextended(p_court::text, 0));
  if exists (select 1 from court_blocks where court_id = p_court and starts_at < p_ends and ends_at > p_starts)
    or exists (select 1 from bookings where court_id = p_court and starts_at < p_ends and ends_at > p_starts
      and (status in ('pending_proof', 'confirmed', 'checked_in') or (status in ('held', 'pending_payment') and hold_expires_at > now()))) then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;
  insert into court_blocks (court_id, starts_at, ends_at, created_by) values (p_court, p_starts, p_ends, p_actor);
end $$;

-- What a player sees with their reference and mobile number: paid time that isn't over yet
create or replace function player_bookings(p_reference text, p_mobile text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'reference', b.reference, 'court_id', b.court_id, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
      'source', b.source, 'total', b.total, 'status', b.status, 'name', coalesce(b.guest_name, c.full_name), 'mobile', c.mobile
    ) order by b.starts_at, b.court_id), '[]'::jsonb)
  from bookings b join customers c on c.id = b.customer_id
  where c.mobile = p_mobile and (b.reference = p_reference or b.reference ~ ('^' || p_reference || '-[0-9]+$'))
    and p_reference ~ '^PC-[A-Z0-9]+$'
    and b.status in ('confirmed', 'checked_in') and b.ends_at > now()
$$;

-- Locks one stretch of play and makes sure it still runs exactly from p_was_from to p_was_to
create or replace function lock_play(p_ids uuid[], p_was_from timestamptz, p_was_to timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  perform 1 from bookings where id = any (p_ids) order by id for update;
  select count(*) = cardinality(p_ids) and count(distinct court_id) = 1
      and count(distinct regexp_replace(reference, '^(PC-[A-Z0-9]+)-[0-9]+$', '\1')) = 1
      and bool_and(status in ('confirmed', 'checked_in'))
      and min(starts_at) = p_was_from and max(ends_at) = p_was_to and sum(ends_at - starts_at) = p_was_to - p_was_from
    into ok from bookings where id = any (p_ids);
  if ok is not true then raise exception 'booking_changed' using errcode = 'P0001'; end if;
end $$;

-- Adds time before, after or both. Staff take the money at the counter. For a player (no p_actor) the
-- time is held until the payment comes in, and the payment webhook confirms it like any other booking.
create or replace function extend_play(
  p_actor uuid, p_ids uuid[], p_was_from timestamptz, p_was_to timestamptz, p_from timestamptz, p_to timestamptz,
  p_before numeric, p_after numeric, p_method payment_method, p_hold_minutes int
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  b bookings;
  base text;
  n int;
  grp uuid := gen_random_uuid();
begin
  if p_actor is not null then perform require_staff(p_actor); end if;
  if p_from > p_was_from or p_to < p_was_to or (p_from = p_was_from and p_to = p_was_to) then raise exception 'bad_times' using errcode = 'P0001'; end if;
  perform lock_play(p_ids, p_was_from, p_was_to);
  if p_actor is null and (p_was_to <= now() or (p_from < p_was_from and p_from <= now())) then raise exception 'too_late' using errcode = 'P0001'; end if;

  select * into b from bookings where id = any (p_ids) order by starts_at limit 1;
  base := regexp_replace(b.reference, '^(PC-[A-Z0-9]+)-[0-9]+$', '\1');
  update bookings set status = 'expired'
    where court_id = b.court_id and status in ('held', 'pending_payment') and starts_at < p_to and ends_at > p_from
      and (hold_expires_at < now() or (p_actor is null and reference ~ ('^' || base || '-[0-9]+$'))); -- the player trying again
  select greatest(1, max(substring(reference from '-([0-9]+)$')::int)) into n from bookings where reference ~ ('^' || base || '-[0-9]{1,6}$');
  n := coalesce(n, 1);

  insert into bookings (reference, court_id, customer_id, guest_name, starts_at, ends_at, status, source, hold_expires_at, subtotal, total, checkout_group, checked_in_at, created_by, handled_by)
    select base || '-' || (n + row_number() over (order by t.a)), b.court_id, b.customer_id, b.guest_name, t.a, t.z,
      case when p_actor is null then 'held' else b.status end, (case when p_actor is null then 'online' else 'walk_in' end)::booking_source,
      case when p_actor is null then now() + make_interval(mins => p_hold_minutes) end,
      t.price, t.price, grp, case when p_actor is not null and b.status = 'checked_in' then now() end, p_actor, p_actor
    from (values (p_from, p_was_from, p_before), (p_was_to, p_to, p_after)) t (a, z, price) where t.a < t.z;
  if p_actor is not null then
    insert into payments (checkout_group, provider, method, amount, status, paid_at)
      values (grp, 'counter', p_method, p_before + p_after, 'paid', now());
  end if;
  return grp;
end $$;

-- Takes time off the start, the end or both, up to the day before play. On the day only an owner or manager can.
-- p_totals is what stays paid for each booking in p_ids. The rest is a refund.
create or replace function shorten_play(
  p_actor uuid, p_ids uuid[], p_was_from timestamptz, p_was_to timestamptz, p_from timestamptz, p_to timestamptz, p_totals numeric[]
) returns void
language plpgsql security definer set search_path = public as $$
declare
  actor_role staff_role;
  b bookings;
  pay payments;
  keep numeric;
  i int;
begin
  if p_actor is not null then actor_role := require_staff(p_actor); end if;
  if p_from < p_was_from or p_to > p_was_to or p_from >= p_to or (p_from = p_was_from and p_to = p_was_to)
    or cardinality(p_totals) is distinct from cardinality(p_ids) then raise exception 'bad_times' using errcode = 'P0001'; end if;
  perform lock_play(p_ids, p_was_from, p_was_to);
  if actor_role is distinct from 'owner' and (p_was_from at time zone 'Asia/Manila')::date <= (now() at time zone 'Asia/Manila')::date then
    raise exception 'too_late' using errcode = 'P0001';
  end if;

  for i in 1 .. cardinality(p_ids) loop
    select * into b from bookings where id = p_ids[i];
    keep := p_totals[i];
    if keep is null or keep < 0 or keep > b.total then raise exception 'booking_changed' using errcode = 'P0001'; end if;
    continue when b.starts_at >= p_from and b.ends_at <= p_to; -- untouched
    if b.ends_at <= p_from or b.starts_at >= p_to then
      keep := 0;
      update bookings set status = 'cancelled', handled_by = p_actor where id = b.id;
    else
      update bookings set starts_at = greatest(starts_at, p_from), ends_at = least(ends_at, p_to), handled_by = p_actor,
          discount = case when total > 0 then round(discount * keep / total, 2) else discount end,
          subtotal = keep + case when total > 0 then round(discount * keep / total, 2) else discount end, total = keep
        where id = b.id;
    end if;

    continue when b.total = keep;
    select * into pay from payments where checkout_group = b.checkout_group and status in ('paid', 'partially_refunded') order by created_at desc limit 1;
    if p_actor is not null and pay.provider = 'counter' then
      insert into refunds (payment_id, amount, reason, created_by) values (pay.id, b.total - keep, 'Time taken off ' || b.reference, p_actor);
      update payments set status = (case when (select sum(amount) from refunds where payment_id = pay.id) >= amount then 'refunded' else 'partially_refunded' end)::payment_status where id = pay.id;
    else
      -- Someone still has to send this money back: it shows on the owner's dashboard
      insert into audit_log (actor, action, entity, entity_id, before)
        values (p_actor, 'refund_needed', 'booking', b.id::text, jsonb_build_object('reference', b.reference, 'total', b.total - keep));
    end if;
  end loop;
end $$;

-- Refunds waiting to be sent, and ticking one off
create or replace function staff_refunds(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if require_staff(p_actor) <> 'owner' then raise exception 'needs_manager' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]'::jsonb) from (
    select a.id, a.created_at, coalesce(a.before ->> 'reference', b.reference) as reference, coalesce(b.guest_name, c.full_name, 'Player') as name, coalesce(c.mobile, '') as mobile,
      coalesce((a.before ->> 'total')::numeric, p.amount, 0) as amount, coalesce(p.provider, 'paymongo') as provider
    from audit_log a
    left join lateral (select * from bookings x where x.id::text = a.entity_id or (a.entity = 'checkout_group' and x.checkout_group::text = a.entity_id) limit 1) b on true
    left join customers c on c.id = b.customer_id
    left join lateral (select * from payments y where y.checkout_group = b.checkout_group order by (y.status = 'pending'), y.created_at desc limit 1) p on true
    where a.action = 'refund_needed' and not exists (select 1 from audit_log d where d.action = 'refund_sent' and d.entity_id = a.id::text)
  ) r);
end $$;

create or replace function staff_refund_sent(p_actor uuid, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if require_staff(p_actor) <> 'owner' then raise exception 'needs_manager' using errcode = 'P0001'; end if;
  perform 1 from audit_log where id = p_id and action = 'refund_needed' for update;
  if not found or exists (select 1 from audit_log where action = 'refund_sent' and entity_id = p_id::text) then
    raise exception 'booking_changed' using errcode = 'P0001';
  end if;
  insert into audit_log (actor, action, entity, entity_id) values (p_actor, 'refund_sent', 'audit_log', p_id::text);
end $$;

revoke execute on function lock_play(uuid[], timestamptz, timestamptz), player_bookings(text, text),
  staff_walk_in(uuid, uuid, timestamptz, timestamptz, text, text, text, numeric, payment_method), staff_block(uuid, uuid, timestamptz, timestamptz),
  extend_play(uuid, uuid[], timestamptz, timestamptz, timestamptz, timestamptz, numeric, numeric, payment_method, int),
  shorten_play(uuid, uuid[], timestamptz, timestamptz, timestamptz, timestamptz, numeric[]), staff_refunds(uuid), staff_refund_sent(uuid, bigint)
  from public, anon, authenticated;
grant execute on function player_bookings(text, text),
  staff_walk_in(uuid, uuid, timestamptz, timestamptz, text, text, text, numeric, payment_method), staff_block(uuid, uuid, timestamptz, timestamptz),
  extend_play(uuid, uuid[], timestamptz, timestamptz, timestamptz, timestamptz, numeric, numeric, payment_method, int),
  shorten_play(uuid, uuid[], timestamptz, timestamptz, timestamptz, timestamptz, numeric[]), staff_refunds(uuid), staff_refund_sent(uuid, bigint)
  to service_role;
