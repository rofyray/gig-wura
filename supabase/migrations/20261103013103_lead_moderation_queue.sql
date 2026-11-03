-- Include automatically published jobs awaiting moderation in the same private queue.
create or replace view private.admin_stats_queues with (security_invoker=true) as
 select 'applications'::text as queue,'moderation'::text as scope,count(*)::int as total from public.freelancer_profiles where application_status='submitted'
 union all select 'verification','moderation',(select count(*) from public.kyc_verifications where status='manual_review')+(select count(*) from public.credentials where status='submitted')
 union all select 'moderation','moderation',(select count(*) from public.services where status='pending_review')+(select count(*) from public.jobs where status='pending_review' or (status='open' and moderation->'review_required'='true'::jsonb))
 union all select 'payments','finance',(select count(*) from public.payouts where status in ('on_hold','failed') or (status='processing' and created_at<now()-interval '24 hours'))+(select count(*) from public.refunds where status in ('needs_attention','failed'))
 union all select 'reports','support',count(*) from public.reports where status='open'
 union all select 'disputes','support',count(*) from public.disputes where state in ('open','under_review','awaiting_response')
 union all select 'concierge','support',count(*) from public.concierge_requests where status in ('new','shortlisting');

revoke all on private.admin_stats_queues from public,anon,authenticated;
grant select on private.admin_stats_queues to service_role;
