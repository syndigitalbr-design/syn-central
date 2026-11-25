ALTER TABLE "respostas_ia" ADD COLUMN "tokens_entrada" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "respostas_ia" ADD COLUMN "tokens_saida" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "respostas_ia" ADD COLUMN "resposta_mensagem_id" uuid;--> statement-breakpoint
ALTER TABLE "respostas_ia" ADD CONSTRAINT "respostas_ia_resposta_mensagem_id_mensagens_id_fk" FOREIGN KEY ("resposta_mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;