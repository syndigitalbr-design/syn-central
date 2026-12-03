ALTER TABLE "clinica_ia" ADD COLUMN "agenda_fuso" text DEFAULT 'America/Sao_Paulo' NOT NULL;--> statement-breakpoint
ALTER TABLE "google_contas" ADD COLUMN "status" text DEFAULT 'conectado' NOT NULL;--> statement-breakpoint
ALTER TABLE "google_contas" ADD COLUMN "calendario" text DEFAULT 'primary' NOT NULL;