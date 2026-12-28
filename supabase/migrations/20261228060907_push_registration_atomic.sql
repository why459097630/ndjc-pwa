-- Called only by the authenticated Edge registration bridge. Serialize each
-- store/audience/conversation scope across both unique indexes.
create function public.ndjc_register_push_device(p_row jsonb, p_raw_install_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.push_devices;
  by_token public.push_devices;
  by_device public.push_devices;
  v_store text := nullif(btrim(p_row->>'store_id'), '');
  v_audience text := p_row->>'audience';
  v_conversation text := nullif(p_row->>'conversation_id', '');
  v_token text := nullif(p_row->>'token', '');
  v_install text := nullif(p_row->>'device_install_id', '');
  v_client text := nullif(p_row->>'client_id', '');
  v_merchant text := nullif(p_row->>'merchant_id', '');
begin
  if v_store is null or v_token is null or v_install is null or
     nullif(p_raw_install_id, '') is null or length(p_raw_install_id) > 200 or
     v_audience is null or v_audience not in ('chat_client','appointment_client','announcement_subscriber','chat_merchant','appointment_merchant') or
     (v_audience in ('chat_client','appointment_client','announcement_subscriber') and
       (v_client is null or v_install <> 'guest:' || v_client || ':' || p_raw_install_id)) or
     (v_audience in ('chat_merchant','appointment_merchant') and
       (v_merchant is null or v_install <> p_raw_install_id or not exists (
         select 1 from public.store_memberships m where m.store_id=v_store
           and m.auth_user_id::text=v_merchant and m.is_active=true)))
  then raise exception 'Invalid push registration scope' using errcode='42501'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    pg_catalog.jsonb_build_array(v_store,v_audience,coalesce(v_conversation,'__GLOBAL__'))::text, 0));

  select * into by_token from public.push_devices d
    where d.store_id=v_store and d.audience=v_audience and d.token=v_token
      and d.conversation_scope=coalesce(v_conversation,'__GLOBAL__') for update;
  select * into by_device from public.push_devices d
    where d.store_id=v_store and d.audience=v_audience and d.device_install_id=v_install
      and d.conversation_scope=coalesce(v_conversation,'__GLOBAL__') for update;

  -- A browser may obtain a new anonymous identity while retaining its
  -- subscription and installation ID. Never transfer an unrelated install.
  if by_token.id is not null and not coalesce((
      (v_client is not null and by_token.client_id=v_client) or
      (v_merchant is not null and by_token.merchant_id=v_merchant) or
      (v_client is not null and by_token.client_id is not null and
       by_token.device_install_id='guest:' || by_token.client_id || ':' || p_raw_install_id)
  ), false) then raise exception 'Push subscription belongs to another installation' using errcode='23505'; end if;

  if by_device.id is not null and by_token.id is not null and by_device.id <> by_token.id then
    -- The current installation's previous token is obsolete.
    delete from public.push_devices where id=by_device.id;
  end if;

  if by_token.id is not null or by_device.id is not null then
    update public.push_devices set
      token=v_token, device_install_id=v_install, client_id=v_client, merchant_id=v_merchant,
      platform=p_row->>'platform', app_version=p_row->>'app_version',
      app_origin=p_row->>'app_origin', app_environment=p_row->>'app_environment',
      updated_at=now(), last_seen_at=now()
      where id=coalesce(by_token.id,by_device.id) returning * into r;
  else
    insert into public.push_devices(store_id,audience,token,device_install_id,conversation_id,
      client_id,merchant_id,platform,app_version,app_origin,app_environment,updated_at,last_seen_at)
    values(v_store,v_audience,v_token,v_install,v_conversation,v_client,v_merchant,
      p_row->>'platform',p_row->>'app_version',p_row->>'app_origin',p_row->>'app_environment',now(),now())
    returning * into r;
  end if;
  return jsonb_build_object('id',r.id,'store_id',r.store_id,'audience',r.audience,
    'client_id',r.client_id,'merchant_id',r.merchant_id,'conversation_id',r.conversation_id,
    'platform',r.platform,'app_origin',r.app_origin,'app_environment',r.app_environment,
    'updated_at',r.updated_at,'last_seen_at',r.last_seen_at);
end $$;
revoke all on function public.ndjc_register_push_device(jsonb,text) from public, anon, authenticated;
grant execute on function public.ndjc_register_push_device(jsonb,text) to service_role;
