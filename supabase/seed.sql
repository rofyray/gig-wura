-- Foundation-only seed. Full taxonomy/templates and persona demo data remain P0-T12.
insert into public.categories(id,slug,name_key,description_key,icon,sort_order) values
 ('accounting-finance','accounting-finance','landing.categories.accounting.title','landing.categories.accounting.body','Calculator',0),
 ('digital-marketing','digital-marketing','landing.categories.marketing.title','landing.categories.marketing.body','Megaphone',1),
 ('admin-va','admin-va','landing.categories.admin.title','landing.categories.admin.body','Clipboard',2)
on conflict(id) do nothing;
insert into public.platform_config(id,timers,limits,flags) values(1,
 '{"auto_approve_days":5,"clearance_days":3,"response_window_days":3,"review_window_days":14,"requirements_deadline_days":7,"retainer_notice_days":7,"offer_expiry_days":7,"job_stale_days":21,"application_target_hours":48,"dispute_decision_target_days":7,"funding_pending_verify_minutes":5}',
 '{"proposal_monthly_allowance":30,"proposal_cap_per_job":25,"max_published_services":10,"max_portfolio_items":12,"momo_single_payout_max_pesewas":300000,"transfer_min_pesewas":1000,"transfer_max_pesewas":5000000,"min_milestone_pesewas":5000,"max_milestone_pesewas":5000000,"sms_daily_cap":300}',
 '{"kyc_required_for_approval":true,"auto_payout_enabled":true,"concierge_enabled":true,"maintenance_banner":null}')
on conflict(id) do nothing;
insert into public.ledger_accounts(id,kind) values
 ('cash:paystack','asset'),('refunds:payable','liability'),('revenue:platform_fee','revenue'),('revenue:processing_fee','revenue'),('expense:paystack_collection_fees','expense'),('expense:transfer_fees','expense'),('suspense:unmatched','liability')
on conflict(id) do nothing;
