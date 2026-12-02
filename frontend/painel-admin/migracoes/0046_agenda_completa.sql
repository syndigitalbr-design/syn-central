CREATE TABLE "clinica_agenda" (
	"clinica_id" uuid PRIMARY KEY NOT NULL,
	"servicos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"profissionais" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"antecedencia_min" integer DEFAULT 60 NOT NULL,
	"dias_a_frente" integer DEFAULT 7 NOT NULL,
	"intervalo_min" integer DEFAULT 0 NOT NULL,
	"bloqueios" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pedir" text[] DEFAULT '{"nome"}' NOT NULL,
	"combinados" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinica_agenda" ADD CONSTRAINT "clinica_agenda_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;