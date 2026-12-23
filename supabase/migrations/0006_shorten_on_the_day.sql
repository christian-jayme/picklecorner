-- The front desk can take time off a booking on the day of play too, not only an owner or manager.
-- Players can't shorten at all: every call needs a staff member. Run after 0005_change_times.sql.

-- Takes time off the start, the end or both. Once the day has passed only an owner or manager can.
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
  actor_role := require_staff(p_actor);
  if p_from < p_was_from or p_to > p_was_to or p_from >= p_to or (p_from = p_was_from and p_to = p_was_to)
    or cardinality(p_totals) is distinct from cardinality(p_ids) then raise exception 'bad_times' using errcode = 'P0001'; end if;
  perform lock_play(p_ids, p_was_from, p_was_to);
  if actor_role is distinct from 'owner' and (p_was_from at time zone 'Asia/Manila')::date < (now() at time zone 'Asia/Manila')::date then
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
    if pay.provider = 'counter' then
      insert into refunds (payment_id, amount, reason, created_by) values (pay.id, b.total - keep, 'Time taken off ' || b.reference, p_actor);
      update payments set status = (case when (select sum(amount) from refunds where payment_id = pay.id) >= amount then 'refunded' else 'partially_refunded' end)::payment_status where id = pay.id;
    else
      -- Someone still has to send this money back: it shows on the owner's dashboard
      insert into audit_log (actor, action, entity, entity_id, before)
        values (p_actor, 'refund_needed', 'booking', b.id::text, jsonb_build_object('reference', b.reference, 'total', b.total - keep));
    end if;
  end loop;
end $$;
