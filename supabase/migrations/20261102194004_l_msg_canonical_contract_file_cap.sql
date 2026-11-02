-- UUID roots differing only in letter case share one quota and advisory lock.
-- Existing object names stay unchanged; uploads now sign canonical contract IDs.
-- Finalization-time enforcement also covers direct and concurrent signed uploads.
-- Never modify Storage metadata ourselves: the Storage API owns object writes.
create or replace function private.enforce_contract_file_cap() returns trigger
language plpgsql security definer set search_path='' as $$
declare contract_key text; existing_count integer; previous_id uuid;
begin
  if new.bucket_id <> 'contract-files' then return new; end if;
  contract_key := lower(split_part(new.name,'/',1));
  if tg_op = 'UPDATE' then
    if old.bucket_id = new.bucket_id and lower(split_part(old.name,'/',1)) = contract_key then
      return new;
    end if;
    previous_id := old.id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('contract-files:' || contract_key,0));
  -- Storage upserts run INSERT triggers before conflict handling. Replacing an
  -- existing object consumes no additional slot, including at exactly 200.
  if tg_op = 'INSERT' and exists(select 1 from storage.objects where bucket_id=new.bucket_id and name=new.name) then
    return new;
  end if;
  select count(*) into existing_count from storage.objects
    where bucket_id='contract-files' and lower(split_part(name,'/',1))=contract_key
      and (previous_id is null or id <> previous_id);
  if existing_count >= 200 then
    raise exception 'CONTRACT_FILE_LIMIT' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function private.enforce_contract_file_cap() from public,anon,authenticated;
