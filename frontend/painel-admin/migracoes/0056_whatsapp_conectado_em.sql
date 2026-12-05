ALTER TABLE "clinica_whatsapp" ADD COLUMN "conectado_em" timestamp with time zone;--> statement-breakpoint
-- clientes que já foram desconectados pelo painel: o WhatsApp atual veio depois da última desconexão
UPDATE "clinica_whatsapp" w SET "conectado_em" = a.quando FROM (SELECT "alvo", max("criado_em") AS quando FROM "auditoria" WHERE "acao" = 'whatsapp.desconectar' AND "sucesso" = true GROUP BY "alvo") a WHERE a."alvo" = w."clinica_id"::text AND w."conectado_em" IS NULL;
