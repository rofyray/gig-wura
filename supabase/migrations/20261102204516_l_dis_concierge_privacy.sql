-- Keep concierge contact details, internal notes and assignment private to server APIs.
revoke select on public.concierge_requests from authenticated;
grant select(id,client_id,need,category_id,budget_hint,timeline_hint,status,shortlist,created_at,updated_at)
  on public.concierge_requests to authenticated;
-- Existing owner RLS still scopes every allowed column to client_id = auth.uid().
create index if not exists freelancer_headline_trgm_idx on public.freelancer_profiles using gin(headline gin_trgm_ops);
create index if not exists jobs_title_trgm_idx on public.jobs using gin(title gin_trgm_ops);
-- Score maintenance is not profile activity. Avoid making every nightly pass look recent.
create or replace function private.profile_activity_updated_at() returns trigger
language plpgsql set search_path='' as $$
begin
 if (to_jsonb(new) - 'ranking_score' - 'updated_at' - 'search')
    is not distinct from (to_jsonb(old) - 'ranking_score' - 'updated_at' - 'search') then
   new.updated_at := old.updated_at;
 else
   new.updated_at := now();
 end if;
 return new;
end $$;
drop trigger if exists freelancer_profiles_updated_at on public.freelancer_profiles;
create trigger freelancer_profiles_updated_at before update on public.freelancer_profiles
 for each row execute function private.profile_activity_updated_at();
