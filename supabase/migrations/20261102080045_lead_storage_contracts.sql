-- Bucket limits are enforced by Storage as well as by upload-signing actions.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',true,2097152,array['image/jpeg','image/png','image/webp']),
 ('portfolio','portfolio',true,2097152,array['image/jpeg','image/png','image/webp','application/pdf']),
 ('service-media','service-media',true,5242880,array['image/jpeg','image/png','image/webp','application/pdf']),
 ('contract-files','contract-files',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','video/mp4']),
 ('job-attachments','job-attachments',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv']),
 ('credentials','credentials',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf']),
 ('dispute-evidence','dispute-evidence',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','video/mp4'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- Narrow definer helpers avoid policy recursion and exposing private base rows.
-- Compare UUIDs as text so malformed object paths fail closed, rather than cast-error.
create function private.storage_can_write(bucket text, object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null
 and not public.is_suspended((select auth.uid()))
 and cardinality(storage.foldername(object_name)) >= 1
 and case bucket
 when 'avatars' then (storage.foldername(object_name))[1]=(select auth.uid())::text
 when 'portfolio' then (storage.foldername(object_name))[1]=(select auth.uid())::text
 when 'credentials' then (storage.foldername(object_name))[1]=(select auth.uid())::text
 when 'service-media' then exists(select 1 from public.services where id::text=(storage.foldername(object_name))[1] and freelancer_id=(select auth.uid()))
 when 'contract-files' then exists(select 1 from public.contracts where id::text=(storage.foldername(object_name))[1] and (select auth.uid()) in(client_id,freelancer_id))
 when 'job-attachments' then exists(select 1 from public.jobs where id::text=(storage.foldername(object_name))[1] and client_id=(select auth.uid()))
 when 'dispute-evidence' then exists(select 1 from public.disputes d join public.contracts c on c.id=d.contract_id where d.id::text=(storage.foldername(object_name))[1] and (select auth.uid()) in(c.client_id,c.freelancer_id))
 else false end
$$;
create function private.storage_can_read(bucket text, object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select case bucket
 when 'avatars' then true
 when 'portfolio' then (storage.foldername(object_name))[1]=(select auth.uid())::text or exists(select 1 from public.freelancer_profiles f join public.users u on u.id=f.user_id where f.user_id::text=(storage.foldername(object_name))[1] and f.published and u.status='active')
 when 'service-media' then exists(select 1 from public.services s where s.id::text=(storage.foldername(object_name))[1] and (s.status='published' or s.freelancer_id=(select auth.uid())))
 when 'contract-files' then exists(select 1 from public.contracts where id::text=(storage.foldername(object_name))[1] and (select auth.uid()) in(client_id,freelancer_id))
 when 'job-attachments' then exists(select 1 from public.jobs j where j.id::text=(storage.foldername(object_name))[1] and (j.client_id=(select auth.uid()) or exists(select 1 from public.job_invites i where i.job_id=j.id and i.freelancer_id=(select auth.uid())) or exists(select 1 from public.proposals p where p.job_id=j.id and p.freelancer_id=(select auth.uid()))))
 when 'dispute-evidence' then public.is_admin() or exists(select 1 from public.disputes d join public.contracts c on c.id=d.contract_id where d.id::text=(storage.foldername(object_name))[1] and (select auth.uid()) in(c.client_id,c.freelancer_id))
 else false end
$$;
revoke all on function private.storage_can_write(text,text),private.storage_can_read(text,text) from public;
grant execute on function private.storage_can_write(text,text) to authenticated,service_role;
grant execute on function private.storage_can_read(text,text) to anon,authenticated,service_role;
create policy gigwura_storage_read on storage.objects for select to anon,authenticated using(private.storage_can_read(bucket_id,name));
create policy gigwura_storage_insert on storage.objects for insert to authenticated with check(private.storage_can_write(bucket_id,name));
-- Deliveries, credentials and dispute evidence are immutable to browsers.
create policy gigwura_storage_update on storage.objects for update to authenticated
 using(bucket_id in('avatars','portfolio','service-media','job-attachments') and private.storage_can_write(bucket_id,name))
 with check(bucket_id in('avatars','portfolio','service-media','job-attachments') and private.storage_can_write(bucket_id,name));
create policy gigwura_storage_delete on storage.objects for delete to authenticated
 using(bucket_id in('avatars','portfolio','service-media','job-attachments') and private.storage_can_write(bucket_id,name));
