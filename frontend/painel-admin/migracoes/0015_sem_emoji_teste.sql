ALTER TABLE "clinica_ia" ALTER COLUMN "mensagem_teste" SET DEFAULT 'Olá! Esta é uma resposta de teste da SYN. Recebemos sua mensagem.';--> statement-breakpoint
-- sem 🤖 (pedido de 23/11/2026): tira o emoji do começo das mensagens de teste que já existem
UPDATE "clinica_ia" SET "mensagem_teste" = regexp_replace("mensagem_teste", '^🤖\s*', '') WHERE "mensagem_teste" LIKE '🤖%';--> statement-breakpoint
-- custo da IA: limite e gasto do mês passam a ser em dólar; o financeiro (custos_ia) continua em
-- reais, convertido pela cotação abaixo (o motor do n8n usa ao gravar o custo)
INSERT INTO "preferencias" ("chave", "valor") VALUES ('ia.cotacao_dolar', '5.5'::jsonb) ON CONFLICT DO NOTHING;
