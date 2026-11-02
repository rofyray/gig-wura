ALTER TYPE "public"."notif_type" ADD VALUE 'credential_result';--> statement-breakpoint
ALTER TYPE "public"."notif_type" ADD VALUE 'credential_expiring';--> statement-breakpoint
CREATE TABLE "data_rights_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"token_hash" text,
	"storage_path" text,
	"expires_at" timestamp with time zone,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "data_rights_requests_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "data_rights_requests_kind_check" CHECK ("data_rights_requests"."kind" in ('export','deletion')),
	CONSTRAINT "data_rights_requests_status_check" CHECK ("data_rights_requests"."status" in ('pending','ready','done','failed'))
);
--> statement-breakpoint
ALTER TABLE "data_rights_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_rights_requests" ADD CONSTRAINT "data_rights_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "data_rights_requests_user_created_idx" ON "data_rights_requests" USING btree ("user_id","created_at");
REVOKE ALL ON public.data_rights_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.data_rights_requests TO service_role;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('data-exports','data-exports',false,10485760,ARRAY['application/json'])
ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
