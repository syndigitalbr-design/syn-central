ALTER TABLE "clinica_agenda" ADD COLUMN "lembrete_horas" integer DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_agenda" ADD COLUMN "lembrete_texto" text DEFAULT '' NOT NULL;