# Spec — Painel admin SYN

Status: **aguardando revisão dos sócios**. Data: 2026-11-17.

## Objetivo
Um "centro de comando" só para Matheus e Breno: escolher uma clínica e ver/controlar
tudo dela num lugar — WhatsApp (QR Code), Telegram, IA, regras, números e conversas —
sem abrir o n8n nem a Evolution.

**Fora do escopo agora:** acesso para clientes (fase 4), BI completo, cobrança.

## Endereço e acesso
- `admin.syngroup.online`
- Camada 1: **Cloudflare Access** (só e-mails dos sócios passam).
- Camada 2: login próprio com senha + **verificação em 2 etapas (app autenticador)**.
- Só 2 usuários admin, criados por comando, sem tela de cadastro.

## Tecnologia
| Peça | Escolha | Motivo |
|---|---|---|
| Painel | Next.js + TypeScript | tela e servidor no mesmo projeto |
| Visual | Tailwind + shadcn/ui | bonito e rápido de montar |
| Banco | Postgres que já está na VPS, **banco e usuário próprios do painel** (separado do banco interno do n8n) | já existe |
| Acesso ao banco | Drizzle ORM + migrações versionadas em `banco/` | leve, bom para servidor pequeno |
| Build | GitHub Actions monta a imagem Docker | não pesa o KVM 1 |
| Publicação | Easypanel puxa a imagem pronta | servidor só roda |

## Telas
**1. Servidor**
- Bolinha verde/vermelha para painel, n8n, Evolution e webhook (checagem HTTP a cada minuto).
- CPU, memória e disco: fase seguinte (depende de como puxar do Easypanel/VPS).

**2. Clínicas** — lista + botão "Nova clínica" (nome, nicho, responsável, telefone).

**3. Clínica (abas)**
| Aba | O que tem |
|---|---|
| WhatsApp | criar instância na Evolution, QR Code na tela, status conectado/desconectado, reconectar, desconectar |
| Telegram | Chat ID do grupo da clínica, "enviar teste", "abrir grupo" |
| IA | ligar/desligar, prompt editável, modelo, limite de gasto mensal |
| Regras | horário de atendimento, números ignorados, tempo de pausa quando humano assume |
| Números | mensagens recebidas/respondidas, leads, transferências para humano (por período) |
| Conversas | lista de contatos → clicar → histórico |

**4. Auditoria** — quem mudou o quê e quando.

## Como conversa com o resto
```
Navegador ──(Cloudflare Access + login 2FA)──> Painel (servidor Next.js)
                                                 │
                     ┌───────────────────────────┼─────────────────────┐
                     ▼                           ▼                     ▼
              Postgres (painel)          Evolution API           Telegram Bot API
                     ▲               (criar instância, QR,      (enviar teste)
                     │                status, desconectar)
                n8n lê config
               e grava conversas
```
- O navegador **nunca** fala direto com Evolution, n8n ou Telegram, e nunca recebe chave.
- Chaves globais (Evolution, Telegram, IA) ficam em variáveis de ambiente do Easypanel.
- Segredos por clínica, se houver, ficam criptografados no banco (AES-256-GCM, chave em
  variável de ambiente).
- Os fluxos do n8n passam a: identificar a clínica pela instância da Evolution → ler a
  config no Postgres → gravar contatos/conversas/mensagens/eventos. (Ajuste nos fluxos é
  da área `/n8n`.)

## Banco (primeira versão)
| Tabela | Guarda |
|---|---|
| admins | usuários do painel, senha (hash), segredo 2FA (criptografado) |
| clinicas | dados da clínica, nicho, status |
| clinica_whatsapp | nome da instância Evolution, status, último QR/conexão |
| clinica_telegram | chat ID do grupo, link do grupo |
| clinica_ia | ligada, prompt, modelo, limite mensal, gasto do mês |
| clinica_regras | horários, números ignorados, pausa humana |
| contatos | pacientes por clínica (telefone, nome) |
| conversas | atendimento (início, fim, status, transferido?) |
| mensagens | texto, direção, origem (paciente/IA/humano), data |
| eventos | fatos para os números (mensagem, lead, agendamento, transferência) |
| auditoria | quem, o quê, quando, antes/depois |

## Erros
- Evolution/Telegram fora do ar → a tela mostra o erro e o status vermelho; nada quebra.
- Toda ação que muda algo grava auditoria, inclusive as que falharam.
- Sessão expira após inatividade; 5 senhas erradas bloqueiam por 15 min.

## Testes
- Testes automáticos de: login + 2FA, bloqueio, criptografia, permissões.
- Playwright: abrir o painel, criar clínica, ver QR (com Evolution de teste), ligar/desligar IA.
- Checagem de segurança (security-guidance + `/code-review`) antes de cada publicação.

## Ordem de construção
1. Base: projeto, login + 2FA, Cloudflare Access, build no GitHub, publicação no Easypanel.
2. Clínicas + aba WhatsApp (QR Code).
3. Abas Telegram, IA e Regras + n8n lendo a config do banco.
4. Conversas e Números (n8n gravando).
5. Tela Servidor e Auditoria.

## O que precisamos de vocês
- Exportar os fluxos WF 01, 01b, 02 para `n8n/workflows/`.
- Conta no GitHub (repositório privado) para o build.
- Acesso ao painel da Cloudflare do domínio (para o Access e o subdomínio `admin`).
- Saber como o Postgres está instalado no Easypanel (para criar banco/usuário do painel).
