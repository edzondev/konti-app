ALTER TABLE "documents" ADD COLUMN "client_tax_id" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "confirmed" boolean DEFAULT false NOT NULL;