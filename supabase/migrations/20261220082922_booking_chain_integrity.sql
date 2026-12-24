-- Preserve existing booking history and restrict new bookings at the database boundary.
CREATE OR REPLACE FUNCTION public.ndjc_prepare_booking_interval()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_duration integer;
  v_store_duration integer;
  v_zone text;
  v_enabled boolean;
  v_slots jsonb;
begin
  if tg_op = 'UPDATE' and
     row(new.preferred_date, new.preferred_time) is distinct from row(old.preferred_date, old.preferred_time) then
    if not coalesce(public.can_write_store(old.store_id), false)
       or not (coalesce(public.can_manage_store(old.store_id), false)
               or coalesce(public.can_chat_public_store(old.store_id, old.client_id), false)) then
      raise exception 'Booking access denied' using errcode = '42501';
    end if;
    if old.status not in ('pending', 'confirmed') then
      raise exception 'Booking is not reschedulable' using errcode = '22023';
    end if;
    -- Only the requested date and time may be supplied by the caller.
    if (to_jsonb(new) - array['preferred_date','preferred_time','updated_at'])
       is distinct from (to_jsonb(old) - array['preferred_date','preferred_time','updated_at']) then
      raise exception 'Booking details cannot be changed during rescheduling' using errcode = '22023';
    end if;
    if new.preferred_date is null or new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or new.preferred_time is null or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Invalid booking date or time' using errcode = '22007';
    end if;
    v_slots := public.ndjc_reschedule_slots(old.store_id, old.id);
    if not exists (
      select 1 from jsonb_array_elements(v_slots -> 'days') d
        cross join lateral jsonb_array_elements(d -> 'times') t
      where d ->> 'date' = new.preferred_date and t ->> 'time' = new.preferred_time
        and (t ->> 'available')::boolean
    ) then
      raise exception 'Booking time is no longer available' using errcode = '23P01';
    end if;
    new.booking_duration_minutes := old.booking_duration_minutes;
    new.booking_time_zone := v_slots ->> 'time_zone';
    new.booking_start_local := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
    new.booking_end_local := new.booking_start_local + make_interval(mins => new.booking_duration_minutes);
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if row(new.id, new.store_id, new.client_id, new.customer_name,
           new.customer_contact, new.service_title, new.preferred_date,
           new.preferred_time, new.note, new.source_dish_id,
           new.source_price_snapshot, new.source_image_url_snapshot,
           new.source_category_snapshot, new.source_recommended_snapshot,
           new.booking_start_local, new.booking_end_local,
           new.booking_duration_minutes, new.booking_time_zone)
       is distinct from
       row(old.id, old.store_id, old.client_id, old.customer_name,
           old.customer_contact, old.service_title, old.preferred_date,
           old.preferred_time, old.note, old.source_dish_id,
           old.source_price_snapshot, old.source_image_url_snapshot,
           old.source_category_snapshot, old.source_recommended_snapshot,
           old.booking_start_local, old.booking_end_local,
           old.booking_duration_minutes, old.booking_time_zone) then
      -- The existing foreign key may set source_dish_id to null on dish deletion.
      if not (new.source_dish_id is null and old.source_dish_id is not null
        and row(new.id, new.store_id, new.client_id, new.customer_name,
                new.customer_contact, new.service_title, new.preferred_date,
                new.preferred_time, new.note, new.source_price_snapshot,
                new.source_image_url_snapshot, new.source_category_snapshot,
                new.source_recommended_snapshot, new.booking_start_local,
                new.booking_end_local, new.booking_duration_minutes, new.booking_time_zone)
          is not distinct from
            row(old.id, old.store_id, old.client_id, old.customer_name,
                old.customer_contact, old.service_title, old.preferred_date,
                old.preferred_time, old.note, old.source_price_snapshot,
                old.source_image_url_snapshot, old.source_category_snapshot,
                old.source_recommended_snapshot, old.booking_start_local,
                old.booking_end_local, old.booking_duration_minutes, old.booking_time_zone))
      then
        raise exception 'Booking details cannot be changed through status updates'
          using errcode = '22023';
      end if;
    end if;
    if row(new.status, new.cancelled_by, new.cancelled_at)
         is distinct from row(old.status, old.cancelled_by, old.cancelled_at)
       and not coalesce(public.can_manage_store(old.store_id), false)
       and not (new.status = 'cancelled' and new.cancelled_by = 'system'
                and old.status in ('pending', 'confirmed')
                and current_user in ('service_role', 'postgres')
                and current_setting('role', true) in ('none', 'service_role', 'postgres'))
       and (new.status <> 'cancelled' or new.cancelled_by is distinct from 'customer'
            or old.status not in ('pending', 'confirmed')) then
      raise exception 'Customer may only cancel an active booking' using errcode = '42501';
    end if;
    if old.status = 'cancelled' and old.cancelled_by = 'customer'
       and new.status <> old.status then
      raise exception 'Customer cancelled booking cannot be reopened' using errcode = '22023';
    end if;
    return new;
  end if;

  if new.preferred_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or new.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid booking date or time' using errcode = '22007';
  end if;

  v_slots := public.ndjc_booking_slots(new.store_id, new.source_dish_id);
  if not exists (
    select 1 from jsonb_array_elements(v_slots -> 'days') d
      cross join lateral jsonb_array_elements(d -> 'times') t
    where d ->> 'date' = new.preferred_date
      and t ->> 'time' = new.preferred_time
      and (t ->> 'available')::boolean
  ) then
    raise exception 'Booking time is no longer available' using errcode = '23P01';
  end if;

  select s.default_duration_minutes, s.store_time_zone, s.enabled
    into v_store_duration, v_zone, v_enabled
    from public.appointment_settings s where s.store_id = new.store_id;
  if v_enabled is false then
    raise exception 'Booking is disabled' using errcode = '22023';
  end if;
  v_zone := coalesce(nullif(btrim(v_zone), ''), 'UTC');
  if not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_zone
  ) then
    raise exception 'Invalid store time zone' using errcode = '22023';
  end if;
  if new.source_dish_id is not null then
    select d.booking_duration_minutes into v_duration
      from public.dishes d
      where d.id = new.source_dish_id and d.store_id = new.store_id;
    if not found then
      raise exception 'Booking item is unavailable' using errcode = '22023';
    end if;
  end if;
  new.booking_duration_minutes := coalesce(v_duration, v_store_duration, 30);
  new.booking_time_zone := v_zone;
  new.booking_start_local := (new.preferred_date || ' ' || new.preferred_time)::timestamp;
  new.booking_end_local := new.booking_start_local + make_interval(mins => new.booking_duration_minutes);
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.ndjc_submit_booking(p_request_id uuid, p_payload jsonb)
 RETURNS SETOF appointment_requests
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_store text := p_payload ->> 'store_id';
  v_client text := p_payload ->> 'client_id';
  v_row public.appointment_requests;
  v_employee uuid := nullif(p_payload ->> 'employee_id', '')::uuid;
  v_dish uuid := nullif(p_payload ->> 'source_dish_id', '')::uuid;
begin
  if p_request_id is null or not coalesce(public.can_chat_public_store(v_store, v_client), false)
     or not coalesce(public.can_write_store(v_store), false) then
    raise exception 'Booking access denied' using errcode = '42501';
  end if;
  if nullif(btrim(p_payload ->> 'customer_name'), '') is null
     or nullif(btrim(p_payload ->> 'customer_contact'), '') is null
     or v_dish is null then
    raise exception 'Missing booking details' using errcode = '22023';
  end if;

  -- Serialize retries of the same request before checking availability.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));
  select * into v_row from public.appointment_requests
    where id = p_request_id and store_id = v_store and client_id = v_client;
  if found then
    if v_employee is not null and v_row.employee_id is distinct from v_employee then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
    if row(v_row.customer_name, v_row.customer_contact,
           v_row.preferred_date, v_row.preferred_time, v_row.note, v_row.source_dish_id)
       is distinct from
       row(p_payload ->> 'customer_name', p_payload ->> 'customer_contact',
           p_payload ->> 'preferred_date',
           p_payload ->> 'preferred_time', coalesce(p_payload ->> 'note', ''), v_dish) then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
    return next v_row;
    return;
  end if;

  insert into public.appointment_requests (
    id, store_id, client_id, customer_name, customer_contact, service_title,
    preferred_date, preferred_time, note, source_dish_id, source_price_snapshot,
    source_image_url_snapshot, source_category_snapshot, source_recommended_snapshot, status, employee_id
  ) values (
    p_request_id, v_store, v_client, p_payload ->> 'customer_name',
    p_payload ->> 'customer_contact', p_payload ->> 'service_title',
    p_payload ->> 'preferred_date', p_payload ->> 'preferred_time',
    coalesce(p_payload ->> 'note', ''), nullif(p_payload ->> 'source_dish_id', '')::uuid,
    p_payload ->> 'source_price_snapshot', p_payload ->> 'source_image_url_snapshot',
    p_payload ->> 'source_category_snapshot',
    coalesce((p_payload ->> 'source_recommended_snapshot')::boolean, false), 'pending', v_employee
  ) on conflict (id) do nothing
  returning * into v_row;

  if not found then
    select * into v_row from public.appointment_requests
      where id = p_request_id and store_id = v_store and client_id = v_client;
    if not found or
      row(v_row.customer_name, v_row.customer_contact,
          v_row.preferred_date, v_row.preferred_time, v_row.note, v_row.source_dish_id)
      is distinct from
      row(p_payload ->> 'customer_name', p_payload ->> 'customer_contact',
          p_payload ->> 'preferred_date',
          p_payload ->> 'preferred_time', coalesce(p_payload ->> 'note', ''),
          nullif(p_payload ->> 'source_dish_id', '')::uuid)
    then
      raise exception 'Booking request ID cannot be reused' using errcode = '22023';
    end if;
  end if;
  return next v_row;
end
$function$
;

create function ndjc_private.capture_booking_source() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d public.dishes;
  category_name text;
  image text;
  original_text text;
  discount_text text;
begin
  if new.source_dish_id is null then
    raise exception 'A bookable item is required' using errcode = '22023';
  end if;
  select * into d from public.dishes
    where id = new.source_dish_id and store_id = new.store_id
      and not coalesce(hidden, false) and not coalesce(sold_out, false);
  if not found then
    raise exception 'Booking item is unavailable' using errcode = '22023';
  end if;
  select c.name into category_name from public.categories c
    where c.id = d.category_id and c.store_id = d.store_id;
  select i.image_url into image from public.dish_images i
    where i.dish_id = d.id and i.store_id = d.store_id
    order by i.sort_order nulls last, i.id limit 1;
  original_text := '$' || to_char(coalesce(d.price, 0), 'FM999999999999990.00');
  if d.discount_price > 0 and d.discount_price < d.price then
    discount_text := '$' || to_char(d.discount_price, 'FM999999999999990.00');
  end if;
  new.service_title := d.name;
  new.source_price_snapshot := jsonb_build_object('priceText',coalesce(discount_text,original_text),
    'originalPriceText',original_text,'discountPriceText',discount_text)::text;
  new.source_image_url_snapshot := coalesce(nullif(image,''),nullif(d.image_url,''));
  new.source_category_snapshot := category_name;
  new.source_recommended_snapshot := coalesce(d.recommended,false);
  return new;
end $$;
revoke all on function ndjc_private.capture_booking_source() from public, anon, authenticated;
create trigger aa_ndjc_capture_booking_source before insert on public.appointment_requests
  for each row execute function ndjc_private.capture_booking_source();
