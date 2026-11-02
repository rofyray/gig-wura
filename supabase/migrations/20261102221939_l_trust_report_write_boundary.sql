-- Report creation must pass server target authorization, daily quota and dedupe.
-- Service role privileges remain unchanged.
REVOKE INSERT (reporter_id, target_type, target_id, reason_code, details) ON public.reports FROM authenticated;
