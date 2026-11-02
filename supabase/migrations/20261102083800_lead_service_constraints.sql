-- Additive tightening: retain the original broad checks and status index.
CREATE INDEX "freelancer_profiles_application_queue_idx" ON "freelancer_profiles" USING btree ("application_status",("application"->>'submitted_at'));--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_gallery_count" CHECK (jsonb_typeof(gallery)='array' and jsonb_array_length(gallery) between 1 and 4);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_tiers_valid" CHECK (private.valid_service_tiers(tiers));
