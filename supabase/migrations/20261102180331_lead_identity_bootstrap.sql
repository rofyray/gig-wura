-- GoTrue stores auth.users.phone without '+'. Public identities use E.164.
create or replace function private.on_auth_user_created()
returns trigger language plpgsql security definer set search_path='' as $$
declare canonical_phone text;
begin
  canonical_phone := case when nullif(new.phone,'') is not null
    then '+' || ltrim(new.phone,'+') end;
  insert into public.users(id,display_name,email,phone_e164)
  values(
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'),''),
      nullif(split_part(new.email,'@',1),''),canonical_phone,'GigWura'),
    nullif(new.email,''),canonical_phone
  );
  return new;
end $$;

update public.users p set phone_e164='+' || a.phone
from auth.users a where p.id=a.id and p.phone_e164=a.phone
  and a.phone ~ '^[1-9][0-9]{7,14}$';
update public.users set display_name=coalesce(nullif(split_part(email,'@',1),''),phone_e164,'GigWura')
where nullif(btrim(display_name),'') is null;
