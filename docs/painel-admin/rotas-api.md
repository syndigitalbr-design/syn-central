# Painel admin: rotas de API

> Parte da documentação do SYN. Índice geral: [SYN-CONTEXTO.md](../SYN-CONTEXTO.md).

O painel tem dois jeitos de receber pedidos:

1. **Rotas de API** (endereços `/api/...`): usadas pelas telas que se atualizam sozinhas e pelo
   Easypanel. Estão na tabela abaixo.
2. **Ações de formulário** (o Next chama de *server actions*): cada botão "Salvar", "Conectar"
   etc. chama uma função no servidor, sem endereço público. Estão na segunda tabela.

Nenhuma rota é feita para o n8n chamar. O n8n conversa com o **banco**, não com o painel
(ver [contrato com o n8n](../specs/contrato-n8n.md)).

## 1. Rotas de API

| Método | Caminho | Precisa de login? | Recebe | Devolve |
|---|---|---|---|---|
| GET | `/api/saude` | Não | nada | `{"ok":true}`. Usado pelo Easypanel/Docker para saber se o painel está de pé. Não expõe nada |
| GET | `/api/servidor` | Sim | nada | Lista dos serviços da SYN: `[{ nome, url, descricao, site?, ok, ms, detalhe }]`. `ok` = respondeu com código abaixo de 500 em até 3 s |
| GET | `/api/servidor/uso` | Sim | nada | Uso do servidor vindo do Easypanel: `{ configurado: true, maquina: { nucleos, cpuPct, memTotalMb, memUsadaMb, memPct, discoTotalGb, discoUsadoGb, discoPct, ligadoHaSeg }, servicos: [{ projeto, servico, nome, explicacao, tipo, rodando, link, cpuPct, memMb, memPct, discoMb }] }`. Sem chave do Easypanel: `{ configurado: false }`. Erro: código 502 com `{ configurado: true, erro }`. Guarda a resposta por 2 s para não sobrecarregar o Easypanel. Senhas e variáveis que o Easypanel manda junto **nunca** saem do servidor |
| GET | `/api/ao-vivo` | Sim | nada (usa o cookie) | **Linha aberta** (Server-Sent Events) com cada tela. Manda: `ola` `{ versao, eu }` ao conectar · `mudanca` `{ id, tipo: criou\|apagou\|alterou, quemId, quem, frase, quando }` quando alguém muda algo (vira o aviso no canto) · `tela` quando dados mudam sozinhos (ex.: WhatsApp conectou) · `presenca` quando alguém abre/fecha o painel · `sair` quando o login venceu ou o acesso foi removido. Sinal de vida a cada 20 s, e o login é conferido de novo a cada sinal. Não renova o login. Não manda senhas, chaves nem o conteúdo de antes/depois da Auditoria |
| POST | `/api/presenca` | Sim | nada (usa o cookie) | `{ eu, online: [{ id, nome, fotoUrl, aparelhos }] }`. A tela chama a cada 15 s para dizer "estou aqui" e saber quem mais está online (janela de 45 s). Não renova o login e não grava no banco |
| POST | `/api/local/desligar` | Não | nada | Só funciona no PC (banco PGlite + endereço localhost): fecha o banco salvando e desliga o painel. No servidor responde erro |

Sem login, as rotas protegidas respondem **401** `{ "erro": "Sessão expirada. Entre de novo." }`
e a tela volta para `/entrar`. As rotas que se atualizam sozinhas usam a checagem **sem
renovar** o login, para o painel aberto parado ainda expirar em 30 minutos.

## 2. Ações de formulário (server actions)

Todas começam conferindo o login (`exigirAdmin`). As de acessos conferem também se é o dono.

| Tela | Ação | O que faz |
|---|---|---|
| /entrar | `entrar` | Confere e-mail e senha, cria a sessão e grava o cookie `syn_sessao` |
| menu | `sairDoPainel` | Apaga a sessão e o cookie |
| /clinicas/nova | `novaClinica` | Cria a clínica (com o Modelo padrão) e dispara a montagem "criar" em segundo plano (Evolution + n8n) |
| Clínica → Visão geral | `salvarDadosClinica`, `excluirClinicaAcao`, `tentarDeNovoAcao`, `montarAgoraAcao`, `criarFichaCrm` | Salva dados (e sincroniza, se já montada); manda para a lixeira (com o nome digitado) e desmonta lá fora; continua a montagem da etapa que falhou; monta uma clínica antiga; cria ficha na Operação |
| Controle → Lixeira | `restaurarClinicaAcao`, `apagarDeVezAcao`, `tentarDeNovoAcao` | Restaura e monta de novo; apaga de vez (só se a desmontagem deu certo) |
| Clínica → WhatsApp | `acaoConectar`, `gerarQr`, `conferirWhatsapp`, `acaoVincular`, `acaoDesconectar` | Cria instância na Evolution; pega o QR; confere se conectou (e atualiza foto, número e nome); liga instância existente; desconecta |
| Clínica → Telegram | `acaoSalvarTelegram`, `acaoTesteTelegram` | Salva chat ID e link; manda mensagem de teste |
| Clínica → IA | `acaoSalvarIa`, `acaoAlternarIa` | Salva prompt, modelo e limite; liga/desliga |
| Clínica → Regras | `acaoSalvarRegras` | Salva horários, pausa humana e números ignorados |
| Dashboard → Lançamentos | `acaoNovoLancamento`, `acaoApagarLancamento` | Cria / apaga lançamento |
| Operação (antigo CRM) | `acaoNovoContato`, `acaoSalvarContato`, `acaoMoverEtapa`, `acaoNota`, `acaoVirarClinica` | Cria, salva, muda etapa (chamada ao soltar o cartão arrastado), anota, vira clínica |
| Configurações → Perfil | `acaoSalvarPerfil`, `acaoTrocarSenha` | Nome/foto; troca a própria senha (bloqueado para o dono) |
| Configurações → APIs | `acaoSalvarApi`, `acaoVerificarGrupo` | Salva/remove uma chave (cifrada) e confere; confere o grupo de novo |
| Configurações → Acessos | `acaoCriarAcesso`, `acaoSenhaDeOutro`, `acaoRemoverAcesso`, `acaoSairOutros` | Só o dono: cria, troca senha, remove. Todos: sair dos outros aparelhos |
| Configurações → Aparência | `acaoSalvarCores` | Salva as cores do painel (tabela `preferencias`) |
