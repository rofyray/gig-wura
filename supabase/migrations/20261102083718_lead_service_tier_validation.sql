-- PRD03 §2.4: client-written tier JSON has the same bounds as shared schemas.
-- Separate shape/type checks from casts so malformed JSON always returns false.
create function private.valid_service_tiers(tiers jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  tier jsonb;
  feature jsonb;
  seen text[] := '{}';
  previous_price numeric := 0;
  price numeric;
  days numeric;
  revisions numeric;
begin
  if tiers is null or jsonb_typeof(tiers) <> 'array' then return false; end if;
  if jsonb_array_length(tiers) not between 1 and 3 then return false; end if;
  for tier in select value from jsonb_array_elements(tiers) loop
    if jsonb_typeof(tier) <> 'object' then return false; end if;
    if not (tier ?& array['key','name','summary','price_pesewas','delivery_days','revisions','features'])
       or tier - array['key','name','summary','price_pesewas','delivery_days','revisions','features'] <> '{}'::jsonb
       then return false; end if;
    if jsonb_typeof(tier->'key') <> 'string' or tier->>'key' not in ('basic','standard','premium')
       or (tier->>'key') = any(seen) then return false; end if;
    seen := array_append(seen, tier->>'key');
    if jsonb_typeof(tier->'name') <> 'string' or char_length(btrim(tier->>'name')) not between 1 and 120
       or jsonb_typeof(tier->'summary') <> 'string' or char_length(btrim(tier->>'summary')) not between 1 and 300
       or jsonb_typeof(tier->'price_pesewas') <> 'number'
       or jsonb_typeof(tier->'delivery_days') <> 'number'
       or jsonb_typeof(tier->'revisions') <> 'number'
       or jsonb_typeof(tier->'features') <> 'array' then return false; end if;
    price := (tier->>'price_pesewas')::numeric;
    days := (tier->>'delivery_days')::numeric;
    revisions := (tier->>'revisions')::numeric;
    if price not between 1 and 9007199254740991 or price <> trunc(price) or price <= previous_price
       or days not between 1 and 60 or days <> trunc(days)
       or revisions not between 0 and 10 or revisions <> trunc(revisions)
       then return false; end if;
    previous_price := price;
    if jsonb_array_length(tier->'features') not between 1 and 8 then return false; end if;
    for feature in select value from jsonb_array_elements(tier->'features') loop
      if jsonb_typeof(feature) <> 'string' or char_length(btrim(feature #>> '{}')) not between 1 and 120
         then return false; end if;
    end loop;
  end loop;
  return true;
end $$;
revoke all on function private.valid_service_tiers(jsonb) from public;
grant execute on function private.valid_service_tiers(jsonb) to authenticated, service_role;

create function private.derive_service_min_price() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not private.valid_service_tiers(new.tiers) then
    raise exception 'INVALID_SERVICE_TIERS' using errcode = '23514';
  end if;
  new.min_price_pesewas := (new.tiers->0->>'price_pesewas')::numeric::bigint;
  return new;
end $$;
revoke all on function private.derive_service_min_price() from public;
create trigger service_min_price before insert or update of tiers, min_price_pesewas
on public.services for each row execute function private.derive_service_min_price();
-- Repair previously stored derived values; invalid legacy data fails explicitly.
update public.services set tiers = tiers;
