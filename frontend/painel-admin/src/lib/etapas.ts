/** Etapas de montagem (criar/sincronizar/excluir clínica ou recurso). Sem dependências: a tela
 * de Auditoria e o catálogo de ações também usam. */

/** Nome e explicação de cada etapa, para a tela (em português simples). */
export const ETAPAS: Record<string, { nome: string; explica: string }> = {
  "banco.clinica": { nome: "Banco", explica: "Grava o cliente e copia o Modelo padrão." },
  "banco.recurso": { nome: "Banco", explica: "Grava o recurso do Controle." },
  "evolution.instancia": { nome: "Instância do WhatsApp", explica: "Cria a conexão na Evolution e guarda a chave dela." },
  "evolution.webhook": { nome: "Webhook", explica: "Faz a Evolution mandar as mensagens para o motor do n8n." },
  "evolution.grupo": { nome: "Grupo do WhatsApp", explica: "Cria o grupo ou liga um que já existe." },
  "n8n.pasta": { nome: "Pasta no n8n", explica: "Cria a pasta com o nome dela no n8n." },
  "n8n.fluxo": { nome: "Fluxo de lógica", explica: "Cria o fluxo “Lógica — <nome>” dentro da pasta." },
  "banco.ids": { nome: "Ligações", explica: "Guarda no banco os IDs criados lá fora." },
  "banco.lixeira": { nome: "Lixeira", explica: "Tira das listas e para o atendimento (dá para restaurar por 30 dias)." },
  "evolution.logout": { nome: "Desconectar WhatsApp", explica: "Desconecta o número na Evolution." },
  "evolution.apagar": { nome: "Apagar instância", explica: "Apaga a conexão na Evolution." },
  "n8n.fluxo.apagar": { nome: "Apagar fluxo", explica: "Apaga o fluxo “Lógica — <nome>” no n8n." },
  "n8n.pasta.apagar": { nome: "Apagar pasta", explica: "Apaga a pasta no n8n." },
};

/** "provisao.evolution.webhook" → "Montagem: Webhook". */
export const rotuloEtapa = (acao: string) => `Montagem: ${ETAPAS[acao.replace(/^provisao\./, "")]?.nome ?? acao}`;
