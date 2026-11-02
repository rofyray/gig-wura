-- Public RLS rows must not disclose private object paths or moderation internals.
-- Authenticated owners read full draft/review state through server services.
revoke select on public.jobs from anon,authenticated;
grant select(id,client_id,status,title,description,category_id,subcategory_id,skills,contract_type,budget_kind,budget_min_pesewas,budget_max_pesewas,start_by,duration_days,experience_level,visibility,location_mode,location_region,language_prefs,proposal_count,proposal_cap,published_at,closed_at,last_client_activity_at,created_at,updated_at) on public.jobs to anon,authenticated;
