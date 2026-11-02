ALTER TYPE "public"."safety_event_type" ADD VALUE 'payment_anomaly';--> statement-breakpoint
ALTER TYPE "public"."safety_event_type" ADD VALUE 'kyc_spoof_detected';--> statement-breakpoint
ALTER TYPE "public"."task_type" ADD VALUE 'run_refund';--> statement-breakpoint
ALTER TABLE "payout_methods" DROP CONSTRAINT "payout_methods_type_account_number_hash_key";--> statement-breakpoint
ALTER TABLE "client_profiles" ALTER COLUMN "entity_type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "client_profiles" ALTER COLUMN "region" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payout_methods" ADD COLUMN "held_for_review" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payout_methods" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "payout_methods_active_owner_account_key" ON "payout_methods" USING btree ("user_id","type","account_number_hash") WHERE "payout_methods"."deleted_at" is null;

-- Receipt identifiers are issued only by trusted server services.
CREATE SEQUENCE public.receipt_seq;
REVOKE ALL ON SEQUENCE public.receipt_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.receipt_seq TO service_role;
