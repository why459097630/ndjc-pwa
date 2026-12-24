-- Server-owned versions for independently edited booking settings.
create function ndjc_private.touch_booking_settings_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end $$;
revoke all on function ndjc_private.touch_booking_settings_version() from public, anon, authenticated;
create trigger ndjc_employee_version before update on public.store_employees
  for each row execute function ndjc_private.touch_booking_settings_version();
create trigger ndjc_appointment_settings_version before update on public.appointment_settings
  for each row execute function ndjc_private.touch_booking_settings_version();
create trigger ndjc_deposit_settings_version before update on public.booking_deposit_settings
  for each row execute function ndjc_private.touch_booking_settings_version();

create function public.ndjc_save_deposit_settings_versioned(p_store_id text, p_enabled boolean,
  p_currency text, p_notice integer, p_services jsonb, p_expected_version timestamptz)
returns void language plpgsql set search_path = '' as $$
declare actual timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('deposit-settings:' || p_store_id, 0));
  select updated_at into actual from public.booking_deposit_settings where store_id=p_store_id for update;
  if actual is distinct from p_expected_version then
    raise exception 'Deposit settings changed on another device' using errcode='40001';
  end if;
  perform public.ndjc_save_deposit_settings(p_store_id,p_enabled,p_currency,p_notice,p_services);
end $$;
revoke all on function public.ndjc_save_deposit_settings_versioned(text,boolean,text,integer,jsonb,timestamptz)
  from public,anon,authenticated;
grant execute on function public.ndjc_save_deposit_settings_versioned(text,boolean,text,integer,jsonb,timestamptz)
  to service_role;
