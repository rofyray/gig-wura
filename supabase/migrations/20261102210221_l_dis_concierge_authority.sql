-- Server-only narrow Auth lookups. No role receives SELECT on auth.users.
create function private.concierge_ops_recipient(address text) returns uuid
language sql stable security definer set search_path='' as $$
 select u.id from public.users u join auth.users a on a.id=u.id
 where lower(a.email)=lower(address) and lower(u.email)=lower(address) and u.status='active' and a.raw_app_meta_data->>'role'='admin'
 and (a.raw_app_meta_data->'admin_scopes' ? 'support' or a.raw_app_meta_data->'admin_scopes' ? 'super')
 order by u.id limit 1
$$;
create function private.concierge_is_support_admin(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.users u join auth.users a on a.id=u.id
 where u.id=target and u.status='active' and a.raw_app_meta_data->>'role'='admin'
 and (a.raw_app_meta_data->'admin_scopes' ? 'support' or a.raw_app_meta_data->'admin_scopes' ? 'super'))
$$;
create function private.claim_concierge_request(request_id uuid,actor uuid) returns uuid
language sql security definer set search_path='' as $$
 update public.concierge_requests r set client_id=actor
 where r.id=request_id and r.client_id is null and exists(
 select 1 from auth.users a join public.users u on u.id=a.id where a.id=actor and u.status='active'
 and ((a.email_confirmed_at is not null and lower(a.email)=lower(r.contact->>'email') and r.contact->>'email'<>'')
 or (a.phone_confirmed_at is not null and '+'||ltrim(a.phone,'+')=r.contact->>'phone' and r.contact->>'phone'<>'')))
 returning r.id
$$;
revoke all on function private.concierge_ops_recipient(text),private.concierge_is_support_admin(uuid),private.claim_concierge_request(uuid,uuid) from public,anon,authenticated;
grant execute on function private.concierge_ops_recipient(text),private.concierge_is_support_admin(uuid),private.claim_concierge_request(uuid,uuid) to service_role;
