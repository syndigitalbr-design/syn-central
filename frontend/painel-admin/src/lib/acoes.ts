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
  "clinica.criar": { rotulo: "Cadastrou clínica", frase: "cadastrou a clínica {alvo}", tipo: "criou" },
  "clinica.atualizar": { rotulo: "Alterou dados da clínica", frase: "alterou os dados da clínica {alvo}", tipo: "alterou" },
  "clinica.excluir": { rotulo: "Mandou clínica para a lixeira", frase: "mandou a clínica {alvo} para a lixeira", tipo: "apagou" },
  "clinica.restaurar": { rotulo: "Restaurou clínica da lixeira", frase: "restaurou a clínica {alvo} da lixeira", tipo: "criou" },
  "clinica.apagar": { rotulo: "Apagou clínica de vez", frase: "apagou a clínica {alvo}", tipo: "apagou" },
  "whatsapp.conectar": { rotulo: "Conectou WhatsApp", frase: "conectou o WhatsApp da clínica {alvo}", tipo: "criou" },
  "whatsapp.vincular": { rotulo: "Vinculou canal de WhatsApp", frase: "vinculou o WhatsApp da clínica {alvo}", tipo: "criou" },
  "whatsapp.numero": { rotulo: "Trocou o número do WhatsApp", frase: "trocou o número do WhatsApp da clínica {alvo}", tipo: "alterou" },
  "whatsapp.desconectar": { rotulo: "Desconectou WhatsApp", frase: "desconectou o WhatsApp da clínica {alvo}", tipo: "apagou" },
  "telegram.salvar": { rotulo: "Alterou Telegram", frase: "alterou o Telegram da clínica {alvo}", tipo: "alterou" },
  "ia.salvar": { rotulo: "Alterou configuração da IA", frase: "alterou a IA da clínica {alvo}", tipo: "alterou" },
  "ia.rascunho": { rotulo: "Salvou rascunho do prompt", frase: "salvou um rascunho do prompt da clínica {alvo}", tipo: "alterou" },
  "ia.publicar": { rotulo: "Publicou o prompt", frase: "publicou um prompt novo na clínica {alvo}", tipo: "alterou" },
  "ia.descartar_rascunho": { rotulo: "Descartou rascunho do prompt", frase: "descartou o rascunho do prompt da clínica {alvo}", tipo: "alterou" },
  "ia.ligar": { rotulo: "Ligou a IA", frase: "ligou a IA da clínica {alvo}", tipo: "alterou" },
  "ia.desligar": { rotulo: "Desligou a IA", frase: "desligou a IA da clínica {alvo}", tipo: "alterou" },
  // {alvo} já vem como "Bella no modo Teste" (ao-vivo.ts e inicio.ts montam)
  "ia.modo": { rotulo: "Trocou o modo de resposta", frase: "colocou a clínica {alvo}", tipo: "alterou" },
  "ia.teste.salvar": { rotulo: "Alterou o modo teste", frase: "alterou a mensagem e os números de teste da clínica {alvo}", tipo: "alterou" },
  "ia.contato.ligar": { rotulo: "Ligou a resposta para um contato", frase: "ligou a resposta automática para {alvo}", tipo: "alterou" },
  "ia.contato.desligar": { rotulo: "Desligou a resposta para um contato", frase: "desligou a resposta automática para {alvo}", tipo: "alterou" },
  "ia.recurso.ligar": { rotulo: "Ligou a IA no Controle", frase: "ligou a IA em {alvo}", tipo: "alterou" },
  "ia.recurso.desligar": { rotulo: "Desligou a IA no Controle", frase: "desligou a IA em {alvo}", tipo: "alterou" },
  "regras.salvar": { rotulo: "Alterou regras", frase: "alterou as regras da clínica {alvo}", tipo: "alterou" },
  "financeiro.pago": { rotulo: "Marcou mensalidade como paga", frase: "marcou como paga a mensalidade da clínica {alvo}", tipo: "alterou" },
  "financeiro.desfazer_pago": { rotulo: "Desfez pagamento de mensalidade", frase: "desfez o pagamento da mensalidade da clínica {alvo}", tipo: "alterou" },
  "financeiro.vencimento": { rotulo: "Mudou o dia do vencimento", frase: "mudou o dia do vencimento da clínica {alvo}", tipo: "alterou" },
  "lancamento.criar": { rotulo: "Fez um lançamento", frase: "lançou {alvo}", tipo: "criou" },
  "lancamento.apagar": { rotulo: "Apagou um lançamento", frase: "apagou o lançamento {alvo}", tipo: "apagou" },
  "crm.criar": { rotulo: "Adicionou contato na Operação", frase: "adicionou {alvo} na Operação", tipo: "criou" },
  "crm.atualizar": { rotulo: "Alterou contato da Operação", frase: "alterou o contato {alvo} na Operação", tipo: "alterou" },
  "crm.etapa": { rotulo: "Mudou etapa na Operação", frase: "moveu {alvo}", tipo: "alterou" },
  "crm.nota": { rotulo: "Anotou na Operação", frase: "fez uma anotação em {alvo}", tipo: "criou" },
  "crm.virar_clinica": { rotulo: "Transformou em clínica", frase: "transformou {alvo} em clínica cliente", tipo: "criou" },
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
