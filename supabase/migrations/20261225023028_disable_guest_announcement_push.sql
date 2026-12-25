-- Unsubscribe only announcements for the caller's current installation.
-- Older installations may have an unprefixed device_install_id.
create function public.ndjc_disable_guest_announcement_push(p_store_id text, p_device_install_id text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_client text := auth.uid()::text;
  v_count integer;
begin
  if v_client is null or not coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'Guest authorization required' using errcode = '42501';
  end if;
  if nullif(btrim(p_store_id), '') is null or nullif(btrim(p_device_install_id), '') is null
     or length(p_device_install_id) > 200 then
    raise exception 'Invalid device scope' using errcode = '22023';
  end if;
  delete from public.push_devices d
  where d.store_id = p_store_id and d.client_id = v_client
    and d.audience = 'announcement_subscriber'
    and d.device_install_id in (p_device_install_id, 'guest:' || v_client || ':' || p_device_install_id);
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.ndjc_disable_guest_announcement_push(text,text) from public, anon;
grant execute on function public.ndjc_disable_guest_announcement_push(text,text) to authenticated;
