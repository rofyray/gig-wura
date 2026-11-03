-- Use journal-backed holds for all contract states, including partial refunds.
create or replace view public.wallets with(security_invoker=true) as
 select u.id as user_id,
 coalesce((select sum(a.balance_pesewas) from public.milestones m join public.contracts c on c.id=m.contract_id join public.ledger_accounts a on a.id='hold:'||m.id::text where c.freelancer_id=u.id),0)::bigint as in_securepay_pesewas,
 coalesce((select balance_pesewas from public.ledger_accounts where id='wallet:'||u.id||':clearing'),0)::bigint as clearing_pesewas,
 coalesce((select balance_pesewas from public.ledger_accounts where id='wallet:'||u.id||':available'),0)::bigint as available_pesewas,
 coalesce((select sum(amount_pesewas) from public.payouts where user_id=u.id and status='success'),0)::bigint as paid_out_lifetime_pesewas,
 coalesce((select sum(released_to_freelancer_pesewas) from public.milestones m join public.contracts c on c.id=m.contract_id where c.freelancer_id=u.id),0)::bigint as earned_lifetime_pesewas
 from public.users u;
revoke all on public.wallets from anon,authenticated;
grant select on public.wallets to service_role;
