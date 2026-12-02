CREATE TABLE "gastos_ia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid,
	"conversa_id" uuid,
	"contato_id" uuid,
	"tipo" text NOT NULL,
	"modelo" text,
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_saida" integer DEFAULT 0 NOT NULL,
	"custo_microdolares" bigint DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gastos_ia" ADD CONSTRAINT "gastos_ia_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gastos_ia_clinica_idx" ON "gastos_ia" USING btree ("clinica_id","criado_em");--> statement-breakpoint
CREATE INDEX "gastos_ia_contato_idx" ON "gastos_ia" USING btree ("contato_id");--> statement-breakpoint
-- copia para o livro o que já existia (respostas e follow-ups ainda guardados)
INSERT INTO "gastos_ia" ("clinica_id", "conversa_id", "contato_id", "tipo", "modelo", "tokens_entrada", "tokens_saida", "custo_microdolares", "criado_em")
SELECT r."clinica_id", r."conversa_id", c."contato_id", 'resposta', r."modelo", r."tokens_entrada", r."tokens_saida", r."custo_microdolares", r."criado_em"
FROM "respostas_ia" r LEFT JOIN "conversas" c ON c."id" = r."conversa_id"
WHERE r."custo_microdolares" > 0 OR r."tokens_entrada" > 0;--> statement-breakpoint
INSERT INTO "gastos_ia" ("clinica_id", "conversa_id", "contato_id", "tipo", "custo_microdolares", "criado_em")
SELECT f."clinica_id", f."conversa_id", c."contato_id", 'followup', f."custo_microdolares", f."criado_em"
FROM "followups_ia" f LEFT JOIN "conversas" c ON c."id" = f."conversa_id"
WHERE f."custo_microdolares" > 0;
