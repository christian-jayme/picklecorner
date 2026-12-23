-- Tighter rules for front desk accounts. Run after 0001_init.sql.

-- Revenue: only the owner role (owners and managers) can read payment records
drop policy "staff read payments" on payments;
create policy "owners read payments" on payments for select
  using (staff_role_of(auth.uid()) = 'owner');

-- Bookings: everyone on staff can add and update, only owners can delete
drop policy "staff write bookings" on bookings;
create policy "staff add bookings" on bookings for insert
  with check (staff_role_of(auth.uid()) is not null);
create policy "staff update bookings" on bookings for update
  using (staff_role_of(auth.uid()) is not null)
  with check (staff_role_of(auth.uid()) is not null);
create policy "owners delete bookings" on bookings for delete
  using (staff_role_of(auth.uid()) = 'owner');

-- Front desk can't cancel an online booking (that means a refund) or change what was charged
create or replace function guard_front_desk_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if staff_role_of(auth.uid()) = 'front_desk' then
    if old.source = 'online' and new.status is distinct from old.status and new.status not in ('checked_in', 'no_show', 'completed') then
      raise exception 'Ask a manager to cancel an online booking';
    end if;
    if (new.source, new.subtotal, new.discount, new.total) is distinct from (old.source, old.subtotal, old.discount, old.total) then
      raise exception 'Ask a manager to change what a booking was charged';
    end if;
  end if;
  return new;
end $$;
create trigger guard_front_desk_booking before update on bookings
  for each row execute function guard_front_desk_booking();

-- Table access, stated in full so it doesn't depend on the project's defaults.
-- Row level security still decides which rows each person gets.
revoke all on all tables in schema public from anon, authenticated;
grant select on courts, rate_rules, rate_overrides, addons, promotions, public_busy_slots, public_cms to anon, authenticated;
grant select, insert, update, delete on
  staff_users, courts, rate_rules, rate_overrides, addons, customers, promo_codes, promotions, bookings, booking_addons,
  court_blocks, payments, refunds, promo_redemptions, cms_sections, settings, audit_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke execute on function guard_front_desk_booking() from public, anon, authenticated;

-- First owner: in Supabase, open Authentication > Users > Add user, then run this once with that email.
-- Every other account is added from the Staff page.
--
-- insert into staff_users (id, full_name, role)
-- select id, 'Your name', 'owner' from auth.users where email = 'you@example.com';
