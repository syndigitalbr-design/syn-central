-- Desfaz a migration 0014 (prospecção). NÃO roda sozinho: só à mão, se precisar voltar atrás.
-- Como rodar: Easypanel → syn-central-db → Console (psql) → colar este arquivo.
-- Depois, apagar a linha da 0014 em drizzle.__drizzle_migrations e voltar a imagem anterior do painel.
-- As anotações antigas (crm_notas) nunca foram apagadas; interações novas e tarefas/cadências se perdem.
BEGIN;
UPDATE crm_contatos SET etapa = CASE
    WHEN etapa IN ('lead_frio', 'primeiro_contato', 'respondeu') THEN 'novo'
    WHEN etapa IN ('conversando', 'reuniao') THEN 'conversando'
    WHEN etapa IN ('proposta', 'negociacao') THEN 'proposta'
    ELSE etapa
  END;
UPDATE crm_contatos SET proximo_contato = (proximo_followup_em AT TIME ZONE 'America/Sao_Paulo')::date
  WHERE proximo_followup_em IS NOT NULL;
ALTER TABLE crm_contatos ALTER COLUMN etapa SET DEFAULT 'novo';
DROP TABLE IF EXISTS crm_lead_cadencias, crm_cadencias, crm_tarefas, crm_interacoes, crm_templates;
DROP INDEX IF EXISTS crm_followup_idx;
ALTER TABLE crm_contatos
  DROP COLUMN IF EXISTS cargo, DROP COLUMN IF EXISTS instagram, DROP COLUMN IF EXISTS linkedin_url,
  DROP COLUMN IF EXISTS whatsapp, DROP COLUMN IF EXISTS site, DROP COLUMN IF EXISTS canal_origem,
  DROP COLUMN IF EXISTS temperatura, DROP COLUMN IF EXISTS tags, DROP COLUMN IF EXISTS responsavel_id,
  DROP COLUMN IF EXISTS proximo_followup_em, DROP COLUMN IF EXISTS ultimo_contato_em, DROP COLUMN IF EXISTS motivo_perda;
DELETE FROM preferencias WHERE chave IN ('crm.atraso_dias', 'crm.meta_diaria');
COMMIT;
