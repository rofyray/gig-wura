-- Storage authorizes a placeholder before reading the body. Its installed local
-- uploader does not safely drain every early RLS size rejection. Authorize the
-- ownership check first, then enforce measured size on the final metadata write.
-- A trigger also protects service-role/signed uploads whose final write bypasses RLS.
create or replace function private.storage_size_allowed(bucket text, meta jsonb) returns boolean
language sql immutable set search_path='' as $$
 select case when bucket<>'portfolio' or meta->>'size' is null then true
 else (meta->>'size')::numeric >=0
  and (meta->>'size')::numeric <= case when meta->>'mimetype'='application/pdf' then 5242880 else 2097152 end
 end
$$;
create function private.enforce_portfolio_size() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.bucket_id='portfolio' and new.metadata->>'size' is not null then
  if not ((new.metadata->>'size')::numeric >=0 and
    (new.metadata->>'size')::numeric <= case when new.metadata->>'mimetype'='application/pdf' then 5242880 else 2097152 end)
  then raise exception 'PORTFOLIO_SIZE_LIMIT' using errcode='22003'; end if;
 end if;
 return new;
end
$$;
revoke all on function private.enforce_portfolio_size() from public;
-- Supabase grants TRIGGER on objects to postgres; it retains ownership of the table.
create trigger gigwura_portfolio_measured_size before insert or update of bucket_id,metadata
 on storage.objects for each row execute function private.enforce_portfolio_size();
