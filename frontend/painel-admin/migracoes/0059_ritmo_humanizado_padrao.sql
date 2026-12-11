ALTER TABLE "clinica_ia" ALTER COLUMN "ritmo_modo" SET DEFAULT 'realista';--> statement-breakpoint
-- 11/12/2026 (pedido do Matheus): todos os clientes passam para o modo humanizado, com "digitando…" de verdade
UPDATE "clinica_ia" SET "ritmo_modo" = 'realista' WHERE "ritmo_modo" = 'padrao';
