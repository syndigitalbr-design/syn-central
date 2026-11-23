> ⚠️ **SUBSTITUÍDO em 23/11/2026.** O simulador agora chama a Claude **direto do painel** (chave da
> Anthropic em Configurações → APIs); o fluxo WF 09 e as chaves `N8N_WEBHOOK_SIMULACAO` /
> `N8N_SIMULACAO_SEGREDO` **não são mais usados** (não precisa criar). O pedido que o simulador
> monta está em [contrato-n8n.md → Pedido para a IA](contrato-n8n.md#pedido-para-a-ia-modo-ia--igual-ao-simulador-do-painel-23112026),
> e é o mesmo que o motor do n8n deve usar no WhatsApp. O texto abaixo fica só como histórico.

# Contrato: webhook de simulação do prompt (painel → n8n)

> Item **J** da lista A–L ([melhorias.md](../areas/melhorias.md#lista-de-feedback-al-do-painel-matheus-19112026)).
> Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md). Contrato do motor de verdade: [contrato-n8n.md](contrato-n8n.md).
> **Quem faz o quê:** o painel (Claude do VS Code) já chama este webhook e mostra a resposta. O fluxo
> no n8n é com o **Claude do navegador**, seguindo este documento.

## Para que serve

Na aba **IA** de cada clínica, o **Simulador** mostra o prompt à esquerda e um chat à direita. A
pessoa escreve como se fosse um cliente e vê o que a IA responderia, **com o mesmo motor do n8n**
(mesma montagem do prompt, mesmo modelo, mesmas regras), mas:

- **nada é enviado no WhatsApp** (não chama a Evolution);
- **nada é gravado** no banco: nem `contatos`, `conversas`, `mensagens`, `eventos`, `custos_ia`,
  nem `clinica_ia.gasto_mes_centavos`;
- **nada vai para o Telegram**.

O histórico da conversa de teste fica só na tela (o botão **Recomeçar conversa** limpa).

## Endereço e segurança

| Item | Valor |
|---|---|
| Método | `POST` |
| Endereço | Production URL de um **Webhook** novo no n8n (fluxo **"WF 09 — IA \| Simulação"**). O painel lê da chave **`N8N_WEBHOOK_SIMULACAO`** (Configurações → APIs → grupo n8n) |
| Segredo | Cabeçalho **`X-SYN-Simulacao`** com o valor da chave **`N8N_SIMULACAO_SEGREDO`** (Configurações → APIs, secreta). O fluxo **recusa (401)** sem ele. Gerar um texto aleatório longo e colar nos dois lugares (painel e n8n). Nunca no código nem na documentação |
| Tempo máximo | O painel espera até **60 s** |
| Formato | JSON (`content-type: application/json`) |

## O que o painel manda

```json
{
  "versao_contrato": 1,
  "simulacao": true,
  "clinica_id": "uuid da clínica",
  "n8n_fluxo_id": "id do fluxo \"Lógica — <nome>\" (pode ser null)",
  "prompt": "texto do prompt a testar (rascunho ou publicado, conforme a escolha na tela)",
  "versao_prompt": "rascunho | publicado",
  "modelo": "claude-haiku-5-5",
  "regras": {
    "horarios": { "seg": [["08:00", "18:00"]], "...": [] },
    "pausa_humana_minutos": 120,
    "mensagens": { "boasVindas": "…", "foraDoHorario": "…", "passandoParaHumano": "…" }
  },
  "historico": [
    { "de": "cliente", "texto": "Oi, quanto custa a limpeza de pele?", "em": "2026-11-19T18:00:00.000Z" },
    { "de": "ia", "texto": "🤖 Olá! A limpeza de pele custa…", "em": "2026-11-19T18:00:04.000Z" }
  ],
  "mensagem": {
    "texto": "E vocês abrem sábado?",
    "nome": "Contato de teste",
    "telefone": "5500000000000",
    "em": "2026-11-19T18:01:00.000Z"
  }
}
```

- `historico`: as mensagens anteriores desta conversa de teste, da mais antiga para a mais nova (no
  máximo 30). `de` = `cliente` ou `ia`.
- `mensagem`: a mensagem nova do "cliente". O telefone é sempre `5500000000000` (fictício).
- `prompt` vem do painel: o fluxo **não** lê `clinica_ia.prompt` (assim dá para testar o rascunho
  antes de publicar). O resto (modelo, regras) também vem pronto; o fluxo pode ler o banco só para
  consultar, nunca para gravar.

## O que o n8n devolve

**200 OK:**

```json
{
  "resposta": "🤖 Abrimos sim! Aos sábados das 8h às 12h. Quer agendar?",
  "passou_para_humano": false,
  "custo_centavos": 1,
  "tokens": { "entrada": 812, "saida": 64 },
  "observacoes": ["fora do horário: ignorado na simulação"]
}
```

| Campo | Obrigatório | O que é |
|---|---|---|
| `resposta` | sim | o texto que a IA mandaria (pode ser vazio se ela não responderia) |
| `passou_para_humano` | não | `true` se o motor passaria para a equipe (o painel mostra um aviso) |
| `custo_centavos` | não | quanto essa resposta custaria (só para mostrar; **não** grava em `custos_ia`) |
| `tokens` | não | tokens de entrada e saída |
| `observacoes` | não | avisos do motor para quem está testando (ex.: regra que seria aplicada) |

**Erros:** `401` sem o segredo; `400` com `{ "erro": "texto em português" }` se faltar algo; `5xx` se
a IA falhar. O painel mostra a mensagem de `erro` na conversa de teste.

## Regras para o fluxo (Claude do navegador)

1. Webhook (POST, responder com "Respond to Webhook") → conferir `X-SYN-Simulacao` → se não bater,
   responder 401.
2. Montar o pedido para a IA **igual ao motor** (mesmo prompt de sistema, mesmo histórico, mesmo
   modelo), usando o `prompt` recebido.
3. Regras de horário e pausa: **não bloqueiam** a simulação; se uma regra seria aplicada, descrever
   em `observacoes`.
4. **Proibido** neste fluxo: nó da Evolution (envio), nó do Telegram, qualquer `INSERT`/`UPDATE` no
   banco do painel. Execuções: não salvar as bem-sucedidas (privacidade), igual ao WF 02.
5. Se der para reaproveitar o motor, chamar "Lógica — X" (`n8n_fluxo_id`) com uma marca
   `simulacao: true`, e a lógica não envia nem grava quando vê essa marca.

## Onde está no painel

- Tela: aba **IA** da clínica → bloco **Prompt e simulador**.
- Código: `src/lib/simulador.ts` (chamada e validação), `src/lib/prompt-versoes.ts` (rascunho,
  publicar, histórico) e `src/app/(painel)/clinicas/[id]/ia/simulador.tsx` (tela).
- Rascunho × publicado: o **publicado** é `clinica_ia.prompt` (o que o motor usa no WhatsApp). O
  **rascunho** fica em `clinica_ia.prompt_rascunho` e só vale depois de **Publicar**. Cada
  publicação vira uma linha em `prompt_versoes` (histórico, com "Usar no rascunho"). Migration 0011.
