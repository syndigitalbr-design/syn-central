-- Desfaz a migration 0037 (CRM completo do cliente e avisos nos grupos). NÃO roda sozinho: só à mão.
-- Como rodar: Easypanel → syn-central-db → Console (psql) → colar este arquivo.
-- Depois, apagar a linha da 0037 em drizzle.__drizzle_migrations e voltar a imagem anterior do painel.
-- ATENÇÃO: apaga as etapas criadas pelos clientes, tarefas, histórico, etiquetas e o registro de avisos.
BEGIN;
UPDATE crm_cliente SET etapa = 'novo' WHERE etapa NOT IN ('novo', 'conversando', 'agendado', 'cliente', 'perdido');
DROP TABLE IF EXISTS avisos_grupo, crm_cliente_atividades, crm_cliente_etapas;
ALTER TABLE crm_cliente
  DROP COLUMN IF EXISTS interesse, DROP COLUMN IF EXISTS origem, DROP COLUMN IF EXISTS responsavel,
  DROP COLUMN IF EXISTS email, DROP COLUMN IF EXISTS etiquetas, DROP COLUMN IF EXISTS motivo_perda,
  DROP COLUMN IF EXISTS etapa_desde;
COMMIT;
