-- RLS controls visible rows; keep moderation notes out of every public projection.
-- Owner moderation feedback is projected by the authenticated server service.
revoke select on public.services from anon, authenticated;
grant select (id, freelancer_id, status, title, slug, category_id, subcategory_id,
  description, gallery, tags, billing, tiers, requirements, stats,
  freelancer_snapshot, min_price_pesewas, published_at, created_at, updated_at)
  on public.services to anon, authenticated;
