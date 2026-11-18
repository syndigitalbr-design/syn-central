CREATE TABLE "preferencias" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_por" uuid
);
--> statement-breakpoint
ALTER TABLE "preferencias" ADD CONSTRAINT "preferencias_atualizado_por_admins_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;