/**
 * Catálogo das ações registradas na Auditoria: como cada uma aparece em texto
 * e de que cor é o aviso ao vivo. Vale para a tela Auditoria e para os avisos.
 *
 * Nova ação no painel? Acrescente aqui (frase + tipo), senão o aviso sai genérico.
 */
import { rotuloEtapa } from "./etapas";

/** verde = algo entrou · vermelho = algo saiu · amarelo = algo mudou */
export type TipoMudanca = "criou" | "apagou" | "alterou";

type Acao = {
  /** Texto curto para a tabela da Auditoria. */
  rotulo: string;
  /** Frase do aviso, depois do nome de quem fez. {alvo} vira o nome da coisa. */
  frase: string;
  tipo: TipoMudanca;
};

export const ACOES: Record<string, Acao> = {
  "clinica.criar": { rotulo: "Cadastrou cliente", frase: "cadastrou o cliente {alvo}", tipo: "criou" },
  "clinica.atualizar": { rotulo: "Alterou dados do cliente", frase: "alterou os dados do cliente {alvo}", tipo: "alterou" },
  "clinica.excluir": { rotulo: "Mandou cliente para a lixeira", frase: "mandou o cliente {alvo} para a lixeira", tipo: "apagou" },
  "clinica.restaurar": { rotulo: "Restaurou cliente da lixeira", frase: "restaurou o cliente {alvo} da lixeira", tipo: "criou" },
  "clinica.apagar": { rotulo: "Apagou cliente de vez", frase: "apagou o cliente {alvo}", tipo: "apagou" },
  "clinica.teste_fim": { rotulo: "Ligou ou desligou os avisos e o desligamento da IA no fim do teste grátis", frase: "mudou os avisos de fim do teste grátis do cliente {alvo}", tipo: "alterou" },
  "whatsapp.conectar": { rotulo: "Conectou WhatsApp", frase: "conectou o WhatsApp do cliente {alvo}", tipo: "criou" },
  "whatsapp.vincular": { rotulo: "Vinculou canal de WhatsApp", frase: "vinculou o WhatsApp do cliente {alvo}", tipo: "criou" },
  "whatsapp.numero": { rotulo: "Trocou o número do WhatsApp", frase: "trocou o número do WhatsApp do cliente {alvo}", tipo: "alterou" },
  "whatsapp.desconectar": { rotulo: "Desconectou WhatsApp", frase: "desconectou o WhatsApp do cliente {alvo}", tipo: "apagou" },
  "telegram.salvar": { rotulo: "Alterou Telegram", frase: "alterou o Telegram do cliente {alvo}", tipo: "alterou" },
  "ia.salvar": { rotulo: "Alterou configuração da IA", frase: "alterou a IA do cliente {alvo}", tipo: "alterou" },
  "ia.rascunho": { rotulo: "Salvou rascunho do prompt", frase: "salvou um rascunho do prompt do cliente {alvo}", tipo: "alterou" },
  "ia.publicar": { rotulo: "Publicou o prompt", frase: "publicou um prompt novo no cliente {alvo}", tipo: "alterou" },
  // 23–24/11/2026
  "ia.desligar_todas": { rotulo: "Desligou TODAS as IAs", frase: "desligou a IA de todos os clientes (emergência)", tipo: "alterou" },
  "ia.religar_todas": { rotulo: "Ligou de novo as IAs desligadas", frase: "ligou de novo as IAs que a emergência tinha desligado", tipo: "alterou" },
  "ia.limite": { rotulo: "IA desligada pelo limite de gasto", frase: "a IA do cliente {alvo} desligou sozinha ao chegar no limite do mês", tipo: "alterou" },
  "ia.espera": { rotulo: "Mudou o tempo para a IA responder", frase: "mudou o tempo para a IA responder no cliente {alvo}", tipo: "alterou" },
  "ia.numeros": { rotulo: "Mudou os números que a IA responde", frase: "mudou os números que a IA responde no cliente {alvo}", tipo: "alterou" },
  "ia.contato_pessoal.bloquear": { rotulo: "A IA nunca responde este contato", frase: "colocou um contato em “a IA nunca responde” no cliente {alvo}", tipo: "alterou" },
  "ia.contato_pessoal.liberar": { rotulo: "A IA voltou a poder responder o contato", frase: "tirou um contato de “a IA nunca responde” no cliente {alvo}", tipo: "alterou" },
  "ia.agenda": { rotulo: "Mudou se a IA pode agendar", frase: "mudou se a IA pode agendar no cliente {alvo}", tipo: "alterou" },
  "ia.voltar": { rotulo: "A IA voltou a atender uma conversa", frase: "fez a IA voltar a atender uma conversa do cliente {alvo}", tipo: "alterou" },
  "ia.comportamento.cliente": { rotulo: "Escolheu o comportamento da IA do cliente", frase: "escolheu o comportamento da IA de {alvo}", tipo: "alterou" },
  "ia.agenda.google": { rotulo: "Ligou a agenda do Google do cliente", frase: "mudou a agenda do Google de {alvo}", tipo: "alterou" },
  "acesso.areas": { rotulo: "Mudou as áreas de um acesso", frase: "mudou as áreas que {alvo} vê", tipo: "alterou" },
  "ia.ritmo": { rotulo: "Mudou o ritmo das respostas da IA", frase: "mudou o ritmo das respostas da IA de {alvo}", tipo: "alterou" },
  "ia.audio": { rotulo: "Ligou/desligou a IA ouvir áudio", frase: "mudou se a IA ouve áudio em {alvo}", tipo: "alterou" },
  "contrato.criar": { rotulo: "Criou contrato", frase: "criou um contrato", tipo: "criou" },
  "contrato.campos": { rotulo: "Mudou campos do contrato", frase: "mudou os campos de um contrato", tipo: "alterou" },
  "contrato.liberar": { rotulo: "Liberou contrato para o cliente", frase: "liberou um contrato para o cliente", tipo: "alterou" },
  "contrato.preenchido": { rotulo: "Cliente preencheu contrato", frase: "o cliente preencheu um contrato", tipo: "alterou" },
  "contrato.arquivo": { rotulo: "Guardou arquivo de contrato", frase: "guardou um arquivo de contrato", tipo: "criou" },
  "contrato.cancelar": { rotulo: "Cancelou contrato", frase: "cancelou um contrato", tipo: "apagou" },
  "contrato.excluir": { rotulo: "Excluiu rascunho de contrato", frase: "excluiu um rascunho de contrato", tipo: "apagou" },
  "contrato.modelo": { rotulo: "Mudou modelo de contrato", frase: "mudou um modelo de contrato", tipo: "alterou" },
  "contrato.dados_syn": { rotulo: "Mudou dados da SYN nos contratos", frase: "mudou os dados da SYN nos contratos", tipo: "alterou" },
  "contrato.acesso": { rotulo: "Mudou acesso aos contratos", frase: "mudou o acesso aos contratos de {alvo}", tipo: "alterou" },
  "conversa.apagar": { rotulo: "Apagou uma conversa", frase: "apagou uma conversa de {alvo}", tipo: "apagou" },
  "ia.comportamento": { rotulo: "Mudou o comportamento da IA", frase: "mudou os nichos do comportamento da IA", tipo: "alterou" },
  "ia.cardapio.trocar": { rotulo: "Trocou o cardápio", frase: "mandou um cardápio novo de {alvo}", tipo: "alterou" },
  "ia.cardapio.remover": { rotulo: "Removeu o cardápio", frase: "removeu o cardápio de {alvo}", tipo: "apagou" },
  "ia.cardapio.precos": { rotulo: "Mudou preços do cardápio", frase: "mudou preços do cardápio de {alvo}", tipo: "alterou" },
  "ia.precos": { rotulo: "Mudou preços e promoções", frase: "mudou os preços e promoções de {alvo}", tipo: "alterou" },
  "ia.cardapio.corrigir": { rotulo: "Corrigiu o cardápio", frase: "corrigiu o texto do cardápio de {alvo}", tipo: "alterou" },
  "ia.catalogos.ligar": { rotulo: "Ligou ou desligou a tela Catálogos", frase: "mudou a tela Catálogos do cliente {alvo}", tipo: "alterou" },
  "ia.catalogo.adicionar": { rotulo: "Adicionou catálogo", frase: "adicionou um catálogo do cliente {alvo}", tipo: "criou" },
  "ia.catalogo.trocar": { rotulo: "Mudou catálogo", frase: "mudou um catálogo do cliente {alvo}", tipo: "alterou" },
  "ia.catalogo.remover": { rotulo: "Removeu catálogo", frase: "removeu um catálogo do cliente {alvo}", tipo: "apagou" },
  "ia.catalogo.vencer": { rotulo: "Catálogo vencido apagado", frase: "apagou um catálogo vencido do cliente {alvo}", tipo: "apagou" },
  "ia.base.adicionar": { rotulo: "Adicionou à base de dados", frase: "adicionou um item à base de dados do cliente {alvo}", tipo: "criou" },
  "ia.base.editar": { rotulo: "Editou a base de dados", frase: "editou um item da base de dados do cliente {alvo}", tipo: "alterou" },
  "ia.base.trocar": { rotulo: "Trocou um arquivo da base de dados", frase: "trocou um arquivo da base de dados do cliente {alvo}", tipo: "alterou" },
  "ia.base.remover": { rotulo: "Removeu da base de dados", frase: "removeu um item da base de dados do cliente {alvo}", tipo: "apagou" },
  "crm.interacao": { rotulo: "Registrou contato com lead", frase: "registrou um contato com o lead {alvo}", tipo: "alterou" },
  "lancamento.editar": { rotulo: "Editou lançamento", frase: "editou o lançamento {alvo}", tipo: "alterou" },
  "clinicas.ordem": { rotulo: "Mudou a ordem dos clientes", frase: "mudou a ordem da lista de clientes", tipo: "alterou" },
  "controle.numero.trocar": { rotulo: "Trocou o número da SYN", frase: "começou a troca do número de WhatsApp da SYN", tipo: "alterou" },
  "controle.grupo.criar": { rotulo: "Criou grupo do WhatsApp", frase: "criou um grupo do WhatsApp pelo painel", tipo: "criou" },
  "controle.grupo.ligar": { rotulo: "Ligou grupo do WhatsApp", frase: "ligou um grupo do WhatsApp ao painel", tipo: "criou" },
  "controle.grupo.editar": { rotulo: "Alterou grupo do WhatsApp", frase: "mudou a função de um grupo do WhatsApp", tipo: "alterou" },
  "controle.grupo.avisos": { rotulo: "Mudou os avisos do grupo", frase: "mudou quais avisos um grupo recebe", tipo: "alterou" },
  "controle.grupo.n8n": { rotulo: "Montou o grupo no n8n", frase: "montou a pasta e o fluxo de um grupo no n8n", tipo: "criou" },
  "controle.grupo.desligar": { rotulo: "Tirou grupo do painel", frase: "tirou um grupo do WhatsApp do painel", tipo: "apagou" },
  "ia.descartar_rascunho": { rotulo: "Descartou rascunho do prompt", frase: "descartou o rascunho do prompt do cliente {alvo}", tipo: "alterou" },
  "ia.ligar": { rotulo: "Ligou a IA", frase: "ligou a IA do cliente {alvo}", tipo: "alterou" },
  "ia.desligar": { rotulo: "Desligou a IA", frase: "desligou a IA do cliente {alvo}", tipo: "alterou" },
  // {alvo} já vem como "Bella no modo Teste" (ao-vivo.ts e inicio.ts montam)
  "ia.modo": { rotulo: "Trocou o modo de resposta", frase: "colocou o cliente {alvo}", tipo: "alterou" },
  "ia.teste.salvar": { rotulo: "Alterou o modo teste", frase: "alterou a mensagem e os números de teste do cliente {alvo}", tipo: "alterou" },
  "ia.contato.ligar": { rotulo: "Ligou a resposta para um contato", frase: "ligou a resposta automática para {alvo}", tipo: "alterou" },
  "ia.contato.desligar": { rotulo: "Desligou a resposta para um contato", frase: "desligou a resposta automática para {alvo}", tipo: "alterou" },
  "ia.recurso.ligar": { rotulo: "Ligou a IA no Controle", frase: "ligou a IA em {alvo}", tipo: "alterou" },
  "ia.recurso.desligar": { rotulo: "Desligou a IA no Controle", frase: "desligou a IA em {alvo}", tipo: "alterou" },
  "regras.salvar": { rotulo: "Alterou regras", frase: "alterou as regras do cliente {alvo}", tipo: "alterou" },
  "regras.dias-especificos": { rotulo: "Mudou os dias específicos da IA", frase: "mudou os dias específicos do horário da IA", tipo: "alterou" },
  "financeiro.pago": { rotulo: "Marcou mensalidade como paga", frase: "marcou como paga a mensalidade do cliente {alvo}", tipo: "alterou" },
  "financeiro.implantacao": { rotulo: "Mudou o pagamento da implantação", frase: "mudou o pagamento da implantação do cliente {alvo}", tipo: "alterou" },
  "financeiro.desfazer_pago": { rotulo: "Desfez pagamento de mensalidade", frase: "desfez o pagamento da mensalidade do cliente {alvo}", tipo: "alterou" },
  "financeiro.vencimento": { rotulo: "Mudou o dia do vencimento", frase: "mudou o dia do vencimento do cliente {alvo}", tipo: "alterou" },
  "lancamento.criar": { rotulo: "Fez um lançamento", frase: "lançou {alvo}", tipo: "criou" },
  "lancamento.apagar": { rotulo: "Apagou um lançamento", frase: "apagou o lançamento {alvo}", tipo: "apagou" },
  "visual.estilo": { rotulo: "Mudou o estilo do visual", frase: "mudou o {alvo}", tipo: "alterou" },
  "cliente.acesso.criar": { rotulo: "Criou login do painel do cliente", frase: "criou o login {alvo} no painel do cliente", tipo: "criou" },
  "cliente.acesso.remover": { rotulo: "Removeu login do painel do cliente", frase: "removeu o login {alvo} do painel do cliente", tipo: "apagou" },
  "cliente.acesso.senha": { rotulo: "Trocou senha do painel do cliente", frase: "trocou a senha de {alvo} no painel do cliente", tipo: "alterou" },
  "crm.excluir": { rotulo: "Apagou lead da Operação", frase: "apagou o lead {alvo}", tipo: "apagou" },
  "crm.reuniao.cancelar": { rotulo: "Cancelou reunião", frase: "cancelou a reunião {alvo}", tipo: "apagou" },
  "crm.criar": { rotulo: "Adicionou contato na Operação", frase: "adicionou {alvo} na Operação", tipo: "criou" },
  "crm.atualizar": { rotulo: "Alterou contato da Operação", frase: "alterou o contato {alvo} na Operação", tipo: "alterou" },
  "crm.etapa": { rotulo: "Mudou etapa na Operação", frase: "moveu {alvo}", tipo: "alterou" },
  "crm.nota": { rotulo: "Anotou na Operação", frase: "fez uma anotação em {alvo}", tipo: "criou" },
  "crm.tarefa.concluir": { rotulo: "Concluiu tarefa da Operação", frase: "marcou como feita uma tarefa de {alvo}", tipo: "alterou" },
  "crm.tarefa.criar": { rotulo: "Criou tarefa na Agenda", frase: "criou a tarefa {alvo} na Agenda", tipo: "criou" },
  "crm.tarefa.mover": { rotulo: "Remarcou tarefa na Agenda", frase: "remarcou a tarefa {alvo}", tipo: "alterou" },
  "crm.tarefa.excluir": { rotulo: "Excluiu tarefa da Agenda", frase: "excluiu a tarefa {alvo}", tipo: "apagou" },
  "crm.cadencia.criar": { rotulo: "Criou cadência", frase: "criou a cadência {alvo}", tipo: "criou" },
  "crm.cadencia.editar": { rotulo: "Alterou cadência", frase: "alterou a cadência {alvo}", tipo: "alterou" },
  "crm.cadencia.excluir": { rotulo: "Excluiu cadência", frase: "excluiu a cadência {alvo}", tipo: "apagou" },
  "crm.cadencia.colocar": { rotulo: "Colocou leads em cadência", frase: "colocou leads na cadência {alvo}", tipo: "alterou" },
  "crm.cadencia.pausar": { rotulo: "Pausou cadência de lead", frase: "pausou a cadência de um lead", tipo: "alterou" },
  "crm.cadencia.tirar": { rotulo: "Tirou lead da cadência", frase: "tirou um lead da cadência", tipo: "alterou" },
  "crm.modelo.criar": { rotulo: "Criou modelo de mensagem", frase: "criou o modelo de mensagem {alvo}", tipo: "criou" },
  "crm.modelo.editar": { rotulo: "Alterou modelo de mensagem", frase: "alterou o modelo de mensagem {alvo}", tipo: "alterou" },
  "crm.modelo.excluir": { rotulo: "Excluiu modelo de mensagem", frase: "excluiu o modelo de mensagem {alvo}", tipo: "apagou" },
  "crm.prospeccao.desfazer": { rotulo: "Desfez um clique da Prospecção", frase: "desfez o último registro do lead {alvo}", tipo: "alterou" },
  "crm.adiar": { rotulo: "Adiou follow-ups", frase: "adiou o próximo contato de leads", tipo: "alterou" },
  "crm.responsavel": { rotulo: "Trocou responsável de leads", frase: "trocou o responsável de leads", tipo: "alterou" },
  "crm.importar": { rotulo: "Importou leads de planilha", frase: "importou leads de uma planilha", tipo: "criou" },
  "crm.minerar": { rotulo: "Cadastrou leads (mineração)", frase: "cadastrou leads no cadastro rápido da mineração", tipo: "criou" },
  "crm.meta.salvar": { rotulo: "Salvou meta da Operação", frase: "salvou a meta {alvo}", tipo: "alterou" },
  "crm.meta.excluir": { rotulo: "Tirou meta da Operação", frase: "tirou a meta {alvo}", tipo: "apagou" },
  "ia.followup": { rotulo: "Mudou o follow-up com IA", frase: "mudou o follow-up com IA de {alvo}", tipo: "alterou" },
  "google.conectar": { rotulo: "Conectou o Google", frase: "conectou o {alvo}", tipo: "alterou" },
  "google.desconectar": { rotulo: "Desconectou o Google", frase: "desconectou o {alvo}", tipo: "alterou" },
  "crm.reuniao.criar": { rotulo: "Criou reunião (Meet)", frase: "criou a reunião {alvo}", tipo: "criou" },
  "crm.agenda.modo": { rotulo: "Mudou o modo da agenda", frase: "deixou a agenda {alvo}", tipo: "alterou" },
  "crm.virar_clinica": { rotulo: "Transformou em cliente", frase: "transformou {alvo} em cliente", tipo: "criou" },
  "acesso.criar": { rotulo: "Criou acesso", frase: "criou um acesso para {alvo}", tipo: "criou" },
  "acesso.senha": { rotulo: "Trocou senha de acesso", frase: "trocou a senha de {alvo}", tipo: "alterou" },
  "acesso.remover": { rotulo: "Removeu acesso", frase: "removeu o acesso de {alvo}", tipo: "apagou" },
  "acesso.papel": { rotulo: "Mudou o tipo de acesso", frase: "mudou o tipo de acesso de {alvo}", tipo: "alterou" },
  "admin.criar": { rotulo: "Criou acesso ao painel", frase: "criou o acesso de {alvo}", tipo: "criou" },
  "senha.redefinir": { rotulo: "Redefiniu senha", frase: "redefiniu a senha de {alvo}", tipo: "alterou" },
  "senha.trocar": { rotulo: "Trocou a senha", frase: "trocou a própria senha", tipo: "alterou" },
  "perfil.atualizar": { rotulo: "Alterou o perfil", frase: "atualizou o próprio perfil", tipo: "alterou" },
  "sessoes.encerrar": { rotulo: "Encerrou outras sessões", frase: "encerrou as próprias sessões em outros aparelhos", tipo: "apagou" },
  "api.salvar": { rotulo: "Salvou chave de API", frase: "salvou a chave {alvo}", tipo: "alterou" },
  "api.remover": { rotulo: "Removeu chave de API", frase: "removeu a chave {alvo}", tipo: "apagou" },
  "opcao.criar": { rotulo: "Adicionou área/categoria", frase: "adicionou {alvo} em Nichos e categorias", tipo: "criou" },
  "opcao.renomear": { rotulo: "Renomeou área/categoria", frase: "mudou o nome para {alvo} em Nichos e categorias", tipo: "alterou" },
  "opcao.remover": { rotulo: "Removeu área/categoria", frase: "removeu {alvo} de Nichos e categorias", tipo: "apagou" },
  "opcao.ordem": { rotulo: "Mudou a ordem de áreas/categorias", frase: "mudou a ordem em Nichos e categorias", tipo: "alterou" },
  "aparencia.cores": { rotulo: "Mudou as cores", frase: "mudou as cores do painel", tipo: "alterou" },
  // registradas, mas não mudam dados: só aparecem na Auditoria
  "login.senha": { rotulo: "Digitou a senha", frase: "", tipo: "alterou" },
  "login.2fa": { rotulo: "Digitou o código de 2 etapas", frase: "", tipo: "alterou" },
  logout: { rotulo: "Saiu do painel", frase: "", tipo: "alterou" },
  "telegram.teste": { rotulo: "Enviou teste no Telegram", frase: "", tipo: "alterou" },
};

export const rotuloDaAcao = (acao: string) =>
  ACOES[acao]?.rotulo ?? (acao.startsWith("provisao.") ? rotuloEtapa(acao) : acao);

/**
 * Ações que viram aviso ao vivo (as que mudam alguma coisa). Etapas de montagem ("provisao.*")
 * não: o quadro de etapas já mostra cada uma ao vivo, e seriam avisos demais.
 */
export const geraAviso = (acao: string) => !acao.startsWith("provisao.") && ACOES[acao]?.frase !== "";

/** Tipo pelo catálogo; ação nova sem cadastro é deduzida pelo nome. */
export function tipoDaAcao(acao: string): TipoMudanca {
  const conhecida = ACOES[acao];
  if (conhecida) return conhecida.tipo;
  if (/\.(criar|conectar|vincular|nota)$/.test(acao)) return "criou";
  if (/\.(apagar|remover|desconectar|excluir)$/.test(acao)) return "apagou";
  return "alterou";
}

/** "Breno" + "cadastrou a clínica {alvo}" + "Bella" → "cadastrou a clínica Bella". */
export function fraseDaAcao(acao: string, alvo: string | null): string {
  const frase = ACOES[acao]?.frase || "fez uma alteração no painel";
  if (!frase.includes("{alvo}")) return frase;
  if (!alvo) return frase.replace(/ (?:(?:d[aeo]|em|no|para) )?\{alvo\}/, "").trim();
  // "a clínica {alvo}" + "Clínica Sorriso" → "a Clínica Sorriso" (sem repetir a palavra)
  const antes = frase.match(/(\S+) \{alvo\}/)?.[1];
  if (antes && alvo.toLocaleLowerCase("pt-BR").startsWith(`${antes.toLocaleLowerCase("pt-BR")} `)) {
    return frase.replace(`${antes} {alvo}`, alvo);
  }
  return frase.replace("{alvo}", alvo);
}
