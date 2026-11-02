-- A deadline-triggered refund has no human requester. Its contract activity
-- records the system actor; user-initiated refunds retain the users foreign key.
alter table public.refunds alter column requested_by drop not null;
