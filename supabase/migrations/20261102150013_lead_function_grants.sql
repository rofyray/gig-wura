-- Hosted projects grant anon EXECUTE directly by default; revoking PUBLIC alone
-- does not remove that grant. These auth predicates are for signed-in callers.
revoke all on function public.is_admin(), public.has_admin_scope(text), public.is_suspended(uuid) from anon;
