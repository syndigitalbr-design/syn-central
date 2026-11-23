-- Contrato n8n ↔ banco do painel (syn_central). Explicação em contrato-n8n.md.
-- ESTE ARQUIVO É TESTADO: frontend/painel-admin/src/lib/contrato-n8n.test.ts roda cada bloco
-- abaixo como o usuário n8n_app. Mudou aqui → rode os testes.
-- No n8n: nó Postgres → "Execute Query", com "Query Parameters" na ordem $1, $2, ...

-- @permissoes
-- Rodado UMA vez pelo Matheus no Console (o usuário n8n_app já criado). Só o necessário.
GRANT USAGE ON SCHEMA public TO n8n_app;
GRANT SELECT ON clinicas, clinica_whatsapp, clinica_telegram, clinica_ia, clinica_regras, recursos_controle TO n8n_app;
GRANT UPDATE (ligada, modo_resposta, gasto_mes_centavos) ON clinica_ia TO n8n_app;
GRANT INSERT ON custos_ia TO n8n_app;
GRANT SELECT, INSERT ON contatos, conversas, mensagens TO n8n_app;
GRANT UPDATE (nome) ON contatos TO n8n_app;
GRANT UPDATE (status, transferida, encerrada_em) ON conversas TO n8n_app;
GRANT UPDATE (origem) ON mensagens TO n8n_app;
GRANT INSERT ON eventos TO n8n_app;
GRANT SELECT, INSERT ON telegram_grupos TO n8n_app;
GRANT UPDATE (titulo, situacao, visto_em) ON telegram_grupos TO n8n_app;

-- @identificar
-- 1º passo de toda mensagem: de quem é e o que fazer com ela.
-- $1 = instance (nome da instância no webhook)   $2 = data.key.remoteJid
-- $3 = data.key.fromMe ('true' | 'false')
-- Recurso do Controle (grupo cadastrado) vem antes de clínica.
-- Nenhuma linha = ninguém cadastrado: não grava nada.
-- ignorar = true → PARE AQUI: não responde, não grava, não manda para o Telegram.
--   Acontece no modo "teste" com a lista "Responder só estes números" preenchida, quando a
--   mensagem é de outro número ou foi enviada pelo próprio celular conectado.
--   (O número bate com ou sem o 9º dígito: o WhatsApp às vezes tira o 9.)
-- modo_resposta: 'desligado' (só grava e mostra) | 'teste' (responde mensagem_teste, sem IA)
--   | 'ia' (prompt + modelo). Recurso do Controle: 'ia' se a IA dele estiver ligada.
-- ia_geral = modo_resposta <> 'desligado' (e clínica não pausada).
WITH msg AS (
  SELECT regexp_replace(split_part($2, '@', 1), '\D', '', 'g') AS d,
         $2 LIKE '%@g.us' AS grupo,
         COALESCE(NULLIF($3, '')::boolean, false) AS do_celular
), formas AS (
  -- o número de quem mandou, com e sem o 9º dígito
  SELECT ARRAY[
    d,
    CASE WHEN length(d) = 13 THEN substr(d, 1, 4) || substr(d, 6) END,
    CASE WHEN length(d) = 12 THEN substr(d, 1, 4) || '9' || substr(d, 5) END
  ] AS numeros
  FROM msg
)
SELECT * FROM (
  SELECT 1 AS prioridade, 'recurso' AS dono_tipo, r.id AS dono_id, r.nome,
         CASE WHEN r.ia_ligada THEN 'ia' ELSE 'desligado' END AS modo_resposta,
         r.ia_ligada AS ia_geral, NULL::text AS mensagem_teste, ARRAY[]::text[] AS numeros_teste,
         false AS ignorar,
         r.n8n_fluxo_id, r.telegram_chat_id,
         NULL::jsonb AS horarios, NULL::text[] AS numeros_ignorados, NULL::int AS pausa_humana_minutos
  FROM recursos_controle r
  WHERE r.excluido_em IS NULL AND r.tipo = 'grupo_whatsapp' AND r.whatsapp_grupo_id = $2
  UNION ALL
  SELECT 2, 'clinica', c.id, c.nome,
         ia.modo_resposta,
         ia.modo_resposta <> 'desligado' AND c.status <> 'pausada',
         ia.mensagem_teste, ia.numeros_teste,
         ia.modo_resposta = 'teste' AND cardinality(ia.numeros_teste) > 0
           AND ((SELECT do_celular FROM msg) OR (SELECT grupo FROM msg)
                OR NOT (ia.numeros_teste && (SELECT numeros FROM formas))),
         c.n8n_fluxo_id, t.chat_id,
         rg.horarios, rg.numeros_ignorados, rg.pausa_humana_minutos
  FROM clinica_whatsapp w
  JOIN clinicas c              ON c.id = w.clinica_id
  JOIN clinica_ia ia           ON ia.clinica_id = c.id
  LEFT JOIN clinica_telegram t ON t.clinica_id = c.id
  LEFT JOIN clinica_regras rg  ON rg.clinica_id = c.id
  WHERE w.instancia = $1 AND c.excluida_em IS NULL
) dono
ORDER BY prioridade
LIMIT 1;

-- @gravar_mensagem
-- Grava UMA mensagem (recebida ou enviada) num comando só. Rodar duas vezes com a mesma
-- mensagem não duplica (whatsapp_id é único). Cria o contato e a conversa aberta se faltar.
-- $1 dono_tipo ('clinica' | 'recurso')   $2 dono_id (do @identificar)
-- $3 telefone: conversa normal = número só com dígitos (ex.: 5511999990000);
--             grupo = o remoteJid inteiro (ex.: 120363...@g.us)
-- $4 nome do contato (pushName; num grupo, o nome do grupo; pode ser vazio)
-- $5 whatsapp_id = data.key.id
-- $6 direcao: 'entrada' (fromMe = false) | 'saida' (fromMe = true)
-- $7 origem: 'paciente' (fromMe = false) | 'ia' (o n8n que mandou) | 'humano' (fromMe e não foi o n8n). Sem 🤖 desde 23/11/2026
-- $8 texto   $9 autor_nome (grupo: pushName de quem escreveu; senão vazio)
-- $10 autor_numero (grupo: data.key.participant só dígitos; senão vazio)
-- $11 quando (data.messageTimestamp convertido para data/hora ISO)
-- Devolve: mensagem_id (vazio se já existia), contato_id, conversa_id, ia_contato
WITH dono AS (
  SELECT CASE WHEN $1 = 'clinica' THEN $2::uuid END AS clinica_id,
         CASE WHEN $1 = 'recurso' THEN $2::uuid END AS recurso_id
), novo_contato AS (
  INSERT INTO contatos (clinica_id, recurso_id, telefone, nome)
  SELECT clinica_id, recurso_id, $3, NULLIF($4, '') FROM dono
  ON CONFLICT DO NOTHING
  RETURNING id, ia_ligada
), contato AS (
  SELECT id, ia_ligada FROM novo_contato
  UNION ALL
  SELECT c.id, c.ia_ligada FROM contatos c, dono d
  WHERE c.telefone = $3
    AND c.clinica_id IS NOT DISTINCT FROM d.clinica_id
    AND c.recurso_id IS NOT DISTINCT FROM d.recurso_id
  LIMIT 1
), nome_atualizado AS (
  UPDATE contatos SET nome = NULLIF($4, '')
  WHERE id = (SELECT id FROM contato) AND NULLIF($4, '') IS NOT NULL AND nome IS DISTINCT FROM NULLIF($4, '')
  RETURNING id
), nova_conversa AS (
  INSERT INTO conversas (clinica_id, recurso_id, contato_id)
  SELECT d.clinica_id, d.recurso_id, (SELECT id FROM contato) FROM dono d
  ON CONFLICT (contato_id) WHERE status = 'aberta' DO NOTHING
  RETURNING id
), conversa AS (
  SELECT id FROM nova_conversa
  UNION ALL
  SELECT id FROM conversas WHERE contato_id = (SELECT id FROM contato) AND status = 'aberta'
  LIMIT 1
), mensagem AS (
  INSERT INTO mensagens (clinica_id, recurso_id, conversa_id, direcao, origem, texto, whatsapp_id, autor_nome, autor_numero, criada_em)
  SELECT d.clinica_id, d.recurso_id, (SELECT id FROM conversa), $6, $7, $8, $5, NULLIF($9, ''), NULLIF($10, ''), COALESCE(NULLIF($11, '')::timestamptz, now())
  FROM dono d
  ON CONFLICT (whatsapp_id) DO NOTHING
  RETURNING id
)
SELECT (SELECT id FROM mensagem) AS mensagem_id,
       (SELECT id FROM contato) AS contato_id,
       (SELECT id FROM conversa) AS conversa_id,
       (SELECT ia_ligada FROM contato) AS ia_contato;

-- @marcar_resposta_da_ia
-- Depois que o n8n manda a resposta da IA pela Evolution: garante que a mensagem fique como
-- 'ia' (a Evolution às vezes avisa da própria mensagem antes do n8n gravar, e ela entraria
-- como 'humano'). $1 = whatsapp_id devolvido pela Evolution (key.id).
UPDATE mensagens SET origem = 'ia' WHERE whatsapp_id = $1 AND origem <> 'ia';

-- @ia_pode_responder
-- Regra (o n8n aplica): responde só se TODAS forem verdade:
--   ia_geral (do @identificar) = true   E   ia_contato (do @gravar_mensagem) = true
--   E a mensagem é de entrada (fromMe = false). Anti-loop: mensagem repetida (mesmo whatsapp_id) já para no @gravar_mensagem
--   E o número não está em numeros_ignorados E está dentro dos horários (clínica).
-- Este bloco só confere a IA do contato de novo (útil antes de mandar a resposta):
-- $1 = contato_id
SELECT ia_ligada AS ia_contato FROM contatos WHERE id = $1;
