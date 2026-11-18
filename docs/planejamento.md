# Planejamento — SYN Atendimento IA

Documento vivo. Mudou algo importante? Atualize aqui e registre em `docs/decisoes.md`.
Última revisão: 2026-11-17.

## 1. O produto
Atendente com IA no WhatsApp **de cada clínica, no próprio número de atendimento dela**.
A IA tira dúvidas, agenda, manda lembretes e passa para a secretária quando precisa.
Cada atendimento gera um relatório no Telegram. Nós (SYN) controlamos tudo por um
painel admin.

- **Público inicial:** clínicas de saúde — odontologia, estética, fisioterapia.
- **Sócios:** Matheus e Breno.
- **Implantação:** nós configuramos cada clínica (sem autocadastro no início).

## 2. O que já existe (2026-11-17)
| Peça | Situação |
|---|---|
| VPS Hostinger KVM 1 com Easypanel | no ar — `painel.syngroup.online` |
| n8n | no ar — `n8n.syngroup.online` |
| Evolution API (WhatsApp) | no ar — `evolution.syngroup.online`, instância `syn-teste` |
| Webhooks | `webhook.syngroup.online` |
| Fluxos n8n WF 01, 01b, 02 | WhatsApp (grupo de teste) → relatório no Telegram, IA desligada |
| Bot Telegram + grupo interno | funcionando |

O grupo do WhatsApp é **só teste**. Em produção o atendimento é em conversa individual
e o sistema ignora grupos.

## 3. Arquitetura (regras de ouro)
1. **n8n no centro** dos fluxos de atendimento.
2. **O banco manda, o n8n obedece:** configurações de cada clínica (IA ligada, prompt,
   regras) ficam no Postgres. O painel grava; o n8n lê a cada mensagem.
3. **IA trocável:** o passo da IA é uma peça isolada; dá para trocar Claude ↔ GPT.
4. **Camada de conectores:** a IA usa sempre as mesmas ações (ver horários, marcar,
   remarcar, cancelar, buscar paciente). Cada agenda/CRM é um conector. Começa com
   Google Agenda; CRMs de clínica entram depois, conforme os pilotos usarem.
5. **Uma chave de IA da SYN**, só no servidor. Por clínica: modelo, prompt e limite
   de gasto mensal.
6. **Painel montado fora do servidor** (GitHub) — o servidor só roda o resultado.

## 4. A IA de atendimento
- Responde dúvidas com a ficha da clínica (serviços, preços, horários, endereço, regras).
- Agenda, remarca e cancela (Google Agenda da conta SYN, compartilhada com a clínica).
- Lembrete 24h antes + confirmação.
- Passa para humano: quando não sabe, quando o paciente pede, em urgência, ou quando a
  secretária responde pelo celular (IA pausa para aquele contato).
- Avisa na 1ª mensagem que é assistente virtual.
- **Controle de custo:** cache da ficha, só ~10 últimas mensagens + resumo, juntar
  mensagens picadas (~10 s), ignorar grupos/status/figurinhas, respostas curtas,
  limite mensal por clínica com alerta em 80%.
- **Modelo:** decidido por teste cego Claude × GPT com 20 conversas típicas.

## 5. Relatórios no Telegram
Resumo de cada atendimento (encerrado após 30 min sem mensagem) para o grupo interno
SYN e para o grupo da clínica. Telefone mascarado, sem dado sensível completo.

## 6. Segurança e LGPD (dado de saúde = dado sensível)
- Cloudflare Access na frente do painel, do editor do n8n e do gerenciador da Evolution.
  Só `webhook.syngroup.online` fica aberto, e exige chave secreta em cada chamada.
- Senhas/chaves nunca no git; no servidor ficam em variáveis de ambiente ou criptografadas.
- Cada clínica só vê os próprios dados.
- IA recebe só o necessário (nada de CPF/prontuário).
- Backup diário do Postgres.
- Registro de quem mudou o quê (auditoria).

## 7. Fases
| Fase | Entrega | Situação |
|---|---|---|
| 0 | Infra: VPS, Easypanel, n8n, Evolution, Telegram | ✅ feito |
| 1 | **Painel admin SYN** (ver `docs/specs/2026-11-17-painel-admin.md`) | ▶ agora |
| 2 | IA de atendimento ligada: dúvidas, agenda, lembretes, passagem para humano | depois do painel |
| 3 | 1ª clínica-piloto real | |
| 4 | **Acesso rápido para o cliente**: a clínica entra no site e liga/desliga a IA, vê conversas etc. | futuro |
| 5 | BI, conectores de CRM, WhatsApp oficial, API/webhooks para integrações | futuro |

## 8. Pendências (não travam o painel)
- **Licença do n8n** para uso como motor do SaaS — resolver antes da 1ª venda
  (e-mail para license@n8n.io).
- **Preço e planos.**
- **Servidor:** KVM 1 pode ficar apertado; acompanhar memória; plano B = KVM 2.
- Conta Anthropic/OpenAI para o teste cego.
