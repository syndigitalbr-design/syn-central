ALTER TABLE "clinica_agenda" ADD COLUMN "convidados" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_agenda" ADD COLUMN "local" text DEFAULT '' NOT NULL;