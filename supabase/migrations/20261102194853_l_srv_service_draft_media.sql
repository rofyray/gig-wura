-- A real owned draft must exist before Storage can authorize its first gallery upload.
-- Every submitted/visible service still needs at least one gallery item.
alter table public.services drop constraint services_gallery_count;
alter table public.services add constraint services_gallery_count check (
  jsonb_typeof(gallery)='array' and jsonb_array_length(gallery)<=4
  and (status='draft' or jsonb_array_length(gallery)>=1)
);
create index if not exists services_title_trgm_idx on public.services using gin(title gin_trgm_ops);
