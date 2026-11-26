ALTER TABLE "clinica_regras" ADD COLUMN "responder_fora_horario" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "clinicas" ADD COLUMN "plano" text;