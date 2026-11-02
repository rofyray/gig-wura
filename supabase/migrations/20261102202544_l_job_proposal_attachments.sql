-- Scope proposal uploads to job/user/file. Restrictive guards narrow the old generic
-- Storage policies for this bucket without changing permissions on any other bucket.
create or replace function private.job_attachment_write(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select cardinality(storage.foldername(object_name))=2
 and (storage.foldername(object_name))[2]=(select auth.uid())::text
 and exists(select 1 from public.users u where u.id=(select auth.uid()) and u.status='active')
 and exists(
  select 1 from public.jobs j
  where j.id::text=(storage.foldername(object_name))[1]
  and (
   (j.client_id=(select auth.uid()) and j.status='draft')
   or (j.status='open' and j.client_id<>(select auth.uid())
    and exists(select 1 from public.freelancer_profiles f where f.user_id=(select auth.uid()) and f.published)
    and exists(select 1 from public.users c where c.id=j.client_id and c.status='active')
    and (j.visibility='public' or exists(select 1 from public.job_invites i where i.job_id=j.id and i.freelancer_id=(select auth.uid())))
    and not exists(select 1 from public.blocks b where (b.blocker_id=j.client_id and b.blocked_id=(select auth.uid())) or (b.blocked_id=j.client_id and b.blocker_id=(select auth.uid())))
    and not exists(select 1 from public.proposals p where p.job_id=j.id and p.freelancer_id=(select auth.uid()) and p.status not in('submitted','shortlisted'))
   )
  )
 )
$$;
create or replace function private.job_attachment_read(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select cardinality(storage.foldername(object_name))=2
 and exists(select 1 from public.users u where u.id=(select auth.uid()) and u.status='active')
 and exists(
  select 1 from public.jobs j where j.id::text=(storage.foldername(object_name))[1]
  and (
   j.client_id=(select auth.uid())
   or (
    ((storage.foldername(object_name))[2]=(select auth.uid())::text or (storage.foldername(object_name))[2]=j.client_id::text)
    and (
     exists(select 1 from public.proposals p where p.job_id=j.id and p.freelancer_id=(select auth.uid()))
     or (j.status='open'
      and exists(select 1 from public.freelancer_profiles f where f.user_id=(select auth.uid()) and f.published)
      and (j.visibility='public' or exists(select 1 from public.job_invites i where i.job_id=j.id and i.freelancer_id=(select auth.uid())))
      and not exists(select 1 from public.blocks b where (b.blocker_id=j.client_id and b.blocked_id=(select auth.uid())) or (b.blocked_id=j.client_id and b.blocker_id=(select auth.uid())))
     )
    )
   )
  )
 )
$$;
revoke all on function private.job_attachment_write(text),private.job_attachment_read(text) from public;
grant execute on function private.job_attachment_write(text),private.job_attachment_read(text) to authenticated;
create policy l_job_attachment_select_guard on storage.objects as restrictive for select to authenticated using(bucket_id<>'job-attachments' or private.job_attachment_read(name));
create policy l_job_attachment_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'job-attachments' or private.job_attachment_write(name));
create policy l_job_attachment_update_guard on storage.objects as restrictive for update to authenticated using(bucket_id<>'job-attachments' or private.job_attachment_write(name)) with check(bucket_id<>'job-attachments' or private.job_attachment_write(name));
create policy l_job_attachment_delete_guard on storage.objects as restrictive for delete to authenticated using(bucket_id<>'job-attachments' or private.job_attachment_write(name));
create policy l_job_attachment_read on storage.objects for select to authenticated using(bucket_id='job-attachments' and private.job_attachment_read(name));
create policy l_job_attachment_insert on storage.objects for insert to authenticated with check(bucket_id='job-attachments' and private.job_attachment_write(name) and private.storage_size_allowed(bucket_id,metadata));
create policy l_job_attachment_update on storage.objects for update to authenticated using(bucket_id='job-attachments' and private.job_attachment_write(name)) with check(bucket_id='job-attachments' and private.job_attachment_write(name) and private.storage_size_allowed(bucket_id,metadata));
create policy l_job_attachment_delete on storage.objects for delete to authenticated using(bucket_id='job-attachments' and private.job_attachment_write(name));
