-- Server-only aggregate views. Invoker permissions and underlying RLS remain authoritative.
create or replace view private.admin_stats_payout_allocations with (security_invoker=true) as
 select distinct p.id as payout_id,p.reference as payout_reference,p.status as payout_status,c.contract_id,c.milestone_id,p.completed_at,m.funded_at
 from public.ledger_transactions t
 join public.payouts p on p.id::text=t.refs->>'payoutId'
 cross join lateral jsonb_array_elements(coalesce((t.refs->>'allocations')::jsonb,'[]'::jsonb)) a
 join public.clearing_items c on c.id::text=a->>'clearingItemId'
 join public.milestones m on m.id=c.milestone_id
 where t.type='payout_init' and not exists(select 1 from public.ledger_transactions undo where undo.idempotency_key='payout_fail:'||(t.refs->>'payoutId')||':'||(t.refs->>'attempt') or undo.idempotency_key='payout_reversal:'||(t.refs->>'payoutId')||':'||(t.refs->>'attempt'));

create or replace view private.admin_stats_counts with (security_invoker=true) as
 select 'users.client'::text as metric,count(*)::numeric as value from public.users where is_client and status<>'deleted'
 union all select 'users.freelancer',count(*) from public.users where is_freelancer and status<>'deleted'
 union all select 'application.'||application_status::text,count(*) from public.freelancer_profiles group by application_status
 union all select 'services.published',count(*) from public.services where status='published'
 union all select 'jobs.open',count(*) from public.jobs where status='open'
 union all select 'contract.'||state::text,count(*) from public.contracts group by state
 union all select 'money.funded',coalesce(sum(funded_pesewas),0) from public.contracts
 union all select 'money.released',coalesce(sum(released_pesewas),0) from public.contracts
 union all select 'disputes.open',count(*) from public.disputes where state not in ('decided','closed')
 union all select 'disputes.rate',count(distinct d.contract_id)::numeric/nullif((select count(*) from public.contracts),0) from public.disputes d
 union all select 'median.hire',percentile_cont(.5) within group(order by extract(epoch from (c.first_contract-j.published_at))/3600)::numeric from public.jobs j join (select job_id,min(created_at) first_contract from public.contracts group by job_id) c on c.job_id=j.id where j.published_at is not null and c.first_contract>=j.published_at
 union all select 'median.application',percentile_cont(.5) within group(order by extract(epoch from ((application->>'decided_at')::timestamptz-(application->>'submitted_at')::timestamptz))/3600)::numeric from public.freelancer_profiles where application->>'decided_at' is not null and application->>'submitted_at' is not null
 union all select 'median.concierge',percentile_cont(.5) within group(order by extract(epoch from (sent.at-c.created_at))/3600)::numeric from public.concierge_requests c join lateral (select min(created_at) at from public.audit_logs where target_table='concierge_requests' and target_id=c.id::text and action='concierge.send') sent on sent.at is not null;

create or replace view private.admin_stats_queues with (security_invoker=true) as
 select 'applications'::text as queue,'moderation'::text as scope,count(*)::int as total from public.freelancer_profiles where application_status='submitted'
 union all select 'verification','moderation',(select count(*) from public.kyc_verifications where status='manual_review')+(select count(*) from public.credentials where status='submitted')
 union all select 'moderation','moderation',(select count(*) from public.services where status='pending_review')+(select count(*) from public.jobs where status='pending_review')
 union all select 'payments','finance',(select count(*) from public.payouts where status in ('on_hold','failed') or (status='processing' and created_at<now()-interval '24 hours'))+(select count(*) from public.refunds where status in ('needs_attention','failed'))
 union all select 'reports','support',count(*) from public.reports where status='open'
 union all select 'disputes','support',count(*) from public.disputes where state in ('open','under_review','awaiting_response')
 union all select 'concierge','support',count(*) from public.concierge_requests where status in ('new','shortlisting');

create or replace view private.admin_stats_payments with (security_invoker=true) as
 select 'payment.24h.'||status::text as metric,count(*)::numeric as value from public.payments where created_at>=now()-interval '24 hours' group by status
 union all select 'payment.7d.'||status::text,count(*) from public.payments where created_at>=now()-interval '7 days' group by status
 union all select 'fundingSuccessRate',count(*) filter(where status='success')::numeric/nullif(count(*),0) from public.payments where created_at>=now()-interval '7 days'
 union all select 'payout.'||status::text,count(*) from public.payouts group by status
 union all select 'webhookFailures',count(*) from public.webhook_events where status='failed' and received_at>=now()-interval '24 hours'
 union all select 'signatureFailures',count(*) from public.safety_events where type='webhook_signature_failed' and created_at>=now()-interval '24 hours'
 union all select 'sweeperLagSeconds',extract(epoch from (now()-max(completed_at))) from public.scheduled_tasks where type='noop' and status='done'
 union all select 'sweeperLastRunEpoch',extract(epoch from max(completed_at)) from public.scheduled_tasks where type='noop' and status='done'
 union all select 'failedTasks',count(*) from public.scheduled_tasks where status='failed'
 union all select 'outboxBacklog',count(*) from public.notification_outbox where status in ('pending','sending')
 union all select 'smsSentToday',count(*) from public.sms_log where status='sent' and created_at>=date_trunc('day',now() at time zone 'Africa/Accra') at time zone 'Africa/Accra'
 union all select 'smsDailyCap',(limits->>'sms_daily_cap')::numeric from public.platform_config where id=1
 union all select 'cashPaystack',balance_pesewas from public.ledger_accounts where id='cash:paystack'
 union all select 'suspenseUnmatched',coalesce(sum(balance_pesewas),0) from public.ledger_accounts where id='suspense:unmatched'
 -- Each completed payout/milestone pair is one observation; pooled payouts may include multiple milestones.
 union all select 'medianFundedToPayoutHours',percentile_cont(.5) within group(order by extract(epoch from (completed_at-funded_at))/3600)::numeric from private.admin_stats_payout_allocations where payout_status='success' and completed_at is not null and funded_at is not null and completed_at>=funded_at;
revoke all on private.admin_stats_counts,private.admin_stats_queues,private.admin_stats_payments,private.admin_stats_payout_allocations from public,anon,authenticated;
grant select on private.admin_stats_counts,private.admin_stats_queues,private.admin_stats_payments,private.admin_stats_payout_allocations to service_role;
