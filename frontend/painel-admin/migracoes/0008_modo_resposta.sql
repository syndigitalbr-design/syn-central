ALTER TABLE "clinica_ia" ADD COLUMN "modo_resposta" text DEFAULT 'desligado' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "mensagem_teste" text DEFAULT '🤖 Olá! Esta é uma resposta de teste da SYN. Recebemos sua mensagem.' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "numeros_teste" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- clínicas que já estavam com a IA ligada continuam no modo "ia"
UPDATE "clinica_ia" SET "modo_resposta" = 'ia' WHERE "ligada" = true;
