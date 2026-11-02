-- Passwords are provisioned separately; this migration contains no credential.
-- A fresh local reset may retain cluster roles, so only creation is conditional.
do $$
begin
 if not exists(select from pg_roles where rolname='gigwura_runtime') then
  create role gigwura_runtime login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
 end if;
end $$;
grant service_role to gigwura_runtime with admin false, inherit false, set true;
alter role gigwura_runtime set role = 'service_role';
