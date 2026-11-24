ALTER TABLE "clinica_ia" ADD COLUMN "espera_segundos" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
-- Limpeza pedida pelo Matheus (23/11/2026): tira do histórico as respostas automáticas antigas do
-- n8n (mensagem fixa de teste) e os "SIIIIIUUUUUU", para a IA não imitar o que leu nas conversas.
DELETE FROM "mensagens"
WHERE "texto" ILIKE '%SIII%' OR "texto" ILIKE '%SIUU%'
   OR "texto" ILIKE '%resposta automática de teste%' OR "texto" ILIKE '%resposta de teste%'
   OR "texto" ILIKE '%a IA ainda não está ligada%';
--> statement-breakpoint
UPDATE "clinica_ia" SET "mensagem_teste" = ''
WHERE "mensagem_teste" ILIKE '%SIII%' OR "mensagem_teste" ILIKE '%SIUU%'
   OR "mensagem_teste" ILIKE '%resposta automática de teste%' OR "mensagem_teste" ILIKE '%resposta de teste%';
