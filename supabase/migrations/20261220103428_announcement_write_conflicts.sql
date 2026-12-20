begin;
alter table public.announcements add column revision bigint not null default 1;

create function ndjc_private.bump_announcement_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if row(new.status,new.cover_url,new.cover_image_variants,new.body,new.body_i18n,new.title,new.title_i18n)
     is distinct from
     row(old.status,old.cover_url,old.cover_image_variants,old.body,old.body_i18n,old.title,old.title_i18n) then
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  else
    new.revision := old.revision;
  end if;
  return new;
end $$;
create trigger ndjc_announcement_revision before update on public.announcements
for each row execute function ndjc_private.bump_announcement_revision();
revoke all on function ndjc_private.bump_announcement_revision() from public;

create function public.ndjc_save_announcement_draft(
  p_store text, p_id uuid, p_cover text, p_variants jsonb, p_body text, p_expected bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.announcements;
begin
  if auth.uid() is null or not public.can_manage_store(p_store) or not public.can_write_store(p_store) then
    raise exception 'Announcement write denied' using errcode = '42501';
  end if;
  if p_id is null or nullif(btrim(p_cover),'') is null then
    raise exception 'Cover and ID are required' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into a from public.announcements where id = p_id for update;
  if not found then
    if p_expected is not null then raise exception 'Draft was removed' using errcode = '40001'; end if;
    insert into public.announcements(id,store_id,cover_url,cover_image_variants,title_i18n,body,body_i18n,status,updated_at)
    values(p_id,p_store,p_cover,p_variants,'{}',coalesce(btrim(p_body),''),
      jsonb_build_object('default',coalesce(btrim(p_body),'')),'draft',clock_timestamp()) returning * into a;
  else
    if a.store_id <> p_store then raise exception 'Announcement write denied' using errcode = '42501'; end if;
    if a.status <> 'draft' then raise exception 'Announcement already published' using errcode = '40001'; end if;
    if a.cover_url is not distinct from p_cover and a.cover_image_variants is not distinct from p_variants
       and coalesce(a.body,'') = coalesce(btrim(p_body),'') then return to_jsonb(a); end if;
    if p_expected is null or a.revision <> p_expected then
      raise exception 'Draft changed on another device' using errcode = '40001';
    end if;
    update public.announcements set cover_url=p_cover,cover_image_variants=p_variants,
      body=coalesce(btrim(p_body),''),body_i18n=jsonb_build_object('default',coalesce(btrim(p_body),''))
      where id=p_id returning * into a;
  end if;
  return to_jsonb(a);
end $$;

create function public.ndjc_publish_announcement_checked(
  p_store text, p_id uuid, p_cover text, p_variants jsonb, p_body text,
  p_origin text, p_environment text, p_expected bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.announcements;
begin
  if auth.uid() is null or not public.can_manage_store(p_store) or not public.can_write_store(p_store) then
    raise exception 'Announcement write denied' using errcode = '42501';
  end if;
  if p_id is null then raise exception 'ID is required' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into a from public.announcements where id=p_id for update;
  if found then
    if a.store_id <> p_store then raise exception 'Announcement write denied' using errcode = '42501'; end if;
    if a.status = 'published' then
      if a.cover_url is distinct from p_cover or a.cover_image_variants is distinct from p_variants
         or coalesce(a.body,'') <> coalesce(btrim(p_body),'') then
        raise exception 'Already published with different content' using errcode = '40001';
      end if;
    elsif a.status <> 'draft' or p_expected is null or a.revision <> p_expected then
      raise exception 'Draft changed on another device' using errcode = '40001';
    end if;
  elsif p_expected is not null then
    raise exception 'Draft was removed' using errcode = '40001';
  end if;
  return public.ndjc_publish_announcement(p_store,p_id,p_cover,p_variants,p_body,p_origin,p_environment);
end $$;

create function public.ndjc_delete_announcement_drafts(p_store text, p_items jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare item jsonb; n integer;
begin
  if auth.uid() is null or not public.can_manage_store(p_store) or not public.can_write_store(p_store) then
    raise exception 'Announcement write denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'Invalid draft list' using errcode='22023'; end if;
  for item in select value from jsonb_array_elements(p_items) order by value->>'id' loop
    perform pg_advisory_xact_lock(hashtextextended(item->>'id',0));
    delete from public.announcements where store_id=p_store and id=(item->>'id')::uuid
      and status='draft' and revision=(item->>'revision')::bigint;
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'Draft changed or was removed' using errcode='40001'; end if;
  end loop;
  return true;
end $$;

revoke all on function public.ndjc_save_announcement_draft(text,uuid,text,jsonb,text,bigint),
  public.ndjc_publish_announcement_checked(text,uuid,text,jsonb,text,text,text,bigint),
  public.ndjc_delete_announcement_drafts(text,jsonb) from public, anon;
grant execute on function public.ndjc_save_announcement_draft(text,uuid,text,jsonb,text,bigint),
  public.ndjc_publish_announcement_checked(text,uuid,text,jsonb,text,text,text,bigint),
  public.ndjc_delete_announcement_drafts(text,jsonb) to authenticated;
revoke execute on function public.ndjc_publish_announcement(text,uuid,text,jsonb,text,text,text) from authenticated;
revoke insert, update, delete on public.announcements from public, anon, authenticated;
commit;
