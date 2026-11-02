update storage.buckets set file_size_limit=5242880 where id='portfolio';
create or replace function private.storage_size_allowed(bucket text, meta jsonb) returns boolean
language sql immutable set search_path='' as $$
 select case when bucket<>'portfolio' or coalesce(meta->>'size',meta->>'contentLength') is null then true
 else coalesce(case when meta->>'mimetype'='application/pdf' then coalesce(meta->>'size',meta->>'contentLength')::numeric <=5242880
                    else coalesce(meta->>'size',meta->>'contentLength')::numeric <=2097152 end,false) end
$$;
revoke all on function private.storage_size_allowed(text,jsonb) from public;
grant execute on function private.storage_size_allowed(text,jsonb) to authenticated,service_role;
alter policy gigwura_storage_insert on storage.objects with check(private.storage_can_write(bucket_id,name) and private.storage_size_allowed(bucket_id,metadata));
alter policy gigwura_storage_update on storage.objects with check(bucket_id in('avatars','portfolio','service-media','job-attachments') and private.storage_can_write(bucket_id,name) and private.storage_size_allowed(bucket_id,metadata));
