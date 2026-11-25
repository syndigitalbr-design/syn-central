-- Os modelos de mensagem criados na 0014 gravaram "\n" como texto (barra + n) em vez de quebra de linha.
-- Troca só essa sequência pela quebra de linha de verdade (não mexe em mais nada).
UPDATE "crm_templates" SET "texto" = replace("texto", '\n', E'\n') WHERE strpos("texto", '\n') > 0;
