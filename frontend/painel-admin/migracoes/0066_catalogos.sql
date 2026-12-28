ALTER TABLE "base_conhecimento" ADD COLUMN "catalogo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "base_conhecimento" ADD COLUMN "link" text;--> statement-breakpoint
ALTER TABLE "base_conhecimento" ADD COLUMN "vale_ate" date;