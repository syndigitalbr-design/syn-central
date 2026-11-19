CREATE TABLE "prompt_versoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"texto" text NOT NULL,
	"publicado_por" uuid,
	"publicado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "prompt_rascunho" text;--> statement-breakpoint
ALTER TABLE "prompt_versoes" ADD CONSTRAINT "prompt_versoes_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prompt_versoes" ADD CONSTRAINT "prompt_versoes_publicado_por_admins_id_fk" FOREIGN KEY ("publicado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prompt_versoes_clinica_idx" ON "prompt_versoes" USING btree ("clinica_id","publicado_em");