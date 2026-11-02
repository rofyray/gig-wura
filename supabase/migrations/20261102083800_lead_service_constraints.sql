ALTER TABLE "services" DROP CONSTRAINT "services_check_3";--> statement-breakpoint
ALTER TABLE "services" DROP CONSTRAINT "services_check_4";--> statement-breakpoint
DROP INDEX "freelancer_profiles_application_status_idx";--> statement-breakpoint
CREATE INDEX "freelancer_profiles_application_queue_idx" ON "freelancer_profiles" USING btree ("application_status",("application"->>'submitted_at'));--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_check_3" CHECK (jsonb_typeof(gallery)='array' and jsonb_array_length(gallery) between 1 and 4);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_check_4" CHECK (private.valid_service_tiers(tiers));