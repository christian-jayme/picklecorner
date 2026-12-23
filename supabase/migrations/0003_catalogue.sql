-- Prices and vouchers edited in the staff portal. Run after 0002_staff_access.sql.

alter table promo_codes add column is_public boolean not null default false; -- advertised on the landing page
create index bookings_promo_idx on bookings (promo_code_id) where promo_code_id is not null;

-- A checkout counts as one use from the moment its slots are held until the hold lapses or it's cancelled
create or replace function promo_uses(code_id uuid, except_group uuid default null) returns int
language sql stable security invoker set search_path = public as $$
  select count(distinct checkout_group)::int from bookings
  where promo_code_id = code_id
    and checkout_group is distinct from except_group
    and (status not in ('held', 'pending_payment', 'cancelled', 'expired')
      or (status in ('held', 'pending_payment') and hold_expires_at > now()))
$$;

create view promo_codes_with_uses with (security_invoker = true) as
  select *, promo_uses(id) as uses from promo_codes;

-- Locks the code first, so two players can't both take the last use
create or replace function guard_promo_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare max_uses int;
begin
  select usage_limit into max_uses from promo_codes where id = new.promo_code_id for update;
  if max_uses is not null and promo_uses(new.promo_code_id, new.checkout_group) >= max_uses then
    raise exception 'promo_used_up' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger guard_promo_limit before insert on bookings
  for each row when (new.promo_code_id is not null) execute function guard_promo_limit();

-- Publishes the whole price list in one step, so players never see half of an edit.
-- The standard rate is the row with priority 0: it can change price but can't be removed.
create or replace function save_rates(categories jsonb, standard_price numeric) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if staff_role_of(auth.uid()) is distinct from 'owner' then
    raise exception 'Only an owner or manager can change prices' using errcode = '42501';
  end if;
  delete from rate_rules
    where priority > 0 and id not in (select (c ->> 'id')::uuid from jsonb_array_elements(categories) c);
  insert into rate_rules (id, label, weekdays, start_minute, end_minute, price_per_hour, court_id, active, priority)
    select (c ->> 'id')::uuid, c ->> 'label',
      array(select jsonb_array_elements_text(c -> 'weekdays')::int),
      (c ->> 'startMinute')::int, (c ->> 'endMinute')::int, (c ->> 'pricePerHour')::numeric,
      (c ->> 'courtId')::uuid, (c ->> 'active')::boolean,
      case when c ->> 'courtId' is null then 1 else 2 end -- a one-court price beats an all-courts one
    from jsonb_array_elements(categories) c
  on conflict (id) do update set
    label = excluded.label, weekdays = excluded.weekdays, start_minute = excluded.start_minute, end_minute = excluded.end_minute,
    price_per_hour = excluded.price_per_hour, court_id = excluded.court_id, active = excluded.active, priority = excluded.priority
  where rate_rules.priority > 0;
  update rate_rules set price_per_hour = standard_price where priority = 0;
end $$;

revoke all on promo_codes_with_uses from public, anon, authenticated;
grant select on promo_codes_with_uses to authenticated, service_role;
revoke execute on function promo_uses(uuid, uuid), save_rates(jsonb, numeric), guard_promo_limit() from public, anon, authenticated;
grant execute on function promo_uses(uuid, uuid) to authenticated, service_role;
grant execute on function save_rates(jsonb, numeric) to authenticated;
