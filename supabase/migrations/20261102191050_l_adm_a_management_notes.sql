-- Only trusted server callers may invoke these functions. No auth table grants.
create function private.admin_directory(actor uuid)
returns table(id uuid, email text, scopes jsonb)
language plpgsql security definer set search_path='' as $$
begin
  if not exists (select 1 from auth.users a join public.users u on u.id=a.id where a.id=actor and u.status='active' and a.raw_app_meta_data->>'role'='admin' and a.raw_app_meta_data->'admin_scopes' @> '["super"]'::jsonb) then
    raise exception 'FORBIDDEN' using errcode='42501';
  end if;
  return query select a.id, a.email::text, a.raw_app_meta_data->'admin_scopes' from auth.users a where a.raw_app_meta_data->>'role'='admin' order by a.id;
end $$;
revoke all on function private.admin_directory(uuid) from public, anon, authenticated;
grant execute on function private.admin_directory(uuid) to service_role;

create function private.set_admin_scopes(actor uuid, target uuid, requested text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(716732, 1);
  if not exists (select 1 from auth.users a join public.users u on u.id=a.id where a.id=actor and u.status='active' and a.raw_app_meta_data->>'role'='admin' and a.raw_app_meta_data->'admin_scopes' @> '["super"]'::jsonb) then
    raise exception 'FORBIDDEN' using errcode='42501';
  end if;
  if requested is null or array_position(requested,null) is not null or not requested <@ array['support','moderation','finance','super']::text[] then raise exception 'VALIDATION'; end if;
  select raw_app_meta_data into previous from auth.users where id=target for update;
  if not found then raise exception 'VALIDATION'; end if;
  if previous->>'role'='admin' and previous->'admin_scopes' @> '["super"]'::jsonb and not ('super'=any(requested)) and not exists (
    select 1 from auth.users a join public.users u on u.id=a.id where a.id<>target and u.status='active' and a.raw_app_meta_data->>'role'='admin' and a.raw_app_meta_data->'admin_scopes' @> '["super"]'::jsonb
  ) then raise exception 'LAST_SUPER'; end if;
  update auth.users set raw_app_meta_data=(coalesce(raw_app_meta_data,'{}'::jsonb)-'role'-'admin_scopes') || case when cardinality(requested)=0 then '{}'::jsonb else jsonb_build_object('role','admin','admin_scopes',to_jsonb(requested)) end, updated_at=now() where id=target;
  return jsonb_build_object('scopes', coalesce(previous->'admin_scopes','[]'::jsonb));
end $$;
revoke all on function private.set_admin_scopes(uuid,uuid,text[]) from public, anon, authenticated;
grant execute on function private.set_admin_scopes(uuid,uuid,text[]) to service_role;
create trigger admin_notes_immutable before update or delete on public.admin_notes for each row execute function private.append_only();
