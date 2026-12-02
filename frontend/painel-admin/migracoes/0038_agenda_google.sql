ALTER TABLE "clinica_ia" ADD COLUMN "agenda_calendario" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "agenda_duracao_min" integer DEFAULT 60 NOT NULL;