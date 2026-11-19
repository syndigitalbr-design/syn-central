# Contrato painel ↔ n8n

O painel **grava** a configuração de cada clínica no Postgres do painel. O n8n **lê**
essa configuração a cada mensagem e **grava** o que aconteceu (contatos, conversas,
mensagens, eventos). Assim, mudar algo no painel vale na hora, sem abrir o n8n.

Área responsável pelo n8n: `/n8n`. Só a área `/banco` muda tabelas (veja CLAUDE.md).

Índice geral da documentação: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md). Todos os campos e
tipos: [banco.md](../painel-admin/banco.md).

## Acesso
- Banco: `syn_central` no serviço `syn-central-db`. Endereço **interno** (de dentro da VPS,
  que é onde o n8n roda): host `agenciadeia_syn-central-db`, porta `5432`.
- O n8n conecta com um **usuário próprio** (`n8n_app`), com leitura nas tabelas de
  configuração e escrita só nas de atendimento. Nunca usar o usuário `syn` do painel no n8n.
  Como criar: [deploy.md → Acesso do n8n ao banco](../painel-admin/deploy.md#acesso-do-n8n-ao-banco).
- A credencial fica no cofre de credenciais do n8n (tipo **Postgres**, SSL desligado por ser
  rede interna), nunca dentro do fluxo.

## Resumo: o que o n8n pode fazer em cada tabela

| Tabela | n8n | Campos que importam |
|---|---|---|
| `clinicas` | só lê | `id`, `nome`, `status`, **`n8n_fluxo_id`** (fluxo de lógica a chamar), **`excluida_em`** (preenchido = **não atender**) |
| `clinica_whatsapp` | só lê | `clinica_id`, `instancia` (liga o webhook à clínica) |
| `clinica_telegram` | só lê | `chat_id` |
| `clinica_ia` | lê; muda só `ligada` e `gasto_mes_centavos` | `ligada`, `prompt`, `modelo`, `limite_mensal_centavos`, `gasto_mes_centavos` |
| `clinica_regras` | só lê | `horarios`, `numeros_ignorados`, `pausa_humana_minutos`, `mensagens` |
| `recursos_controle` | só lê | `instancia`, `whatsapp_grupo_id`, `telegram_chat_id`, `n8n_fluxo_id`, `excluido_em` (mensagens da área Controle) |
| `telegram_grupos` | lê, cria, atualiza **só** `titulo`, `situacao`, `visto_em` | grava quando o bot entra/sai de um grupo (`my_chat_member`); o vínculo é do painel |
| `contatos` | lê, cria, atualiza o nome | `clinica_id`, `telefone`, `nome` |
| `conversas` | lê, cria, atualiza | `status`, `transferida`, `encerrada_em` |
| `mensagens` | lê, cria | `direcao`, `origem`, `texto` |
| `eventos` | cria | `tipo`, `dados` |
| `custos_ia` | só cria | `clinica_id`, `centavos` |
| demais tabelas | **nenhum acesso** | — |

## 1. Ler a configuração (toda mensagem recebida)
O webhook da Evolution traz o nome da instância (`instance`). Com ele:

```sql
SELECT c.id            AS clinica_id,
       c.nome, c.status AS status_clinica,
       ia.ligada       AS ia_ligada,
       ia.prompt, ia.modelo,
       ia.limite_mensal_centavos, ia.gasto_mes_centavos,
       r.horarios, r.numeros_ignorados, r.pausa_humana_minutos,
       t.chat_id       AS telegram_chat_id
FROM clinica_whatsapp w
JOIN clinicas c         ON c.id = w.clinica_id
JOIN clinica_ia ia      ON ia.clinica_id = c.id
JOIN clinica_regras r   ON r.clinica_id = c.id
JOIN clinica_telegram t ON t.clinica_id = c.id
WHERE w.instancia = $1;   -- $1 = instance do webhook
```

Regras que o fluxo aplica, nesta ordem:
1. Nenhuma linha → instância não cadastrada: só avisa no grupo interno do Telegram.
2. Mensagem de grupo (`remoteJid` termina em `@g.us`) → ignora. Exceção: a instância `syn-teste`.
3. Número do paciente (só dígitos, com 55) está em `numeros_ignorados` → ignora.
4. `status_clinica = 'pausada'` ou `ia_ligada = false` → não responde, só registra e manda o relatório.
5. Houve mensagem `origem = 'humano'` nessa conversa há menos de `pausa_humana_minutos` → não responde.
6. `gasto_mes_centavos >= limite_mensal_centavos` (e limite > 0) → desliga a IA
   (`UPDATE clinica_ia SET ligada = false`) e avisa no grupo interno.
7. Fora de `horarios` (fuso America/Sao_Paulo; dia sem intervalo = fechado) → responde a
   mensagem de "fechado" definida no prompt.

`horarios` é JSON assim: `{"seg": [["08:00","18:00"]], "sab": [], ...}`.

## 2. Gravar o atendimento
```sql
-- contato (cria ou atualiza o nome)
INSERT INTO contatos (clinica_id, telefone, nome)
VALUES ($clinica, $telefone, $nome)
ON CONFLICT (clinica_id, telefone) DO UPDATE SET nome = COALESCE(EXCLUDED.nome, contatos.nome)
RETURNING id;

-- conversa aberta do contato (se não houver, cria)
SELECT id FROM conversas
WHERE clinica_id = $clinica AND contato_id = $contato AND status = 'aberta'
ORDER BY iniciada_em DESC LIMIT 1;
INSERT INTO conversas (clinica_id, contato_id) VALUES ($clinica, $contato) RETURNING id;

-- cada mensagem
INSERT INTO mensagens (clinica_id, conversa_id, direcao, origem, texto)
VALUES ($clinica, $conversa, 'entrada', 'paciente', $texto);   -- ou 'saida' + 'ia' / 'humano'

-- eventos (alimentam a aba Números)
INSERT INTO eventos (clinica_id, conversa_id, tipo, dados)
VALUES ($clinica, $conversa, 'mensagem_recebida', '{}');
-- tipos: mensagem_recebida, mensagem_respondida, lead, agendamento, transferencia

-- transferência para humano
UPDATE conversas SET transferida = true WHERE id = $conversa;

-- custo da IA (em centavos) depois de cada resposta: as DUAS linhas
UPDATE clinica_ia SET gasto_mes_centavos = gasto_mes_centavos + $centavos WHERE clinica_id = $clinica;
INSERT INTO custos_ia (clinica_id, centavos) VALUES ($clinica, $centavos);  -- histórico do Dashboard
```

- Conversa sem mensagem há 24 h → `UPDATE conversas SET status='encerrada', encerrada_em=now()`.
- Todo dia 1º, às 00:05: `UPDATE clinica_ia SET gasto_mes_centavos = 0`.
- Mensagem enviada pelo celular da clínica (`fromMe = true` sem ter sido a IA) → `origem = 'humano'`.

## O que o n8n nunca faz
- Não altera `clinicas`, `clinica_regras`, `clinica_telegram`, `admins`, `sessoes`, `auditoria`,
  `lancamentos` (esse é só do painel). Em `custos_ia` só insere, nunca apaga.
- A única exceção é desligar a IA quando o limite de gasto estoura (item 6).
