
-- Explicit grants; service code owns all state, payment and provider mutations.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
create function public.is_admin() returns boolean language sql stable set search_path='' as $$
 select coalesce(auth.jwt()->'app_metadata'->>'role'='admin',false)
$$;
create function public.has_admin_scope(scope text) returns boolean language sql stable set search_path='' as $$
 select public.is_admin() and ((auth.jwt()->'app_metadata'->'admin_scopes') ? scope or (auth.jwt()->'app_metadata'->'admin_scopes') ? 'super')
$$;
create function public.is_suspended(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case when target=(select auth.uid()) or public.is_admin() then coalesce((select status<>'active' from public.users where id=target),true) else true end
$$;
create function private.contract_participant(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.contracts where id=target and (select auth.uid()) in(client_id,freelancer_id))
$$;
create function private.conversation_participant(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.conversations where id=target and (select auth.uid()) in(user_a,user_b))
$$;
create function private.job_reader(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.jobs where id=target and client_id=(select auth.uid()))
 or exists(select 1 from public.job_invites where job_id=target and freelancer_id=(select auth.uid()))
$$;
create function private.published_freelancer(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.freelancer_profiles f join public.users u on u.id=f.user_id where f.user_id=target and f.published and u.status='active')
$$;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon,authenticated,service_role;
revoke all on function public.is_admin(),public.has_admin_scope(text),public.is_suspended(uuid) from public;
grant execute on function public.is_admin(),public.has_admin_scope(text),public.is_suspended(uuid) to authenticated,service_role;

create function private.set_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
create function private.on_auth_user_created() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.users(id,display_name,email,phone_e164)
 values(new.id,coalesce(nullif(new.raw_user_meta_data->>'display_name',''),split_part(new.email,'@',1),new.phone,'GigWura'),new.email,nullif(new.phone,''));
 return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.on_auth_user_created();

create function private.lock_handle() returns trigger language plpgsql set search_path='' as $$
begin
 if new.handle is distinct from old.handle and old.application_status not in ('draft','changes_requested') then raise exception 'HANDLE_LOCKED'; end if;
 return new;
end $$;
create trigger freelancer_handle_lock before update on public.freelancer_profiles for each row execute function private.lock_handle();
create function private.cap_portfolio() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.freelancer_profiles where user_id=new.user_id for update;
 if (select count(*) from public.portfolio_items where user_id=new.user_id and id<>new.id)>=12 then raise exception 'PORTFOLIO_LIMIT';end if;
 return new;
end $$;
create trigger portfolio_cap before insert or update of user_id on public.portfolio_items for each row execute function private.cap_portfolio();

create function private.version_config() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.platform_config_history(version,snapshot,updated_by) values(old.version,to_jsonb(old),new.updated_by);
 new.version=old.version+1;return new;
end $$;
create trigger version_config before update on public.platform_config for each row execute function private.version_config();

create function private.apply_posting() returns trigger language plpgsql set search_path='' as $$
begin
 update public.ledger_accounts set balance_pesewas=balance_pesewas+case when kind in('asset','expense') then new.debit_pesewas-new.credit_pesewas else new.credit_pesewas-new.debit_pesewas end where id=new.account_id;
 return new;
end $$;
create trigger ledger_posting_apply after insert on public.ledger_postings for each row execute function private.apply_posting();
create function private.assert_balanced() returns trigger language plpgsql set search_path='' as $$
declare target uuid; d numeric; c numeric; n bigint;
begin
 if tg_table_name='ledger_transactions' then target=new.id; else target=new.transaction_id; end if;
 select sum(debit_pesewas),sum(credit_pesewas),count(*) into d,c,n from public.ledger_postings where transaction_id=target;
 if n<2 or d<>c then raise exception 'UNBALANCED_LEDGER_TRANSACTION';end if;
 return null;
end $$;
create constraint trigger ledger_balanced after insert on public.ledger_postings deferrable initially deferred for each row execute function private.assert_balanced();
create constraint trigger ledger_nonempty after insert on public.ledger_transactions deferrable initially deferred for each row execute function private.assert_balanced();
create function private.append_only() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'APPEND_ONLY';end $$;
create trigger ledger_postings_immutable before update or delete on public.ledger_postings for each row execute function private.append_only();
create trigger ledger_transactions_immutable before update or delete on public.ledger_transactions for each row execute function private.append_only();
create trigger audit_logs_immutable before update or delete on public.audit_logs for each row execute function private.append_only();
create trigger contract_activity_immutable before update or delete on public.contract_activity for each row execute function private.append_only();

create function public.consume_rate_limit(bucket_key text, capacity integer, refill_per_sec numeric) returns boolean language plpgsql set search_path='' as $$
declare remaining numeric; last_refill timestamptz; tick timestamptz:=clock_timestamp();
begin
 if capacity<1 or refill_per_sec<=0 then raise exception 'INVALID_RATE_LIMIT'; end if;
 insert into public.rate_limits(key,tokens,refilled_at) values(bucket_key,capacity,tick) on conflict do nothing;
 select tokens,refilled_at into remaining,last_refill from public.rate_limits where key=bucket_key for update;
 remaining=least(capacity,remaining+greatest(0,extract(epoch from tick-last_refill))*refill_per_sec);
 if remaining<1 then update public.rate_limits set tokens=remaining,refilled_at=tick where key=bucket_key;return false;end if;
 update public.rate_limits set tokens=remaining-1,refilled_at=tick where key=bucket_key;return true;
end $$;
revoke all on function public.consume_rate_limit(text,integer,numeric) from public,anon,authenticated;
grant execute on function public.consume_rate_limit(text,integer,numeric) to service_role;
create sequence public.receipt_number_seq;
revoke all on sequence public.receipt_number_seq from public,anon,authenticated;
grant usage,select on sequence public.receipt_number_seq to service_role;


create trigger concierge_requests_updated_at before update on public.concierge_requests for each row execute function private.set_updated_at();

create trigger services_updated_at before update on public.services for each row execute function private.set_updated_at();

create trigger refunds_updated_at before update on public.refunds for each row execute function private.set_updated_at();

create trigger conversations_updated_at before update on public.conversations for each row execute function private.set_updated_at();

create trigger payments_updated_at before update on public.payments for each row execute function private.set_updated_at();

create trigger ledger_accounts_updated_at before update on public.ledger_accounts for each row execute function private.set_updated_at();

create trigger proposals_updated_at before update on public.proposals for each row execute function private.set_updated_at();

create trigger platform_config_updated_at before update on public.platform_config for each row execute function private.set_updated_at();

create trigger contracts_updated_at before update on public.contracts for each row execute function private.set_updated_at();

create trigger milestones_updated_at before update on public.milestones for each row execute function private.set_updated_at();

create trigger users_updated_at before update on public.users for each row execute function private.set_updated_at();

create trigger payouts_updated_at before update on public.payouts for each row execute function private.set_updated_at();

create trigger freelancer_profiles_updated_at before update on public.freelancer_profiles for each row execute function private.set_updated_at();

create trigger jobs_updated_at before update on public.jobs for each row execute function private.set_updated_at();

create trigger client_profiles_updated_at before update on public.client_profiles for each row execute function private.set_updated_at();

create trigger disputes_updated_at before update on public.disputes for each row execute function private.set_updated_at();

create function private.search_freelancer_profiles() returns trigger language plpgsql set search_path='' as $$ begin new.search=setweight(to_tsvector('simple',coalesce(new.headline,'')),'A')||setweight(to_tsvector('simple',coalesce(array_to_string(new.skills,' '),'')||' '||coalesce(array_to_string(new.tools,' '),'')),'B')||setweight(to_tsvector('simple',coalesce(new.bio,'')),'C');return new;end $$;
create trigger freelancer_profiles_search before insert or update on public.freelancer_profiles for each row execute function private.search_freelancer_profiles();

create function private.search_services() returns trigger language plpgsql set search_path='' as $$ begin new.search=setweight(to_tsvector('simple',coalesce(new.title,'')),'A')||setweight(to_tsvector('simple',coalesce(array_to_string(new.tags,' '),'')),'B')||setweight(to_tsvector('simple',coalesce(new.description,'')),'C');return new;end $$;
create trigger services_search before insert or update on public.services for each row execute function private.search_services();

create function private.search_jobs() returns trigger language plpgsql set search_path='' as $$ begin new.search=setweight(to_tsvector('simple',coalesce(new.title,'')),'A')||setweight(to_tsvector('simple',coalesce(array_to_string(new.skills,' '),'')),'B')||setweight(to_tsvector('simple',coalesce(new.description,'')),'C');return new;end $$;
create trigger jobs_search before insert or update on public.jobs for each row execute function private.search_jobs();

create index services_title_trgm on public.services using gin(title gin_trgm_ops);
create index freelancer_handle_trgm on public.freelancer_profiles using gin((handle::text) gin_trgm_ops);
create index freelancer_categories_gin on public.freelancer_profiles using gin(category_ids);
create index freelancer_skills_gin on public.freelancer_profiles using gin(skills);

grant select on public.categories to anon, authenticated;

create policy categories_select_public on public.categories for select to anon, authenticated using (true);

grant select on public.subcategories to anon, authenticated;

create policy subcategories_select_public on public.subcategories for select to anon, authenticated using (true);

grant select on public.templates to anon, authenticated;

create policy templates_select_public on public.templates for select to anon, authenticated using (true);

grant select on public.users to authenticated;

create policy users_select_authenticated on public.users for select to authenticated using (id=(select auth.uid()));

grant update (display_name, avatar_path, active_mode, locale, notification_prefs) on public.users to authenticated;

create policy users_update_authenticated on public.users for update to authenticated using (id=(select auth.uid()) and not public.is_suspended((select auth.uid()))) with check (id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant select on public.client_profiles to authenticated;

create policy client_profiles_select_authenticated on public.client_profiles for select to authenticated using (user_id=(select auth.uid()));

grant update (name, business_name, entity_type, industry, team_size, region, city, links) on public.client_profiles to authenticated;

create policy client_profiles_update_authenticated on public.client_profiles for update to authenticated using (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid()))) with check (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant select on public.freelancer_profiles to authenticated;

create policy freelancer_profiles_select_authenticated on public.freelancer_profiles for select to authenticated using (user_id=(select auth.uid()));

grant update (handle, headline, bio, region, city, languages, category_ids, subcategory_ids, skills, tools, hourly_guide_pesewas, project_from_pesewas, monthly_from_pesewas, availability, experience, education, certifications) on public.freelancer_profiles to authenticated;

create policy freelancer_profiles_update_authenticated on public.freelancer_profiles for update to authenticated using (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid()))) with check (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant select on public.portfolio_items to anon, authenticated;

create policy portfolio_items_select_public on public.portfolio_items for select to anon, authenticated using (user_id=(select auth.uid()) or private.published_freelancer(user_id));

grant insert (id, user_id, title, description, category_id, media, link, sort_order) on public.portfolio_items to authenticated;

create policy portfolio_items_insert_authenticated on public.portfolio_items for insert to authenticated with check (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant update (title, description, category_id, media, link, sort_order) on public.portfolio_items to authenticated;

create policy portfolio_items_update_authenticated on public.portfolio_items for update to authenticated using (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid()))) with check (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant delete on public.portfolio_items to authenticated;

create policy portfolio_items_delete_authenticated on public.portfolio_items for delete to authenticated using (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant select on public.payout_methods to authenticated;

create policy payout_methods_select_authenticated on public.payout_methods for select to authenticated using (user_id=(select auth.uid()));

grant select on public.proposal_allowances to authenticated;

create policy proposal_allowances_select_authenticated on public.proposal_allowances for select to authenticated using (user_id=(select auth.uid()));

grant select on public.credentials to authenticated;

create policy credentials_select_authenticated on public.credentials for select to authenticated using (user_id=(select auth.uid()));

grant select on public.payouts to authenticated;

create policy payouts_select_authenticated on public.payouts for select to authenticated using (user_id=(select auth.uid()));

grant select on public.clearing_items to authenticated;

create policy clearing_items_select_authenticated on public.clearing_items for select to authenticated using (user_id=(select auth.uid()));

grant select on public.receipts to authenticated;

create policy receipts_select_authenticated on public.receipts for select to authenticated using (user_id=(select auth.uid()));

grant select on public.notifications to authenticated;

create policy notifications_select_authenticated on public.notifications for select to authenticated using (user_id=(select auth.uid()));

grant insert (user_id, body, member_number, claims_practising_licence, evidence_path) on public.credentials to authenticated;

create policy credentials_insert_authenticated on public.credentials for insert to authenticated with check (user_id=(select auth.uid()) and status='submitted' and not public.is_suspended((select auth.uid())));

grant select on public.blocks to authenticated;

create policy blocks_select_authenticated on public.blocks for select to authenticated using (blocker_id=(select auth.uid()));

grant insert (blocker_id, blocked_id) on public.blocks to authenticated;

create policy blocks_insert_authenticated on public.blocks for insert to authenticated with check (blocker_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant delete on public.blocks to authenticated;

create policy blocks_delete_authenticated on public.blocks for delete to authenticated using (blocker_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant select on public.services to anon, authenticated;

create policy services_select_public on public.services for select to anon, authenticated using (status='published' or freelancer_id=(select auth.uid()));

grant insert (freelancer_id, title, category_id, subcategory_id, description, gallery, tags, billing, tiers, requirements) on public.services to authenticated;

create policy services_insert_authenticated on public.services for insert to authenticated with check (freelancer_id=(select auth.uid()) and status='draft' and not public.is_suspended((select auth.uid())));

grant update (title, category_id, subcategory_id, description, gallery, tags, billing, tiers, requirements) on public.services to authenticated;

create policy services_update_authenticated on public.services for update to authenticated using (freelancer_id=(select auth.uid()) and status in ('draft','changes_requested') and not public.is_suspended((select auth.uid()))) with check (freelancer_id=(select auth.uid()) and status in ('draft','changes_requested') and not public.is_suspended((select auth.uid())));

grant select on public.jobs to anon, authenticated;

create policy jobs_select_public on public.jobs for select to anon, authenticated using ((status='open' and visibility='public') or private.job_reader(id));

grant insert (client_id, title, description, category_id, subcategory_id, skills, contract_type, budget_kind, budget_min_pesewas, budget_max_pesewas, start_by, duration_days, experience_level, visibility, location_mode, location_region, language_prefs, attachments, template_id) on public.jobs to authenticated;

create policy jobs_insert_authenticated on public.jobs for insert to authenticated with check (client_id=(select auth.uid()) and status='draft' and not public.is_suspended((select auth.uid())));

grant update (title, description, category_id, subcategory_id, skills, contract_type, budget_kind, budget_min_pesewas, budget_max_pesewas, start_by, duration_days, experience_level, visibility, location_mode, location_region, language_prefs, attachments, template_id) on public.jobs to authenticated;

create policy jobs_update_authenticated on public.jobs for update to authenticated using (client_id=(select auth.uid()) and status='draft' and not public.is_suspended((select auth.uid()))) with check (client_id=(select auth.uid()) and status='draft' and not public.is_suspended((select auth.uid())));

grant select on public.job_invites to authenticated;

create policy job_invites_select_authenticated on public.job_invites for select to authenticated using (freelancer_id=(select auth.uid()) or exists(select 1 from public.jobs j where j.id=job_id and j.client_id=(select auth.uid())));

grant select on public.proposals to authenticated;

create policy proposals_select_authenticated on public.proposals for select to authenticated using ((select auth.uid()) in(client_id,freelancer_id));

grant select on public.offers to authenticated;

create policy offers_select_authenticated on public.offers for select to authenticated using ((select auth.uid()) in(client_id,freelancer_id));

grant select on public.contracts to authenticated;

create policy contracts_select_authenticated on public.contracts for select to authenticated using ((select auth.uid()) in(client_id,freelancer_id));

grant select on public.concierge_requests to authenticated;

create policy concierge_requests_select_authenticated on public.concierge_requests for select to authenticated using (client_id=(select auth.uid()));

grant select on public.milestones to authenticated;

create policy milestones_select_authenticated on public.milestones for select to authenticated using (private.contract_participant(contract_id));

grant select on public.deliveries to authenticated;

create policy deliveries_select_authenticated on public.deliveries for select to authenticated using (private.contract_participant(contract_id));

grant select on public.contract_requests to authenticated;

create policy contract_requests_select_authenticated on public.contract_requests for select to authenticated using (private.contract_participant(contract_id));

grant select on public.contract_activity to authenticated;

create policy contract_activity_select_authenticated on public.contract_activity for select to authenticated using (private.contract_participant(contract_id));

grant select on public.payments to authenticated;

create policy payments_select_authenticated on public.payments for select to authenticated using (private.contract_participant(contract_id));

grant select on public.disputes to authenticated;

create policy disputes_select_authenticated on public.disputes for select to authenticated using (private.contract_participant(contract_id));

grant select on public.refunds to authenticated;

create policy refunds_select_authenticated on public.refunds for select to authenticated using (exists(select 1 from public.payments p where p.id=payment_id and private.contract_participant(p.contract_id)));

grant select on public.conversations to authenticated;

create policy conversations_select_authenticated on public.conversations for select to authenticated using ((select auth.uid()) in(user_a,user_b));

grant select on public.messages to authenticated;

create policy messages_select_authenticated on public.messages for select to authenticated using (private.conversation_participant(conversation_id));

grant select on public.message_reads to authenticated;

create policy message_reads_select_authenticated on public.message_reads for select to authenticated using (user_id=(select auth.uid()) and private.conversation_participant(conversation_id));

grant insert (conversation_id, user_id, last_read_at) on public.message_reads to authenticated;

create policy message_reads_insert_authenticated on public.message_reads for insert to authenticated with check (user_id=(select auth.uid()) and private.conversation_participant(conversation_id) and not public.is_suspended((select auth.uid())));

grant update (last_read_at) on public.message_reads to authenticated;

create policy message_reads_update_authenticated on public.message_reads for update to authenticated using (user_id=(select auth.uid()) and private.conversation_participant(conversation_id) and not public.is_suspended((select auth.uid()))) with check (user_id=(select auth.uid()) and private.conversation_participant(conversation_id) and not public.is_suspended((select auth.uid())));

grant update (read_at) on public.notifications to authenticated;

create policy notifications_update_authenticated on public.notifications for update to authenticated using (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid()))) with check (user_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));

grant select on public.reviews to anon, authenticated;

create policy reviews_select_public on public.reviews for select to anon, authenticated using (status='published' or (reviewer_id=(select auth.uid()) and status='sealed'));

grant insert (reporter_id, target_type, target_id, reason_code, details) on public.reports to authenticated;

create policy reports_insert_authenticated on public.reports for insert to authenticated with check (reporter_id=(select auth.uid()) and not public.is_suspended((select auth.uid())));


-- Safe public projections deliberately run as their owner; underlying private profiles
-- have no public grants. security_barrier prevents predicates pushing into private rows.
create view public.public_freelancer_profiles with(security_barrier=true) as
 select f.user_id,f.handle,u.display_name,u.avatar_path,f.headline,f.bio,f.region,f.city,f.languages,f.category_ids,f.subcategory_ids,f.skills,f.tools,f.hourly_guide_pesewas,f.project_from_pesewas,f.monthly_from_pesewas,f.availability,f.experience,f.education,f.certifications,f.badges,f.stats
 from public.freelancer_profiles f join public.users u on u.id=f.user_id where f.published and u.status='active';
create view public.public_client_cards with(security_barrier=true) as
 select c.user_id,u.display_name,u.avatar_path,c.business_name,c.entity_type,c.region,c.verified_phone,c.verified_payment,c.stats
 from public.client_profiles c join public.users u on u.id=c.user_id where u.status='active';
grant select on public.public_freelancer_profiles,public.public_client_cards to anon,authenticated;
-- Wallet access remains via the server API: ledger_* has no client grants.
create view public.wallets with(security_invoker=true) as
 select u.id as user_id,
 coalesce((select sum(m.amount_pesewas-m.refunded_pesewas) from public.milestones m join public.contracts c on c.id=m.contract_id where c.freelancer_id=u.id and m.state in('funded','submitted','revision_requested','approved','in_dispute')),0)::bigint as in_securepay_pesewas,
 coalesce((select balance_pesewas from public.ledger_accounts where id='wallet:'||u.id||':clearing'),0)::bigint as clearing_pesewas,
 coalesce((select balance_pesewas from public.ledger_accounts where id='wallet:'||u.id||':available'),0)::bigint as available_pesewas,
 coalesce((select sum(amount_pesewas) from public.payouts where user_id=u.id and status='success'),0)::bigint as paid_out_lifetime_pesewas,
 coalesce((select sum(released_to_freelancer_pesewas) from public.milestones m join public.contracts c on c.id=m.contract_id where c.freelancer_id=u.id),0)::bigint as earned_lifetime_pesewas
 from public.users u;
revoke all on public.wallets from anon,authenticated;
grant select on public.wallets to service_role;
alter publication supabase_realtime add table public.messages,public.notifications,public.milestones;
-- Functions added after the first revoke above must also remain non-public.
revoke all on all functions in schema private from public;

