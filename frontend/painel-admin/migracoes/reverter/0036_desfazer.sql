-- Desfaz a migration 0036 (CRM do cliente). NÃO roda sozinho: só à mão, se precisar voltar atrás.
-- Como rodar: Easypanel → syn-central-db → Console (psql) → colar este arquivo.
-- Depois, apagar a linha da 0036 em drizzle.__drizzle_migrations e voltar a imagem anterior do painel.
-- ATENÇÃO: apaga o funil (etapas, valores e notas) que os clientes preencheram no CRM.
BEGIN;
DROP TABLE IF EXISTS crm_cliente;
COMMIT;
