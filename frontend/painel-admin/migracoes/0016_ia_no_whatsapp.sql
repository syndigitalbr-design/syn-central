CREATE TABLE "respostas_ia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mensagem_id" uuid NOT NULL,
	"clinica_id" uuid,
	"conversa_id" uuid,
	"status" text NOT NULL,
	"motivo" text,
	"resposta" text,
	"modelo" text,
	"custo_microdolares" bigint DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "respostas_ia_mensagem_id_unique" UNIQUE("mensagem_id")
);
--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "gasto_mes_microdolares" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "custo_pendente_microreais" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "prompt_rascunho_por" uuid;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "prompt_rascunho_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "respostas_ia" ADD CONSTRAINT "respostas_ia_mensagem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "respostas_ia" ADD CONSTRAINT "respostas_ia_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "respostas_ia_clinica_idx" ON "respostas_ia" USING btree ("clinica_id","criado_em");--> statement-breakpoint
-- modo Teste saiu do painel (23/11/2026): quem estava em Teste fica Desligado (ligar a IA é sempre de propósito)
UPDATE "clinica_ia" SET "modo_resposta" = 'desligado', "ligada" = false WHERE "modo_resposta" = 'teste';
