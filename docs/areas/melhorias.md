# Sugestões de melhoria

## Objetivo
Guardar e avaliar ideias sem atrapalhar o que está sendo construído.

## O que é desta área
- Receber ideias dos sócios e do Claude
- Avaliar cada ideia: valor, esforço, risco
- Manter a lista de ideias neste documento (tabela abaixo)
- Ideias aprovadas viram item em /planejamento

## Lista de ideias
| Data | Ideia | Quem sugeriu | Valor | Esforço | Situação |
|---|---|---|---|---|---|
| 18/11/2026 | Trocar o código de 2 etapas do painel admin (app autenticador). Opções: código pelo WhatsApp ou tirar a 2ª etapa (ver nota 1) | Matheus | Médio | Baixo | Aguardando, não fazer agora |

### Notas
1. **Login do painel sem app autenticador** (Matheus, 18/11). Hoje o login pede senha e
   um código do app autenticador. Recomendação do Claude: quando o **Cloudflare Access**
   estiver ligado (ele manda um código por e-mail antes de abrir o painel), **tirar o código
   do app** e ficar só com Access + senha. A proteção continua em 2 etapas e ninguém precisa
   instalar nada. Código pelo WhatsApp não é recomendado: ele depende da Evolution, que o
   próprio painel gerencia. Se o WhatsApp cair, vocês ficam trancados para fora justamente
   quando precisam consertar. Mudança pequena em `frontend/painel-admin/src/lib/auth`.

## O que NÃO é desta área
- Implementar ideias. Nada é construído a partir desta conversa.

## Estado atual
Ainda não começou.

## Próximos passos
- (definir na primeira conversa)

## Pendências para outras áreas
- (nenhuma)
