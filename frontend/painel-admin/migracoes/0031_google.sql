CREATE TABLE "google_contas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dono" text NOT NULL,
	"email" text NOT NULL,
	"nome" text,
	"foto" text,
	"refresh_token_cifrado" text NOT NULL,
	"escopos" text DEFAULT '' NOT NULL,
	"conectado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_contas_dono_unique" UNIQUE("dono")
);
--> statement-breakpoint
ALTER TABLE "crm_tarefas" ADD COLUMN "google_sincronizado" text;