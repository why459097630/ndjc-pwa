-- Customer cancellation closes at the booking start. Refund eligibility remains
-- governed by the payment's original notice period in booking_deposit_transition.
create function ndjc_private.guard_customer_booking_start() returns trigger
language plpgsql set search_path = '' as $$
declare
  starts_at timestamptz;
  zone_name text;
  local_start timestamp;
begin
  if new.status = 'cancelled' and new.cancelled_by = 'customer'
     and (old.status is distinct from new.status or old.cancelled_by is distinct from new.cancelled_by) then
    if old.status not in ('pending', 'confirmed') then
      raise exception 'Booking cannot be cancelled' using errcode = '22023';
    end if;
    begin
      local_start := coalesce(old.booking_start_local,
        (old.preferred_date || ' ' || old.preferred_time)::timestamp);
      zone_name := coalesce(nullif(btrim(old.booking_time_zone), ''), 'UTC');
      starts_at := local_start at time zone zone_name;
    exception when invalid_datetime_format or datetime_field_overflow or invalid_parameter_value then
      raise exception 'Booking start is unavailable' using errcode = '22023';
    end;
    if starts_at is null or clock_timestamp() >= starts_at then
      raise exception 'Booking has already started' using errcode = '22023';
    end if;
  end if;
  return new;
end
$$;
revoke all on function ndjc_private.guard_customer_booking_start() from public;
create trigger ndjc_guard_customer_booking_start before update of status, cancelled_by
on public.appointment_requests for each row execute function ndjc_private.guard_customer_booking_start();

-- Preserve the existing summary API for older clients. The original summary
-- checks store and caller access before the payment snapshot is returned.
create function public.ndjc_booking_deposit_summary_v2(p_store_id text, p_ids uuid[])
returns table(booking_id uuid, state text, amount_minor integer, currency text,
              refunded_minor integer, cancel_notice_hours integer)
language sql stable security definer set search_path = '' as $$
  select s.booking_id, s.state, s.amount_minor, s.currency, s.refunded_minor, p.cancel_notice_hours
  from public.ndjc_booking_deposit_summary(p_store_id, p_ids) s
  join public.booking_deposit_payments p on p.booking_id = s.booking_id and p.store_id = p_store_id
$$;
revoke all on function public.ndjc_booking_deposit_summary_v2(text,uuid[]) from public;
grant execute on function public.ndjc_booking_deposit_summary_v2(text,uuid[]) to anon, authenticated, service_role;

-- Published content is immutable. View counts and timestamps may still change.
create function ndjc_private.guard_announcement_content() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status = 'published' and
     row(new.id,new.store_id,new.status,new.cover_url,new.cover_image_variants,new.title,new.title_i18n,new.body,new.body_i18n)
     is distinct from
     row(old.id,old.store_id,old.status,old.cover_url,old.cover_image_variants,old.title,old.title_i18n,old.body,old.body_i18n) then
    raise exception 'Published announcements cannot be edited' using errcode = '22023';
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and nullif(btrim(new.cover_url), '') is null then
    raise exception 'Cover image is required' using errcode = '22023';
  end if;
  return new;
end
$$;
revoke all on function ndjc_private.guard_announcement_content() from public;
create trigger ndjc_guard_announcement_content before insert or update on public.announcements
for each row execute function ndjc_private.guard_announcement_content();
