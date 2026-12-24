-- Ignore employee IDs supplied at creation, including direct inserts from older clients.
-- This trigger runs before a_ndjc_employee_booking, which validates and assigns the employee.
create function ndjc_private.clear_new_booking_employee()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.employee_id := null;
  return new;
end
$$;

revoke all on function ndjc_private.clear_new_booking_employee() from public, anon, authenticated;
create trigger a0_ndjc_automatic_employee
before insert on public.appointment_requests
for each row execute function ndjc_private.clear_new_booking_employee();

-- Employee selection is not part of a guest's idempotent booking request.
CREATE OR REPLACE FUNCTION public.ndjc_submit_booking(p_request_id uuid, p_payload jsonb)
 RETURNS SETOF appointment_requests
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_store text := p_payload ->> 'store_id';
  v_client text := p_payload ->> 'client_id';
  v_row public.appointment_requests;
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
    coalesce((p_payload ->> 'source_recommended_snapshot')::boolean, false), 'pending', null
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
