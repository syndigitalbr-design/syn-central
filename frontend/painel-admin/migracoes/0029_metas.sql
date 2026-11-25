CREATE TABLE "crm_metas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid,
	"periodo" text NOT NULL,
	"tipo" text NOT NULL,
	"alvo" integer NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_metas" ADD CONSTRAINT "crm_metas_pessoa_id_admins_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_metas_pessoa_idx" ON "crm_metas" USING btree ("pessoa_id");--> statement-breakpoint
-- a meta diária que já existia (Operação → Hoje, crm.meta_diaria) vira a meta da equipe "contatos por dia"
INSERT INTO "crm_metas" ("periodo", "tipo", "alvo") SELECT 'dia', 'contatos', ("valor" #>> '{}')::integer FROM "preferencias" WHERE "chave" = 'crm.meta_diaria' AND ("valor" #>> '{}') ~ '^[0-9]+$';
