ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_modelos" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "envios_ia" ADD COLUMN "modelo" jsonb;