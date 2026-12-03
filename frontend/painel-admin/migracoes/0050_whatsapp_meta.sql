ALTER TABLE "clinica_whatsapp" ADD COLUMN "conexao" text DEFAULT 'evolution' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_phone_number_id" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_waba_id" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_token_cifrado" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_pin_cifrado" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_numero" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_nome" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_qualidade" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_limite" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_status" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_erro" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "meta_conferido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mensagens" ADD COLUMN "status_entrega" text;--> statement-breakpoint
ALTER TABLE "mensagens" ADD COLUMN "status_erro" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD CONSTRAINT "clinica_whatsapp_meta_phone_number_id_unique" UNIQUE("meta_phone_number_id");