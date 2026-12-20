-- Maintain an exact server version and preserve existing translations on profile edits.
update public.store_profiles set updated_at = clock_timestamp() where updated_at is null;

create or replace function public.ndjc_guard_store_profile_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at := clock_timestamp();
    new.title_i18n := coalesce(new.title_i18n, '{}'::jsonb) || jsonb_build_object('default', coalesce(new.title, ''));
    new.subtitle_i18n := coalesce(new.subtitle_i18n, '{}'::jsonb) || jsonb_build_object('default', coalesce(new.subtitle, ''));
    new.description_i18n := coalesce(new.description_i18n, '{}'::jsonb) || jsonb_build_object('default', coalesce(new.description, ''));
    new.address_i18n := coalesce(new.address_i18n, '{}'::jsonb) || jsonb_build_object('default', coalesce(new.address, ''));
    new.hours_i18n := coalesce(new.hours_i18n, '{}'::jsonb) || jsonb_build_object('default', coalesce(new.hours, ''));
    new.business_status_i18n := coalesce(new.business_status_i18n, '{}'::jsonb) || jsonb_build_object('default', coalesce(new.business_status, ''));
  else
    new.updated_at := greatest(clock_timestamp(), coalesce(old.updated_at, '-infinity'::timestamptz) + interval '1 microsecond');
    new.title_i18n := coalesce(old.title_i18n, '{}'::jsonb) || coalesce(new.title_i18n, '{}'::jsonb);
    new.subtitle_i18n := coalesce(old.subtitle_i18n, '{}'::jsonb) || coalesce(new.subtitle_i18n, '{}'::jsonb);
    new.description_i18n := coalesce(old.description_i18n, '{}'::jsonb) || coalesce(new.description_i18n, '{}'::jsonb);
    new.address_i18n := coalesce(old.address_i18n, '{}'::jsonb) || coalesce(new.address_i18n, '{}'::jsonb);
    new.hours_i18n := coalesce(old.hours_i18n, '{}'::jsonb) || coalesce(new.hours_i18n, '{}'::jsonb);
    new.business_status_i18n := coalesce(old.business_status_i18n, '{}'::jsonb) || coalesce(new.business_status_i18n, '{}'::jsonb);
    if new.title is distinct from old.title then
      new.title_i18n := new.title_i18n || jsonb_build_object('default', coalesce(new.title, ''));
    end if;
    if new.subtitle is distinct from old.subtitle then
      new.subtitle_i18n := new.subtitle_i18n || jsonb_build_object('default', coalesce(new.subtitle, ''));
    end if;
    if new.description is distinct from old.description then
      new.description_i18n := new.description_i18n || jsonb_build_object('default', coalesce(new.description, ''));
    end if;
    if new.address is distinct from old.address then
      new.address_i18n := new.address_i18n || jsonb_build_object('default', coalesce(new.address, ''));
    end if;
    if new.hours is distinct from old.hours then
      new.hours_i18n := new.hours_i18n || jsonb_build_object('default', coalesce(new.hours, ''));
    end if;
    if new.business_status is distinct from old.business_status then
      new.business_status_i18n := new.business_status_i18n || jsonb_build_object('default', coalesce(new.business_status, ''));
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.ndjc_guard_store_profile_version() from public, anon, authenticated;
create trigger ndjc_store_profile_version
before insert or update on public.store_profiles
for each row execute function public.ndjc_guard_store_profile_version();
