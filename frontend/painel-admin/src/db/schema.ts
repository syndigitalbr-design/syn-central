import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const quando = (nome: string) =>
  timestamp(nome, { withTimezone: true }).notNull().defaultNow();

// ── Acesso ─────────────────────────────────────────────────────────────
export const admins = pgTable("admins", {
  id: id(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  senhaHash: text("senha_hash").notNull(),
  totpSegredoCifrado: text("totp_segredo_cifrado").notNull(),
  ultimoTotpContador: integer("ultimo_totp_contador").notNull().default(0),
  falhasLogin: integer("falhas_login").notNull().default(0),
  bloqueadoAte: timestamp("bloqueado_ate", { withTimezone: true }),
  /** Foto da conta Google (preenchida ao entrar com Google). */
  fotoUrl: text("foto_url"),
  /** "total" = muda tudo (menos acessos, que são do dono) · "leitura" = só vê (item K). */
  papel: text("papel", { enum: ["total", "leitura"] }).notNull().default("total"),
  /** Áreas que esta pessoa NÃO vê (02/12/2026; ver src/lib/auth/areas.ts). Vazio = vê tudo. */
  areasBloqueadas: text("areas_bloqueadas").array().notNull().default([]),
  /** Aniversário ("DD/MM", sem ano) para o parabéns no Início (02/12/2026). Vazio = não informado. */
  aniversario: text("aniversario").notNull().default(""),
  /** Pode ver e mexer nos Contratos (03/12/2026). Quem libera é o dono; "só leitura" nunca acessa. */
  contratosLiberado: boolean("contratos_liberado").notNull().default(false),
  criadoEm: quando("criado_em"),
});

/** etapa: "2fa" (senha ok, falta código) ou "ativa". Só o hash do token fica aqui. */
export const sessoes = pgTable("sessoes", {
  id: id(),
  adminId: uuid("admin_id")
    .notNull()
    .references(() => admins.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  etapa: text("etapa", { enum: ["2fa", "ativa"] }).notNull(),
  criadaEm: quando("criada_em"),
  ultimoUso: quando("ultimo_uso"),
  /** Última vez que a tela deu sinal de vida (para "quem está online"). Não renova o login. */
  vistoEm: timestamp("visto_em", { withTimezone: true }),
});

// ── Clínicas e configuração (o n8n lê daqui) ───────────────────────────
export const clinicas = pgTable("clinicas", {
  id: id(),
  nome: text("nome").notNull(),
  slug: text("slug").notNull().unique(),
  /** Posição na lista de Clientes (arrastar; 24/11/2026). Vazio = depois dos ordenados, por nome. */
  ordem: integer("ordem"),
  nicho: text("nicho").notNull(),
  responsavel: text("responsavel"),
  telefone: text("telefone"),
  status: text("status", { enum: ["implantacao", "ativa", "pausada"] })
    .notNull()
    .default("implantacao"),
  /** Quanto a clínica paga por mês (vira receita automática no Dashboard). */
  mensalidadeCentavos: integer("mensalidade_centavos").notNull().default(0),
  /** Nome do plano contratado (aparece no painel do cliente, ex.: "Professional"). Vazio = sem nome. */
  plano: text("plano"),
  /** Dia do mês em que a mensalidade vence (1 a 28). */
  vencimentoDia: integer("vencimento_dia").notNull().default(10),
  criadaEm: quando("criada_em"),
  /** Pasta "Clínica — <nome>" e fluxo "Lógica — <nome>" no n8n (o motor chama o fluxo por este ID). */
  n8nPastaId: text("n8n_pasta_id"),
  n8nFluxoId: text("n8n_fluxo_id"),
  /** Lixeira: excluída some das listas e o motor para de atender; apagada de vez em `apagar_em`. */
  excluidaEm: timestamp("excluida_em", { withTimezone: true }),
  apagarEm: timestamp("apagar_em", { withTimezone: true }),
});

const refClinica = () =>
  uuid("clinica_id")
    .primaryKey()
    .references(() => clinicas.id, { onDelete: "cascade" });

export const clinicaWhatsapp = pgTable("clinica_whatsapp", {
  clinicaId: refClinica(),
  instancia: text("instancia").unique(),
  status: text("status", {
    enum: ["sem_instancia", "desconectado", "conectando", "conectado"],
  })
    .notNull()
    .default("sem_instancia"),
  atualizadoEm: quando("atualizado_em"),
  /** Foto de perfil do WhatsApp conectado (imagem pequena guardada aqui; a do WhatsApp vence). */
  foto: text("foto"),
  fotoAtualizadaEm: timestamp("foto_atualizada_em", { withTimezone: true }),
  /** Número e nome do perfil do WhatsApp conectado. */
  numero: text("numero"),
  nomePerfil: text("nome_perfil"),
  /** Número que a clínica DEVE conectar (digitado ao criar e conferido na Evolution). Só dígitos, com 55. */
  numeroEsperado: text("numero_esperado"),
  /** Chave própria da instância que a Evolution devolve ao criar (cifrada com APP_SECRET_KEY). */
  instanciaChaveCifrada: text("instancia_chave_cifrada"),
  /** Webhook da instância apontando para o motor do n8n (conferido em cada sincronização). */
  webhookOk: boolean("webhook_ok").notNull().default(false),
  webhookUrl: text("webhook_url"),
  /**
   * Quando o painel desconectou (23/11/2026). Enquanto estiver preenchido, um "conectado" da
   * Evolution é tratado como informação velha (ela às vezes trava dizendo "open" depois que o
   * aparelho já saiu do celular) e a tela continua desconectada. Some ao gerar QR/código novo.
   */
  desconectadoEm: timestamp("desconectado_em", { withTimezone: true }),
  /**
   * Quando o WhatsApp ATUAL foi conectado (04/12/2026): novo QR/código lido ou número trocado. O painel
   * do cliente só mostra conversas e números daqui para a frente (o que veio antes fica guardado, só
   * não aparece). Vazio = mostra tudo.
   */
  conectadoEm: timestamp("conectado_em", { withTimezone: true }),
  /**
   * API OFICIAL DA META (03/12/2026, etapa 4). `conexao` = por onde o cliente fala: "evolution" (QR Code,
   * o de sempre) ou "meta" (API oficial). Os campos meta_* só valem no modo "meta".
   */
  conexao: text("conexao", { enum: ["evolution", "meta"] }).notNull().default("evolution"),
  /** Phone Number ID do número na Meta (é por ele que as mensagens chegam e saem). */
  metaPhoneNumberId: text("meta_phone_number_id").unique(),
  /** Conta do WhatsApp (WABA) do cliente; vazio = a conta padrão da SYN. */
  metaWabaId: text("meta_waba_id"),
  /** Token próprio (só se o cliente tiver a conta dele); cifrado. Vazio = o token da SYN. */
  metaTokenCifrado: text("meta_token_cifrado"),
  /** PIN de duas etapas criado pelo painel ao ativar o número; cifrado. */
  metaPinCifrado: text("meta_pin_cifrado"),
  /** O que a Meta devolveu na última conferência. */
  metaNumero: text("meta_numero"),
  metaNome: text("meta_nome"),
  metaQualidade: text("meta_qualidade"),
  metaLimite: text("meta_limite"),
  metaStatus: text("meta_status"),
  metaErro: text("meta_erro"),
  metaConferidoEm: timestamp("meta_conferido_em", { withTimezone: true }),
  /** Qual modelo aprovado cada automação usa fora das 24 h (etapa 5): { lembrete, followup }. */
  metaModelos: jsonb("meta_modelos").notNull().default({}),
});

export const clinicaTelegram = pgTable("clinica_telegram", {
  clinicaId: refClinica(),
  chatId: text("chat_id"),
  link: text("link"),
});

export const clinicaIa = pgTable("clinica_ia", {
  clinicaId: refClinica(),
  ligada: boolean("ligada").notNull().default(false),
  /** Prompt PUBLICADO: é o que o motor do n8n usa no WhatsApp. */
  prompt: text("prompt").notNull().default(""),
  /** Rascunho do simulador (item J): só vale depois de "Publicar". Vazio = sem rascunho. */
  promptRascunho: text("prompt_rascunho"),
  modelo: text("modelo").notNull().default(""),
  /** Limite de gasto da IA por mês, em CENTAVOS DE DÓLAR (US$ 20,00 = 2000). 0 = sem limite. */
  limiteMensalCentavos: integer("limite_mensal_centavos").notNull().default(0),
  /** Quanto a IA já gastou no mês, em CENTAVOS DE DÓLAR (o n8n soma o custo de cada resposta). */
  gastoMesCentavos: integer("gasto_mes_centavos").notNull().default(0),
  /**
   * Como a clínica responde no WhatsApp: "desligado" (só grava e mostra), "teste" (manda
   * `mensagem_teste`, sem IA e sem custo) ou "ia" (prompt + modelo). `ligada` = (modo "ia").
   */
  modoResposta: text("modo_resposta", { enum: ["desligado", "teste", "ia"] }).notNull().default("desligado"),
  /** Quantos segundos a IA espera depois da última mensagem do contato para responder (junta as seguidas). */
  esperaSegundos: integer("espera_segundos").notNull().default(5),
  /**
   * Ritmo das respostas (02/12/2026): "padrao" = tempo total `esperaSegundos` (30% silêncio, 70%
   * digitando); "realista" = humanizado, com os ajustes de `ritmo` (src/lib/ritmo-ia.ts).
   */
  /** A IA ouve áudio (02/12/2026): transcreve e responde. Só nos planos PRO e ELITE (src/lib/audio-ia.ts). */
  audioLigado: boolean("audio_ligado").notNull().default(false),
  ritmoModo: text("ritmo_modo", { enum: ["padrao", "realista"] }).notNull().default("realista"), // humanizado é o padrão desde 11/12/2026
  ritmo: jsonb("ritmo").notNull().default({}),
  /** Números que a IA responde (24/11/2026). Vazio = responde todo mundo. Os outros aparecem em Conversas, mas sem resposta. */
  numerosIa: text("numeros_ia").array().notNull().default([]),
  /**
   * Follow-up com IA (25/11/2026, aba Base de dados): quando o contato para de responder, a IA
   * retoma a conversa depois de `followupHoras`, no máximo `followupMax` vezes seguidas.
   */
  followupLigado: boolean("followup_ligado").notNull().default(false),
  followupHoras: integer("followup_horas").notNull().default(24),
  followupMax: integer("followup_max").notNull().default(1),
  /** Como a IA deve fazer o follow-up (vazio = só retomar a conversa com educação). */
  followupInstrucao: text("followup_instrucao").notNull().default(""),
  /** A IA pode falar de agendamento? (24/11/2026) Desligado = ela nunca agenda, mesmo se o prompt mandar. */
  agendaLigada: boolean("agenda_ligada").notNull().default(false),
  /**
   * Agenda real (02/12/2026): o ID da agenda do Google deste cliente (compartilhada com o Google da
   * SYN). Com ele, o sistema lê os horários ocupados, a IA recebe só os livres e o horário combinado
   * vira evento nessa agenda. Vazio = a IA não consulta agenda nenhuma.
   */
  agendaCalendario: text("agenda_calendario").notNull().default(""),
  /** Quanto dura um atendimento, em minutos (tamanho de cada horário livre). */
  agendaDuracaoMin: integer("agenda_duracao_min").notNull().default(60),
  /** Fuso horário da agenda deste cliente (03/12/2026). O Brasil não tem horário de verão. */
  agendaFuso: text("agenda_fuso").notNull().default("America/Sao_Paulo"),
  /**
   * Comportamento da IA deste cliente (25/11/2026): ids das categorias de Configurações → Comportamento
   * da IA que valem para ele. null = o padrão (as marcadas como "Padrão" lá).
   */
  comportamentoIds: text("comportamento_ids").array(),
  mensagemTeste: text("mensagem_teste")
    .notNull()
    .default("Olá! Esta é uma resposta de teste da SYN. Recebemos sua mensagem."),
  /** Modo teste: se tiver números, SÓ eles são processados (o resto nem é gravado). Só dígitos, com 55. */
  numerosTeste: text("numeros_teste").array().notNull().default([]),
  /** Gasto exato do mês em milionésimos de dólar (uma resposta do Haiku custa ~300). O em centavos acompanha. */
  gastoMesMicrodolares: bigint("gasto_mes_microdolares", { mode: "number" }).notNull().default(0),
  /** Sobra em milionésimos de real que ainda não virou 1 centavo no financeiro (custos_ia). */
  custoPendenteMicroreais: bigint("custo_pendente_microreais", { mode: "number" }).notNull().default(0),
  /** Quem mexeu por último no rascunho do prompt e quando (rascunho salvo sozinho, ao vivo). */
  promptRascunhoPor: uuid("prompt_rascunho_por"),
  promptRascunhoEm: timestamp("prompt_rascunho_em", { withTimezone: true }),
});

/** Cada vez que um prompt é publicado (histórico de versões do simulador, item J). */
export const promptVersoes = pgTable(
  "prompt_versoes",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    texto: text("texto").notNull(),
    publicadoPor: uuid("publicado_por").references(() => admins.id, { onDelete: "set null" }),
    publicadoEm: quando("publicado_em"),
  },
  (t) => [index("prompt_versoes_clinica_idx").on(t.clinicaId, t.publicadoEm)],
);

/** Mensagens prontas da clínica (o motor do n8n usa). Vazio = o motor usa o padrão dele. */
export type MensagensClinica = {
  boasVindas?: string;
  foraDoHorario?: string;
  passandoParaHumano?: string;
};

/** horarios: { seg: [["08:00","18:00"]], ..., dom: [] } */
export type Horarios = Record<
  "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom",
  [string, string][]
>;

export const clinicaRegras = pgTable("clinica_regras", {
  clinicaId: refClinica(),
  horarios: jsonb("horarios").$type<Partial<Horarios>>().notNull().default({}),
  numerosIgnorados: text("numeros_ignorados").array().notNull().default([]),
  pausaHumanaMinutos: integer("pausa_humana_minutos").notNull().default(90),
  mensagens: jsonb("mensagens").$type<MensagensClinica>().notNull().default({}),
  /** Responder fora do horário (25/11/2026): ligado = a IA responde mesmo fora dos horários acima. */
  responderForaHorario: boolean("responder_fora_horario").notNull().default(false),
});

/** Um serviço que se agenda (03/12/2026): nome, quanto tempo ocupa na agenda, preço e observação. */
export type ServicoAgenda = { nome: string; duracaoMin: number; preco: string; observacao: string };
/** Quem atende (03/12/2026): nome, o que faz, em que dias/horários e observação. */
export type ProfissionalAgenda = { nome: string; funcao: string; quando: string; observacao: string };
/** Dias sem atendimento (feriado, férias, reforma…): de/até em "AAAA-MM-DD". */
export type BloqueioAgenda = { de: string; ate: string; motivo: string };
/**
 * DATA ESPECIAL (24/12/2026, pedido do Breno para a Rock's Pizza Bar): o dono muda um dia só, sem
 * mexer no padrão nem no prompt. "abre" = abre num dia que normalmente fecha (ex.: segunda);
 * "evento" = uma promoção a mais naquele dia (ex.: happy hour na terça); "fechado" (31/12/2026) = não
 * abre nesse dia, para nada. `das`/`ate` = "HH:MM" ou "".
 */
export type DataEspecial = { tipo: "abre" | "evento" | "fechado"; data: string; nome: string; das: string; ate: string; obs: string };
/** Os combinados da agenda que a IA explica (texto livre de cada um; vazio = a IA não fala disso). */
export type CombinadosAgenda = {
  cancelamento?: string;
  atraso?: string;
  preparo?: string;
  pagamento?: string;
  chegada?: string;
  confirmacao?: string;
  outros?: string;
};

/**
 * BASE DA AGENDA DE CADA CLIENTE (03/12/2026, pedido do Matheus: "facilite a agenda em TUDO").
 * Tudo o que a IA precisa para agendar certo, num lugar só (aba Agenda do cliente): serviços com
 * duração, quem atende, regras de horário (antecedência, quantos dias à frente, folga entre
 * atendimentos), dias fechados, o que pedir à pessoa e os combinados (cancelamento, atraso…).
 * O horário de atendimento continua em clinica_regras.horarios (aba Regras).
 */
export const clinicaAgenda = pgTable("clinica_agenda", {
  clinicaId: refClinica(),
  servicos: jsonb("servicos").$type<ServicoAgenda[]>().notNull().default([]),
  profissionais: jsonb("profissionais").$type<ProfissionalAgenda[]>().notNull().default([]),
  /** Só oferece horários a partir de agora + isto (minutos). */
  antecedenciaMin: integer("antecedencia_min").notNull().default(60),
  /** Quantos dias para a frente a IA oferece horários. */
  diasAFrente: integer("dias_a_frente").notNull().default(7),
  /** Folga entre um atendimento e outro (minutos): limpeza da sala, atraso… */
  intervaloMin: integer("intervalo_min").notNull().default(0),
  bloqueios: jsonb("bloqueios").$type<BloqueioAgenda[]>().notNull().default([]),
  /** O que a IA pede à pessoa antes de confirmar (ids de PEDIR_AO_AGENDAR em src/lib/agenda-config.ts). */
  pedir: text("pedir").array().notNull().default(["nome"]),
  combinados: jsonb("combinados").$type<CombinadosAgenda>().notNull().default({}),
  /** Lembrete no WhatsApp antes do horário marcado pela IA (03/12/2026): quantas horas antes. 0 = sem lembrete. */
  lembreteHoras: integer("lembrete_horas").notNull().default(24),
  /** Texto do lembrete ("" = o padrão). Pode usar {nome}, {servico}, {quando} e {empresa}. */
  lembreteTexto: text("lembrete_texto").notNull().default(""),
  /**
   * Horário da AGENDA (05/12/2026, Matheus: "agenda é uma coisa, regras é outra"): só para os horários
   * livres que a IA oferece e marca. A IA continua respondendo pelo horário das Regras
   * (clinica_regras.horarios). Vazio = segunda a sexta, das 8h às 18h.
   */
  horarios: jsonb("horarios").$type<Partial<Horarios>>().notNull().default({}),
  /** E-mails da equipe que recebem o convite de todo horário marcado pela IA (04/12/2026). */
  convidados: text("convidados").array().notNull().default([]),
  /** Endereço ou link (ex.: Google Meet) que vai no evento marcado pela IA (04/12/2026). */
  local: text("local").notNull().default(""),
  /**
   * Datas especiais (24/12/2026): dias em que abre fora do padrão e promoções a mais (ex.: happy hour
   * extra). O próprio cliente edita no painel dele; NÃO passa pelo salvar da base da agenda.
   */
  datasEspeciais: jsonb("datas_especiais").$type<DataEspecial[]>().notNull().default([]),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

// ── Atendimento (o n8n grava aqui) ─────────────────────────────────────
const fkClinica = () =>
  uuid("clinica_id")
    .notNull()
    .references(() => clinicas.id, { onDelete: "cascade" });

/**
 * Dono de contatos, conversas e mensagens: uma clínica OU um recurso do Controle (ex.: o grupo
 * "SYN | Teste IA"). Exatamente um dos dois é preenchido (trava `*_um_dono`).
 */
const donoClinica = () => uuid("clinica_id").references(() => clinicas.id, { onDelete: "cascade" });
const donoRecurso = () => uuid("recurso_id").references(() => recursosControle.id, { onDelete: "cascade" });
const umDono = (nome: string, t: { clinicaId: unknown; recursoId: unknown }) =>
  check(nome, sql`num_nonnulls(${t.clinicaId}, ${t.recursoId}) = 1`);

export const contatos = pgTable(
  "contatos",
  {
    id: id(),
    clinicaId: donoClinica(),
    recursoId: donoRecurso(),
    /** Número (só dígitos, com 55) ou, num grupo, o id do grupo (…@g.us). */
    telefone: text("telefone").notNull(),
    nome: text("nome"),
    /** E-mail que a pessoa deu à IA ao marcar um horário (vai como convite no Google Agenda; 04/12/2026). */
    email: text("email"),
    /** IA só para este contato (a geral fica em clinica_ia.ligada / recursos_controle.ia_ligada). */
    /** Foto de perfil do WhatsApp do contato (imagem pequena guardada aqui; 24/11/2026). */
    foto: text("foto"),
    fotoAtualizadaEm: timestamp("foto_atualizada_em", { withTimezone: true }),
    iaLigada: boolean("ia_ligada").notNull().default(true),
    criadoEm: quando("criado_em"),
  },
  (t) => [
    unique().on(t.clinicaId, t.telefone),
    unique("contatos_recurso_telefone_unique").on(t.recursoId, t.telefone),
    umDono("contatos_um_dono", t),
  ],
);

export const conversas = pgTable(
  "conversas",
  {
    id: id(),
    clinicaId: donoClinica(),
    recursoId: donoRecurso(),
    contatoId: uuid("contato_id")
      .notNull()
      .references(() => contatos.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["aberta", "encerrada"] })
      .notNull()
      .default("aberta"),
    transferida: boolean("transferida").notNull().default(false),
    iniciadaEm: quando("iniciada_em"),
    encerradaEm: timestamp("encerrada_em", { withTimezone: true }),
    /**
     * Humano assumiu (24/11/2026): alguém da empresa respondeu pelo celular, então a IA fica parada
     * nesta conversa até esta hora (1h30 depois da última fala da equipe) ou até alguém mandar "IA <código>" no grupo de alertas
     * ou clicar em "Voltar ao atendimento com IA" em Conversas.
     */
    iaPausadaAte: timestamp("ia_pausada_ate", { withTimezone: true }),
    iaPausaCodigo: text("ia_pausa_codigo"),
  },
  (t) => [
    index("conversas_clinica_idx").on(t.clinicaId, t.iniciadaEm),
    // histórico de um contato (03/12/2026): todas as conversas dele
    index("conversas_contato_idx").on(t.contatoId),
    // no máximo UMA conversa aberta por contato (o n8n usa isso para não abrir duas)
    uniqueIndex("conversas_uma_aberta").on(t.contatoId).where(sql`status = 'aberta'`),
    umDono("conversas_um_dono", t),
  ],
);

export const mensagens = pgTable(
  "mensagens",
  {
    id: id(),
    clinicaId: donoClinica(),
    recursoId: donoRecurso(),
    conversaId: uuid("conversa_id")
      .notNull()
      .references(() => conversas.id, { onDelete: "cascade" }),
    direcao: text("direcao", { enum: ["entrada", "saida"] }).notNull(),
    origem: text("origem", { enum: ["paciente", "ia", "humano"] }).notNull(),
    texto: text("texto").notNull(),
    /** id da mensagem no WhatsApp (key.id): único, para o n8n nunca gravar a mesma duas vezes. */
    whatsappId: text("whatsapp_id").unique(),
    /** API oficial (03/12/2026): enviada → entregue → lida, ou falhou (com o motivo). */
    statusEntrega: text("status_entrega", { enum: ["sent", "delivered", "read", "failed"] }),
    statusErro: text("status_erro"),
    /** API oficial (03/12/2026, etapa 6): o modelo (template) usado, quando a mensagem saiu como modelo. */
    modelo: text("modelo"),
    /** Em grupo: quem escreveu (nome do perfil e número). Fora de grupo: vazio. */
    autorNome: text("autor_nome"),
    autorNumero: text("autor_numero"),
    criadaEm: quando("criada_em"),
  },
  (t) => [
    index("mensagens_conversa_idx").on(t.conversaId, t.criadaEm),
    // conversas pesadas e relatórios (03/12/2026): mensagens de um cliente por data
    index("mensagens_clinica_data_idx").on(t.clinicaId, t.criadaEm),
    umDono("mensagens_um_dono", t),
  ],
);

/**
 * O que o atendente de IA do painel fez com cada mensagem recebida (23/11/2026). Uma linha por
 * mensagem: impede responder duas vezes e mostra o motivo quando não respondeu.
 */
/**
 * FILA DE ENVIOS DA IA (02/12/2026): cada parte de uma resposta, com a hora de começar a "digitar" e
 * por quanto tempo. O carteiro (src/lib/carteiro-ia.ts) manda uma por vez em cada conversa.
 */
export const enviosIa = pgTable(
  "envios_ia",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    conversaId: uuid("conversa_id")
      .notNull()
      .references(() => conversas.id, { onDelete: "cascade" }),
    /** A mensagem do contato que esta resposta responde (o registro em respostas_ia). */
    mensagemId: uuid("mensagem_id"),
    ordem: integer("ordem").notNull(),
    texto: text("texto").notNull(),
    iniciarEm: timestamp("iniciar_em", { withTimezone: true }).notNull(),
    digitarMs: integer("digitar_ms").notNull(),
    status: text("status", { enum: ["pendente", "enviando", "enviada", "cancelada", "erro"] }).notNull().default("pendente"),
    /**
     * API oficial (etapa 5): se cair fora das 24 h, sai como este modelo aprovado
     * (ex.: { tipo: "lembrete", variaveis: ["Maria", "Limpeza", "sáb 05/12 às 09:00", "Clínica"] }).
     */
    modelo: jsonb("modelo").$type<{ tipo: "lembrete" | "followup"; variaveis: string[] }>(),
    /** Esta parte é um ARQUIVO da base de dados (ex.: cardápio em PDF), não texto (18/12/2026). */
    arquivoBaseId: uuid("arquivo_base_id"),
    motivo: text("motivo"),
    enviadaEm: timestamp("enviada_em", { withTimezone: true }),
    tentativas: integer("tentativas").notNull().default(0),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("envios_ia_fila_idx").on(t.status, t.iniciarEm), index("envios_ia_conversa_idx").on(t.conversaId, t.ordem)],
)

export const respostasIa = pgTable(
  "respostas_ia",
  {
    id: id(),
    mensagemId: uuid("mensagem_id")
      .notNull()
      .unique()
      .references(() => mensagens.id, { onDelete: "cascade" }),
    clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "cascade" }),
    conversaId: uuid("conversa_id"),
    /** respondida · pulada (com motivo) · agrupada (respondida junto com a seguinte) · erro · processando */
    status: text("status", { enum: ["processando", "respondida", "pulada", "agrupada", "erro"] }).notNull(),
    motivo: text("motivo"),
    resposta: text("resposta"),
    modelo: text("modelo"),
    custoMicrodolares: bigint("custo_microdolares", { mode: "number" }).notNull().default(0),
    /** Tokens lidos e escritos pela IA nesta resposta (24/11/2026). */
    tokensEntrada: integer("tokens_entrada").notNull().default(0),
    tokensSaida: integer("tokens_saida").notNull().default(0),
    /** A mensagem que a IA mandou (para mostrar os tokens embaixo dela em Conversas). */
    respostaMensagemId: uuid("resposta_mensagem_id").references(() => mensagens.id, { onDelete: "set null" }),
    criadoEm: quando("criado_em"),
  },
  (t) => [
    index("respostas_ia_clinica_idx").on(t.clinicaId, t.criadoEm),
    // Conversas (21/12/2026): os tokens embaixo de cada resposta da IA; sem isto, abrir uma conversa lia a tabela toda
    index("respostas_ia_resposta_msg_idx").on(t.respostaMensagemId),
  ],
);

/** Cada follow-up que a IA mandou (ou tentou) quando o contato parou de responder (25/11/2026). */
export const followupsIa = pgTable(
  "followups_ia",
  {
    id: id(),
    conversaId: uuid("conversa_id")
      .notNull()
      .references(() => conversas.id, { onDelete: "cascade" }),
    clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "cascade" }),
    /** processando · enviado · pulado (com motivo) · erro */
    status: text("status", { enum: ["processando", "enviado", "pulado", "erro"] }).notNull(),
    motivo: text("motivo"),
    texto: text("texto"),
    /** A mensagem que a IA mandou. */
    mensagemId: uuid("mensagem_id").references(() => mensagens.id, { onDelete: "set null" }),
    custoMicrodolares: bigint("custo_microdolares", { mode: "number" }).notNull().default(0),
    criadoEm: quando("criado_em"),
  },
  (t) => [
    index("followups_ia_conversa_idx").on(t.conversaId, t.criadoEm),
    // trava: no máximo um follow-up sendo escrito por conversa
    uniqueIndex("followups_ia_um_processando").on(t.conversaId).where(sql`status = 'processando'`),
  ],
);

/**
 * Base de dados de cada cliente (24/11/2026): cardápio, tabela de preços, catálogo… Texto digitado
 * ou arquivo (PDF/imagem) que a IA transcreveu ao anexar. Vai para a IA junto com o prompt.
 */
export const baseConhecimento = pgTable(
  "base_conhecimento",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    /** texto = digitado no painel · arquivo = PDF/imagem/texto anexado (o texto é a transcrição) */
    origem: text("origem", { enum: ["texto", "arquivo"] }).notNull(),
    arquivoTipo: text("arquivo_tipo"),
    arquivoBytes: integer("arquivo_bytes"),
    texto: text("texto").notNull(),
    ativo: boolean("ativo").notNull().default(true),
    /** A IA pode MANDAR o arquivo original para o contato quando ele pedir (18/12/2026). */
    iaEnvia: boolean("ia_envia").notNull().default(false),
    /**
     * CATÁLOGO (28/12/2026): item cuidado pelo próprio cliente na tela Catálogos (src/lib/catalogos.ts).
     * Tem PDF (em base_arquivos) OU link. Depois de `vale_ate`, a IA não manda e o PDF/link é apagado.
     */
    catalogo: boolean("catalogo").notNull().default(false),
    link: text("link"),
    valeAte: date("vale_ate"),
    criadoPor: uuid("criado_por").references(() => admins.id, { onDelete: "set null" }),
    criadoEm: quando("criado_em"),
    atualizadoEm: quando("atualizado_em"),
  },
  (t) => [index("base_conhecimento_clinica_idx").on(t.clinicaId)],
);

/**
 * O arquivo ORIGINAL de um item da base (PDF ou imagem), guardado para a IA poder mandar ao contato
 * (18/12/2026, cardápio da Rock's). Tabela à parte para a base, que vai para a IA a cada mensagem,
 * continuar leve: o arquivo só é lido na hora de mandar.
 */
export const baseArquivos = pgTable("base_arquivos", {
  baseId: uuid("base_id")
    .primaryKey()
    .references(() => baseConhecimento.id, { onDelete: "cascade" }),
  clinicaId: uuid("clinica_id")
    .notNull()
    .references(() => clinicas.id, { onDelete: "cascade" }),
  nomeArquivo: text("nome_arquivo").notNull(),
  tipo: text("tipo").notNull(),
  /** O arquivo em base64 (o jeito que a Evolution recebe). */
  conteudo: text("conteudo").notNull(),
  criadoEm: quando("criado_em"),
});

export const eventos = pgTable(
  "eventos",
  {
    id: id(),
    clinicaId: fkClinica(),
    conversaId: uuid("conversa_id").references(() => conversas.id, {
      onDelete: "set null",
    }),
    tipo: text("tipo", {
      enum: [
        "mensagem_recebida",
        "mensagem_respondida",
        "lead",
        "agendamento",
        "transferencia",
        /** O limite do plano acabou para uma pessoa (04/12/2026; src/lib/limites-plano.ts). */
        "limite_plano",
        /** Reserva de mesa feita pela IA (18/12/2026; src/lib/reservas.ts). Só no código: sem trava no banco. */
        "reserva",
      ],
    }).notNull(),
    dados: jsonb("dados").notNull().default({}),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("eventos_clinica_idx").on(t.clinicaId, t.criadoEm)],
);

// ── Auditoria ──────────────────────────────────────────────────────────
export const auditoria = pgTable(
  "auditoria",
  {
    id: id(),
    adminId: uuid("admin_id").references(() => admins.id, { onDelete: "set null" }),
    acao: text("acao").notNull(),
    alvo: text("alvo"),
    antes: jsonb("antes"),
    depois: jsonb("depois"),
    sucesso: boolean("sucesso").notNull(),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("auditoria_data_idx").on(t.criadoEm)],
);

// ── Financeiro (Dashboard) ─────────────────────────────────────────────
/** Custo de cada resposta da IA (o n8n grava). Soma por mês = gasto com IA. */
export const custosIa = pgTable(
  "custos_ia",
  {
    id: id(),
    clinicaId: fkClinica(),
    centavos: integer("centavos").notNull(),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("custos_ia_data_idx").on(t.criadoEm)],
);

/**
 * Listas editáveis em Configurações → Nichos e categorias: áreas das clínicas e categorias de
 * receita e despesa. `valor` é o código guardado nas clínicas/lançamentos (não muda); `nome` é o
 * que aparece na tela (pode mudar). As listas abaixo são só o padrão inicial (migration 0013).
 */
export const LISTAS_OPCOES = ["area", "receita", "despesa"] as const;
export const opcoes = pgTable(
  "opcoes",
  {
    id: id(),
    lista: text("lista", { enum: LISTAS_OPCOES }).notNull(),
    valor: text("valor").notNull(),
    nome: text("nome").notNull(),
    ordem: integer("ordem").notNull().default(0),
    criadoEm: quando("criado_em"),
  },
  (t) => [unique("opcoes_lista_valor").on(t.lista, t.valor)],
);

export const CATEGORIAS_RECEITA = ["mensalidade", "implantacao", "outra_receita"] as const;
export const CATEGORIAS_DESPESA = [
  "servidor",
  "ia",
  "ferramentas",
  "impostos",
  "marketing",
  "pessoal",
  "outra_despesa",
] as const;

/**
 * Entradas e saídas de dinheiro da SYN. `automatico` = gerado pelo painel
 * (mensalidade do mês); pode ser apagado se a clínica não pagou.
 */
export const lancamentos = pgTable(
  "lancamentos",
  {
    id: id(),
    tipo: text("tipo", { enum: ["receita", "despesa"] }).notNull(),
    /** Código de uma categoria da tabela `opcoes` (receita ou despesa), editável em Configurações. */
    categoria: text("categoria").notNull(),
    descricao: text("descricao").notNull(),
    valorCentavos: integer("valor_centavos").notNull(),
    /** Dia de competência (yyyy-mm-dd). */
    data: date("data").notNull(),
    clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "set null" }),
    automatico: boolean("automatico").notNull().default(false),
    /** Para não gerar a mesma mensalidade duas vezes (ex.: "mensalidade:<clinica>:2026-11"). */
    chaveAutomatica: text("chave_automatica").unique(),
    /** Custo/receita que se repete todo mês (ex.: servidor). Entra na previsão mensal (24/11/2026). */
    recorrente: boolean("recorrente").notNull().default(false),
    /** Serviço contratado/comprado (25/11/2026): quando começou, quando expira e o dia do vencimento. */
    inicioEm: date("inicio_em"),
    expiraEm: date("expira_em"),
    diaVencimento: integer("dia_vencimento"),
    /** Mensalidade: dia em que a clínica pagou (vazio = ainda não pagou). */
    pagoEm: date("pago_em"),
    criadoPor: uuid("criado_por").references(() => admins.id, { onDelete: "set null" }),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("lancamentos_data_idx").on(t.data)],
);

// ── Chaves de API (Configurações → APIs) ───────────────────────────────
/** Chaves das integrações, sempre cifradas. Têm prioridade sobre as variáveis de ambiente. */
export const integracoes = pgTable("integracoes", {
  nome: text("nome").primaryKey(),
  valorCifrado: text("valor_cifrado").notNull(),
  atualizadoEm: quando("atualizado_em"),
  atualizadoPor: uuid("atualizado_por").references(() => admins.id, { onDelete: "set null" }),
});

// ── CRM (clientes e possíveis clientes da SYN) ─────────────────────────
/** Funil de prospecção (Operação). Migration 0014: "novo" virou "lead_frio". */
export const ETAPAS_CRM = [
  "lead_frio",
  "primeiro_contato",
  /** Tentou e a pessoa não respondeu (07/12/2026). */
  "nao_respondeu",
  "respondeu",
  "conversando",
  "reuniao",
  "proposta",
  "negociacao",
  "fechado",
  "perdido",
] as const;
/** Por onde o lead chegou / é trabalhado. */
/** Origem do lead (texto livre no banco; a lista só vale no painel). Google e Marketing desde 25/11/2026. */
export const CANAIS_CRM = ["instagram", "linkedin", "whatsapp", "google", "marketing", "cold_call", "cold_email", "indicacao", "outro"] as const;
export const TEMPERATURAS_CRM = ["frio", "morno", "quente"] as const;
/** Tipo de interação (também é o "canal" dos passos de cadência e dos modelos de mensagem). */
/** O que foi feito com o lead. "visita" (presencial) desde 25/11/2026. */
export const TIPOS_INTERACAO = ["dm_instagram", "msg_linkedin", "whatsapp", "ligacao", "email", "visita", "reuniao", "nota"] as const;
/** Como foi o contato (texto livre no banco; a lista só vale no painel). Os 5 últimos desde 25/11/2026. */
export const RESULTADOS_INTERACAO = [
  "sem_resposta",
  "respondeu",
  "interessado",
  "nao_interessado",
  "caixa_postal",
  "nao_atendeu",
  "agendou",
  "atendeu",
  "falou_recepcao",
  "pediu_retorno",
  "visualizou",
  "numero_invalido",
] as const;
/** Resultados que contam como "o lead respondeu" (pausam a cadência e entram na taxa de resposta). */
export const RESULTADOS_RESPOSTA = ["respondeu", "interessado", "agendou", "pediu_retorno"] as const;
export const TIPOS_TAREFA = ["followup", "ligacao", "reuniao", "tarefa"] as const;

export const crmContatos = pgTable(
  "crm_contatos",
  {
    id: id(),
    empresa: text("empresa").notNull(),
    responsavel: text("responsavel"),
    telefone: text("telefone"),
    email: text("email"),
    nicho: text("nicho"),
    cidade: text("cidade"),
    etapa: text("etapa", { enum: ETAPAS_CRM }).notNull().default("lead_frio"),
    valorMensalCentavos: integer("valor_mensal_centavos").notNull().default(0),
    origem: text("origem"),
    proximoContato: date("proximo_contato"),
    observacoes: text("observacoes"),
    /** Preenchido quando o contato vira clínica cliente. */
    clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "set null" }),
    // ── prospecção (migration 0014) ── `responsavel` = nome do contato; `nicho` = segmento
    cargo: text("cargo"),
    instagram: text("instagram"),
    linkedinUrl: text("linkedin_url"),
    whatsapp: text("whatsapp"),
    site: text("site"),
    canalOrigem: text("canal_origem", { enum: CANAIS_CRM }),
    temperatura: text("temperatura", { enum: TEMPERATURAS_CRM }).notNull().default("frio"),
    tags: text("tags").array().notNull().default([]),
    /** Quem da SYN cuida do lead (um acesso do painel). */
    responsavelId: uuid("responsavel_id").references(() => admins.id, { onDelete: "set null" }),
    /** Próximo passo marcado (data e hora). Lead ativo sem isto = alerta. */
    proximoFollowupEm: timestamp("proximo_followup_em", { withTimezone: true }),
    ultimoContatoEm: timestamp("ultimo_contato_em", { withTimezone: true }),
    motivoPerda: text("motivo_perda"),
    /** Prospecção com IA (03/12/2026): o bairro e o porquê de ser um bom lead (vem da IA ou de quem cadastrou). */
    bairro: text("bairro"),
    porque: text("porque"),
    criadoPor: uuid("criado_por").references(() => admins.id, { onDelete: "set null" }),
    criadoEm: quando("criado_em"),
    atualizadoEm: quando("atualizado_em"),
  },
  (t) => [index("crm_etapa_idx").on(t.etapa), index("crm_followup_idx").on(t.proximoFollowupEm)],
);

export const crmNotas = pgTable(
  "crm_notas",
  {
    id: id(),
    contatoId: uuid("contato_id")
      .notNull()
      .references(() => crmContatos.id, { onDelete: "cascade" }),
    adminId: uuid("admin_id").references(() => admins.id, { onDelete: "set null" }),
    texto: text("texto").notNull(),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("crm_notas_contato_idx").on(t.contatoId, t.criadoEm)],
);

/** Tudo o que foi feito com um lead: DM, mensagem, ligação, e-mail, reunião, nota. */
export const crmInteracoes = pgTable(
  "crm_interacoes",
  {
    id: id(),
    contatoId: uuid("contato_id")
      .notNull()
      .references(() => crmContatos.id, { onDelete: "cascade" }),
    tipo: text("tipo", { enum: TIPOS_INTERACAO }).notNull(),
    direcao: text("direcao", { enum: ["enviada", "recebida"] }).notNull().default("enviada"),
    resultado: text("resultado", { enum: RESULTADOS_INTERACAO }),
    conteudo: text("conteudo"),
    data: quando("data"),
    usuarioId: uuid("usuario_id").references(() => admins.id, { onDelete: "set null" }),
  },
  (t) => [index("crm_interacoes_contato_idx").on(t.contatoId, t.data), index("crm_interacoes_data_idx").on(t.data)],
);

/** Follow-ups, ligações, reuniões e tarefas (com ou sem lead). Agenda e aba Hoje. */
export const crmTarefas = pgTable(
  "crm_tarefas",
  {
    id: id(),
    contatoId: uuid("contato_id").references(() => crmContatos.id, { onDelete: "cascade" }),
    tipo: text("tipo", { enum: TIPOS_TAREFA }).notNull(),
    titulo: text("titulo").notNull(),
    inicio: timestamp("inicio", { withTimezone: true }).notNull(),
    fim: timestamp("fim", { withTimezone: true }),
    localOuLink: text("local_ou_link"),
    concluida: boolean("concluida").notNull().default(false),
    concluidaEm: timestamp("concluida_em", { withTimezone: true }),
    /** Reunião sem hora marcada (03/12/2026): vale o dia; o horário guardado é só meio-dia. */
    semHorario: boolean("sem_horario").notNull().default(false),
    usuarioId: uuid("usuario_id").references(() => admins.id, { onDelete: "set null" }),
    /** Marca de origem para não duplicar (ex.: "cadencia:<lead_cadencia>:<passo>"). */
    chave: text("chave").unique(),
    /** Id do evento no Google Agenda, quando a integração existir. */
    googleEventoId: text("google_evento_id"),
    /** O que foi mandado ao Google por último (título|início|fim|feita): se mudar, atualiza lá. */
    googleSincronizado: text("google_sincronizado"),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("crm_tarefas_inicio_idx").on(t.inicio), index("crm_tarefas_contato_idx").on(t.contatoId)],
);

/** Passo de uma cadência: no dia N depois de começar, fazer X pelo canal Y. */
export type PassoCadencia = { dia: number; canal: (typeof TIPOS_INTERACAO)[number]; texto: string };

export const crmCadencias = pgTable("crm_cadencias", {
  id: id(),
  nome: text("nome").notNull().unique(),
  passos: jsonb("passos").$type<PassoCadencia[]>().notNull().default([]),
  ativa: boolean("ativa").notNull().default(true),
  criadoEm: quando("criado_em"),
});

/** Lead dentro de uma cadência (pausa sozinha quando o lead responde). */
export const crmLeadCadencias = pgTable(
  "crm_lead_cadencias",
  {
    id: id(),
    contatoId: uuid("contato_id")
      .notNull()
      .references(() => crmContatos.id, { onDelete: "cascade" }),
    cadenciaId: uuid("cadencia_id")
      .notNull()
      .references(() => crmCadencias.id, { onDelete: "cascade" }),
    passoAtual: integer("passo_atual").notNull().default(0),
    pausada: boolean("pausada").notNull().default(false),
    iniciadaEm: quando("iniciada_em"),
  },
  (t) => [unique("crm_lead_cadencia_unica").on(t.contatoId, t.cadenciaId)],
);

// ── Painel do cliente (clientes.syngroup.online, 25/11/2026) ──
/**
 * Login de quem é da clínica (o dono e quem ele quiser). Separado dos acessos da SYN (`admins`):
 * outra tabela, outro cookie, outro endereço. Cada login vê SÓ a clínica dele.
 */
export const usuariosCliente = pgTable(
  "usuarios_cliente",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    email: text("email").notNull().unique(),
    senhaHash: text("senha_hash").notNull(),
    /** Foto do perfil (imagem pequena guardada aqui, igual à dos acessos da SYN). */
    fotoUrl: text("foto_url"),
    falhasLogin: integer("falhas_login").notNull().default(0),
    bloqueadoAte: timestamp("bloqueado_ate", { withTimezone: true }),
    ultimoLoginEm: timestamp("ultimo_login_em", { withTimezone: true }),
    criadoPor: uuid("criado_por").references(() => admins.id, { onDelete: "set null" }),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("usuarios_cliente_clinica_idx").on(t.clinicaId)],
);

export const sessoesCliente = pgTable("sessoes_cliente", {
  id: id(),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => usuariosCliente.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  criadaEm: quando("criada_em"),
  ultimoUso: quando("ultimo_uso"),
});

// ── Administradores do painel do cliente (26/11/2026) ──
/**
 * Login especial do painel do cliente (clientes.syngroup.online) que VÊ TODOS os clientes: entra,
 * escolhe um cliente e vê o painel como ele vê. O login é livre (qualquer texto, até "."), criado
 * pela SYN em Configurações → Painel do cliente. Separado dos logins dos clientes e dos acessos do admin.
 */
export const adminsPainelCliente = pgTable("admins_painel_cliente", {
  id: id(),
  login: text("login").notNull().unique(),
  nome: text("nome").notNull(),
  senhaHash: text("senha_hash").notNull(),
  falhasLogin: integer("falhas_login").notNull().default(0),
  bloqueadoAte: timestamp("bloqueado_ate", { withTimezone: true }),
  ultimoLoginEm: timestamp("ultimo_login_em", { withTimezone: true }),
  criadoPor: uuid("criado_por").references(() => admins.id, { onDelete: "set null" }),
  criadoEm: quando("criado_em"),
});

/** Sessões desses administradores; `clinica_id` = o cliente que ele escolheu ver (vazio = ainda vai escolher). */
export const sessoesAdminPainelCliente = pgTable("sessoes_admin_painel_cliente", {
  id: id(),
  adminPainelId: uuid("admin_painel_id")
    .notNull()
    .references(() => adminsPainelCliente.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "set null" }),
  criadaEm: quando("criada_em"),
  ultimoUso: quando("ultimo_uso"),
});

// ── Google (25/11/2026) ──
/**
 * Contas do Google conectadas ao painel. dono = "syn" (o Google da SYN: a agenda de todas as
 * tarefas e reuniões) ou o id de um acesso (o Google de cada sócio: cria a sala do Meet no nome
 * dele e traz a foto do perfil) ou "clinica:<id>" (03/12/2026: o Google Agenda do próprio cliente,
 * conectado por ele no painel do cliente). O refresh token fica cifrado (nunca aparece na tela).
 */
export const googleContas = pgTable("google_contas", {
  id: id(),
  dono: text("dono").notNull().unique(),
  email: text("email").notNull(),
  nome: text("nome"),
  foto: text("foto"),
  refreshTokenCifrado: text("refresh_token_cifrado").notNull(),
  escopos: text("escopos").notNull().default(""),
  conectadoEm: quando("conectado_em"),
  /** 03/12/2026: "conectado" ou "revogado" (a pessoa cancelou a permissão no Google). */
  status: text("status").notNull().default("conectado"),
  /** 03/12/2026: conta de cliente — qual agenda da conta a IA usa ("primary" = a principal). */
  calendario: text("calendario").notNull().default("primary"),
});

// ── Metas da Operação (25/11/2026) ──
export const PERIODOS_META = ["dia", "semana", "mes"] as const;
export const TIPOS_META = ["contatos", "ligacoes", "atendidas", "whatsapp", "dm", "emails", "visitas", "respostas", "reunioes", "leads_novos", "fechados"] as const;

/** Meta: quem (pessoa_id vazio = a equipe toda), período, o quê e quanto. O andamento é contado na hora. */
export const crmMetas = pgTable(
  "crm_metas",
  {
    id: id(),
    pessoaId: uuid("pessoa_id").references(() => admins.id, { onDelete: "cascade" }),
    periodo: text("periodo", { enum: PERIODOS_META }).notNull(),
    tipo: text("tipo", { enum: TIPOS_META }).notNull(),
    alvo: integer("alvo").notNull(),
    criadoEm: quando("criado_em"),
    atualizadoEm: quando("atualizado_em"),
  },
  (t) => [index("crm_metas_pessoa_idx").on(t.pessoaId)],
);

/** Modelos de mensagem por canal, com {{nome}} {{empresa}} {{segmento}}. */
export const crmTemplates = pgTable("crm_templates", {
  id: id(),
  canal: text("canal", { enum: TIPOS_INTERACAO }).notNull(),
  nome: text("nome").notNull(),
  texto: text("texto").notNull(),
  criadoEm: quando("criado_em"),
});

/** Resultado da última verificação de cada chave de API (ok = válida; null = não deu para conferir). */
export const verificacoesApi = pgTable("verificacoes_api", {
  nome: text("nome").primaryKey(),
  ok: boolean("ok"),
  detalhe: text("detalhe").notNull(),
  verificadaEm: quando("verificada_em"),
});

/** Preferências gerais do sistema (valem para todos, ex.: cores do painel). */
export const preferencias = pgTable("preferencias", {
  chave: text("chave").primaryKey(),
  valor: jsonb("valor").notNull(),
  atualizadoEm: quando("atualizado_em"),
  atualizadoPor: uuid("atualizado_por").references(() => admins.id, { onDelete: "set null" }),
});

// ── Controle e orquestração (plano docs/specs/2026-11-18-controle-e-orquestracao.md) ──

export const TIPOS_RECURSO = ["grupo_whatsapp", "grupo_telegram", "instancia", "automacao"] as const;

/**
 * Recursos internos da SYN que moram no Controle (o Controle em si não é linha de tabela:
 * é uma área fixa do painel, por isso não pode ser excluído).
 */
export const recursosControle = pgTable("recursos_controle", {
  id: id(),
  tipo: text("tipo", { enum: TIPOS_RECURSO }).notNull(),
  nome: text("nome").notNull().unique(),
  slug: text("slug").notNull().unique(),
  /** tipo "instancia": nome na Evolution e a chave própria dela (cifrada). */
  instancia: text("instancia").unique(),
  instanciaChaveCifrada: text("instancia_chave_cifrada"),
  /** tipo "grupo_whatsapp": id do grupo (…@g.us) e por qual instância do Controle ele fala. */
  whatsappGrupoId: text("whatsapp_grupo_id"),
  recursoInstanciaId: uuid("recurso_instancia_id"),
  /** Grupo do Telegram ligado (tipo "grupo_telegram" ou qualquer recurso que avise no Telegram). */
  telegramChatId: text("telegram_chat_id"),
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  /** A IA responde nas conversas deste recurso? (começa desligada) */
  iaLigada: boolean("ia_ligada").notNull().default(false),
  n8nPastaId: text("n8n_pasta_id"),
  n8nFluxoId: text("n8n_fluxo_id"),
  criadoEm: quando("criado_em"),
  excluidoEm: timestamp("excluido_em", { withTimezone: true }),
  apagarEm: timestamp("apagar_em", { withTimezone: true }),
});

export const OPERACOES_PROVISAO = ["criar", "sincronizar", "excluir"] as const;
export const STATUS_ETAPA = ["pendente", "fazendo", "ok", "erro", "pulada"] as const;

/**
 * Situação de cada etapa de montagem (criar/sincronizar/excluir) de uma clínica ou recurso.
 * Uma linha por etapa: rodar de novo atualiza a mesma linha (por isso o "único" abaixo).
 */
export const etapasProvisao = pgTable(
  "etapas_provisao",
  {
    id: id(),
    alvoTipo: text("alvo_tipo", { enum: ["clinica", "recurso"] }).notNull(),
    /** Sem chave estrangeira de propósito: a etapa "apagar" precisa sobreviver ao alvo. */
    alvoId: uuid("alvo_id").notNull(),
    operacao: text("operacao", { enum: OPERACOES_PROVISAO }).notNull(),
    etapa: text("etapa").notNull(),
    ordem: integer("ordem").notNull(),
    status: text("status", { enum: STATUS_ETAPA }).notNull().default("pendente"),
    detalhe: text("detalhe"),
    tentativas: integer("tentativas").notNull().default(0),
    atualizadoEm: quando("atualizado_em"),
  },
  (t) => [
    unique("etapas_provisao_unica").on(t.alvoTipo, t.alvoId, t.operacao, t.etapa),
    index("etapas_provisao_alvo_idx").on(t.alvoTipo, t.alvoId),
  ],
);

/** Configuração inicial de toda clínica nova (uma linha só, id = 1). */
export const modeloPadrao = pgTable("modelo_padrao", {
  id: integer("id").primaryKey().default(1),
  prompt: text("prompt").notNull().default(""),
  modeloIa: text("modelo_ia").notNull().default(""),
  limiteMensalCentavos: integer("limite_mensal_centavos").notNull().default(0),
  horarios: jsonb("horarios").$type<Partial<Horarios>>().notNull().default({}),
  pausaHumanaMinutos: integer("pausa_humana_minutos").notNull().default(90),
  mensagens: jsonb("mensagens").$type<MensagensClinica>().notNull().default({}),
  atualizadoEm: quando("atualizado_em"),
  atualizadoPor: uuid("atualizado_por").references(() => admins.id, { onDelete: "set null" }),
});

/** Grupos do Telegram onde o bot foi adicionado (o n8n grava; o painel vincula). */
export const telegramGrupos = pgTable("telegram_grupos", {
  chatId: text("chat_id").primaryKey(),
  titulo: text("titulo").notNull().default(""),
  situacao: text("situacao", { enum: ["membro", "admin", "saiu"] }).notNull().default("membro"),
  vinculadoTipo: text("vinculado_tipo", { enum: ["clinica", "recurso"] }),
  vinculadoId: uuid("vinculado_id"),
  vistoEm: quando("visto_em"),
});

/**
 * CRM DO CLIENTE (28/11/2026): o funil da própria clínica, no painel do cliente. Uma linha por contato
 * (quem ainda não tem linha está em "novo"). Separado do CRM de vendas da SYN (crm_contatos).
 * Cada clínica só vê os seus (clinica_id + contato da mesma clínica, conferido no código).
 */
/** Etapas com que toda clínica começa (ela pode renomear, criar e apagar: crm_cliente_etapas). */
export const ETAPAS_CRM_CLIENTE = ["novo", "conversando", "agendado", "cliente", "perdido"] as const;
export const crmCliente = pgTable(
  "crm_cliente",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    contatoId: uuid("contato_id")
      .notNull()
      .unique()
      .references(() => contatos.id, { onDelete: "cascade" }),
    /** `chave` de uma linha de crm_cliente_etapas (ou das etapas padrão). */
    etapa: text("etapa").notNull().default("novo"),
    /** Quanto vale este cliente para a empresa (em centavos; 0 = não informado). */
    valorCentavos: integer("valor_centavos").notNull().default(0),
    notas: text("notas").notNull().default(""),
    proximoContato: date("proximo_contato"),
    // ── 0037 (29/11/2026): CRM completo ──
    interesse: text("interesse").notNull().default(""),
    origem: text("origem").notNull().default("WhatsApp"),
    responsavel: text("responsavel").notNull().default(""),
    email: text("email").notNull().default(""),
    etiquetas: text("etiquetas").array().notNull().default([]),
    motivoPerda: text("motivo_perda").notNull().default(""),
    /** Quando entrou na etapa atual (mostra há quantos dias está parado). */
    etapaDesde: quando("etapa_desde"),
    criadoEm: quando("criado_em"),
    atualizadoEm: quando("atualizado_em"),
  },
  (t) => [index("crm_cliente_clinica_idx").on(t.clinicaId, t.etapa)],
);

/** Etapas do funil de cada clínica (vazio = as padrão). tipo: aberta, ganho ou perdido. */
export const crmClienteEtapas = pgTable(
  "crm_cliente_etapas",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    chave: text("chave").notNull(),
    nome: text("nome").notNull(),
    tipo: text("tipo", { enum: ["aberta", "ganho", "perdido"] }).notNull().default("aberta"),
    ordem: integer("ordem").notNull().default(0),
  },
  (t) => [unique("crm_cliente_etapas_unica").on(t.clinicaId, t.chave)],
);

/** Histórico do contato no CRM do cliente: notas, tarefas (com vencimento) e mudanças de etapa. */
export const crmClienteAtividades = pgTable(
  "crm_cliente_atividades",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    contatoId: uuid("contato_id")
      .notNull()
      .references(() => contatos.id, { onDelete: "cascade" }),
    tipo: text("tipo", { enum: ["nota", "tarefa", "etapa", "sistema"] }).notNull(),
    texto: text("texto").notNull(),
    venceEm: date("vence_em"),
    feitaEm: timestamp("feita_em", { withTimezone: true }),
    autor: text("autor").notNull().default(""),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("crm_cliente_atividades_idx").on(t.clinicaId, t.contatoId, t.criadoEm)],
);

/**
 * Cada aviso que o painel mandou (ou tentou mandar) num grupo do WhatsApp (29/11/2026). `chave` é
 * única por grupo: o mesmo acontecimento nunca avisa duas vezes.
 */
export const avisosGrupo = pgTable(
  "avisos_grupo",
  {
    id: id(),
    recursoId: uuid("recurso_id")
      .notNull()
      .references(() => recursosControle.id, { onDelete: "cascade" }),
    clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "cascade" }),
    tipo: text("tipo").notNull(),
    chave: text("chave").notNull(),
    texto: text("texto").notNull().default(""),
    status: text("status", { enum: ["enviando", "enviado", "silenciado", "erro"] }).notNull().default("enviando"),
    /** Por onde o texto passou: fluxo do n8n ou direto pelo painel. */
    via: text("via"),
    detalhe: text("detalhe"),
    criadoEm: quando("criado_em"),
  },
  (t) => [unique("avisos_grupo_unico").on(t.recursoId, t.chave), index("avisos_grupo_recurso_idx").on(t.recursoId, t.criadoEm)],
);

// ── Contratos (03/12/2026): tudo o que é texto do contrato e arquivo fica CIFRADO (AES-256-GCM) ──

/** Modelos de contrato (o texto, em Markdown, com campos como [NOME DO PLANO]). */
export const contratoModelos = pgTable("contrato_modelos", {
  id: id(),
  nome: text("nome").notNull(),
  /** Para qual plano (texto igual a clinicas.plano); vazio = qualquer plano. */
  plano: text("plano"),
  conteudoCifrado: text("conteudo_cifrado").notNull(),
  versao: integer("versao").notNull().default(1),
  ativo: boolean("ativo").notNull().default(true),
  criadoPor: uuid("criado_por").references(() => admins.id, { onDelete: "set null" }),
  criadoEm: quando("criado_em"),
  atualizadoEm: quando("atualizado_em"),
});

export const STATUS_CONTRATO = ["rascunho", "aguardando_cliente", "preenchido", "assinado", "cancelado"] as const;

/** O contrato de um cliente: os campos da SYN, os dados do cliente e o texto final, todos cifrados. */
export const contratos = pgTable(
  "contratos",
  {
    id: id(),
    clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "set null" }),
    /** Nome do cliente no momento do contrato (fica mesmo se o cliente for apagado). */
    clienteNome: text("cliente_nome").notNull(),
    numero: text("numero").notNull().unique(),
    modeloId: uuid("modelo_id").references(() => contratoModelos.id, { onDelete: "set null" }),
    status: text("status", { enum: STATUS_CONTRATO }).notNull().default("rascunho"),
    /** Texto do modelo copiado ao criar (cifrado): mudar o modelo depois não muda este contrato. */
    modeloCifrado: text("modelo_cifrado").notNull(),
    camposSynCifrado: text("campos_syn_cifrado").notNull(),
    camposClienteCifrado: text("campos_cliente_cifrado"),
    textoFinalCifrado: text("texto_final_cifrado"),
    criadoPor: uuid("criado_por").references(() => admins.id, { onDelete: "set null" }),
    criadoEm: quando("criado_em"),
    liberadoEm: timestamp("liberado_em", { withTimezone: true }),
    preenchidoEm: timestamp("preenchido_em", { withTimezone: true }),
    assinadoEm: timestamp("assinado_em", { withTimezone: true }),
    canceladoEm: timestamp("cancelado_em", { withTimezone: true }),
  },
  (t) => [index("contratos_clinica_idx").on(t.clinicaId)],
);

/** Arquivos do contrato (anexos da SYN, o PDF assinado do cliente…), cifrados. */
export const contratoArquivos = pgTable("contrato_arquivos", {
  id: id(),
  contratoId: uuid("contrato_id")
    .notNull()
    .references(() => contratos.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  tipo: text("tipo").notNull(),
  bytes: integer("bytes").notNull(),
  /** "anexo" (da SYN) ou "assinado" (o contrato assinado no gov.br). */
  papel: text("papel", { enum: ["anexo", "assinado"] }).notNull(),
  /** Quem mandou: "syn" ou "cliente". */
  enviadoPor: text("enviado_por", { enum: ["syn", "cliente"] }).notNull(),
  dadosCifrados: text("dados_cifrados").notNull(),
  criadoEm: quando("criado_em"),
});

/**
 * LIVRO DE GASTOS DA IA (03/12/2026): cada chamada paga à IA (resposta, follow-up, áudio, simulador,
 * resumo) vira uma linha que NUNCA é apagada, nem quando a conversa é apagada. Todas as telas de
 * gasto leem daqui. Valores em milionésimos de dólar (o que a Anthropic/OpenAI cobram).
 */
// 23/12/2026: grupo (Anotar reservas e "Fale com a IA"), formulario e analise saíram do "outro" (coluna de texto: não muda a tabela)
export const TIPOS_GASTO_IA = ["resposta", "followup", "audio", "simulador", "resumo", "grupo", "formulario", "analise", "outro"] as const;
export const gastosIa = pgTable(
  "gastos_ia",
  {
    id: id(),
    clinicaId: uuid("clinica_id").references(() => clinicas.id, { onDelete: "set null" }),
    /** Só referência (sem ligação): a conversa pode ser apagada e o gasto fica. */
    conversaId: uuid("conversa_id"),
    contatoId: uuid("contato_id"),
    tipo: text("tipo", { enum: TIPOS_GASTO_IA }).notNull(),
    modelo: text("modelo"),
    tokensEntrada: integer("tokens_entrada").notNull().default(0),
    tokensSaida: integer("tokens_saida").notNull().default(0),
    custoMicrodolares: bigint("custo_microdolares", { mode: "number" }).notNull().default(0),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("gastos_ia_clinica_idx").on(t.clinicaId, t.criadoEm), index("gastos_ia_contato_idx").on(t.contatoId)],
);

/**
 * TESTES DA IA ESCOLHIDOS E AVALIADOS PELOS SÓCIOS (03/12/2026, pedido do Matheus: "eu escolho o que
 * testar, leio e clico se está aprovado ou não, e tem histórico"). Uma rodada = um grupo de mensagens
 * mandadas à IA de verdade (montagem completa do cliente); cada item guarda a resposta e a avaliação.
 */
export const testesIaRodadas = pgTable(
  "testes_ia_rodadas",
  {
    id: id(),
    clinicaId: uuid("clinica_id")
      .notNull()
      .references(() => clinicas.id, { onDelete: "cascade" }),
    adminId: uuid("admin_id").references(() => admins.id, { onDelete: "set null" }),
    modelo: text("modelo").notNull().default(""),
    custoMicrodolares: bigint("custo_microdolares", { mode: "number" }).notNull().default(0),
    criadoEm: quando("criado_em"),
  },
  (t) => [index("testes_ia_rodadas_clinica_idx").on(t.clinicaId, t.criadoEm)],
);

export const testesIaItens = pgTable(
  "testes_ia_itens",
  {
    id: id(),
    rodadaId: uuid("rodada_id")
      .notNull()
      .references(() => testesIaRodadas.id, { onDelete: "cascade" }),
    ordem: integer("ordem").notNull(),
    categoria: text("categoria").notNull().default(""),
    mensagem: text("mensagem").notNull(),
    /** null = a IA ainda está respondendo. */
    resposta: text("resposta"),
    /** O que a IA sinalizou escondido (marcaria horário, chamaria a equipe…). */
    sinais: text("sinais").array().notNull().default([]),
    erro: text("erro"),
    avaliacao: text("avaliacao", { enum: ["aprovada", "reprovada"] }),
    nota: text("nota").notNull().default(""),
    avaliadoPor: uuid("avaliado_por").references(() => admins.id, { onDelete: "set null" }),
    avaliadoEm: timestamp("avaliado_em", { withTimezone: true }),
  },
  (t) => [index("testes_ia_itens_rodada_idx").on(t.rodadaId, t.ordem)],
);

/**
 * GASTOS DA API OFICIAL (03/12/2026, etapa 6). Copiados da Meta (pricing_analytics), por dia, número,
 * categoria (MARKETING, UTILITY, SERVICE…) e tipo (REGULAR = pago, FREE_… = grátis). O custo vem na moeda
 * da conta da Meta, em milionésimos (custo_micro / 1.000.000).
 */
export const metaGastos = pgTable(
  "meta_gastos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dia: date("dia").notNull(),
    telefone: text("telefone").notNull(),
    categoria: text("categoria").notNull(),
    tipo: text("tipo").notNull(),
    volume: integer("volume").notNull().default(0),
    custoMicro: bigint("custo_micro", { mode: "number" }).notNull().default(0),
    moeda: text("moeda").notNull().default("USD"),
    atualizadoEm: quando("atualizado_em"),
  },
  (t) => [unique().on(t.dia, t.telefone, t.categoria, t.tipo), index("meta_gastos_dia_idx").on(t.dia)],
);

// ── Reservas de mesa (18/12/2026, Rocks Pizzaria; src/lib/reservas.ts) ──
/**
 * Cada reserva de mesa de um cliente: feita pela IA (ferramenta reservar_mesa, que confere a lotação
 * antes), pela tela Reservas (admin e painel do cliente) ou pelo grupo de reservas. `teste` = feita na
 * conversa de teste do painel: aparece com 🧪 e NÃO ocupa lugar. A configuração (dias, horários,
 * lugares por noite) fica em `preferencias` (`reservas:<clinicaId>`).
 */
export const reservas = pgTable(
  "reservas",
  {
    id: id(),
    clinicaId: fkClinica(),
    contatoId: uuid("contato_id").references(() => contatos.id, { onDelete: "set null" }),
    conversaId: uuid("conversa_id").references(() => conversas.id, { onDelete: "set null" }),
    inicio: timestamp("inicio", { withTimezone: true }).notNull(),
    pessoas: integer("pessoas").notNull(),
    nome: text("nome").notNull(),
    telefone: text("telefone").notNull().default(""),
    obs: text("obs").notNull().default(""),
    status: text("status", { enum: ["confirmada", "cancelada", "chegou", "nao_veio"] }).notNull().default("confirmada"),
    origem: text("origem", { enum: ["ia", "painel", "cliente", "grupo"] }).notNull(),
    /** 4 números, para a equipe falar da reserva no grupo ("cancelar 4821"). */
    codigo: text("codigo").notNull(),
    teste: boolean("teste").notNull().default(false),
    /** O lembrete na fila de envios (envios_ia), para tirar se mudar ou cancelar. */
    lembreteId: uuid("lembrete_id"),
    motivo: text("motivo"),
    /** O evento no Google Agenda do cliente (21/12/2026): a reserva aparece lá, para ver de bater o olho. */
    googleEventoId: text("google_evento_id"),
    criadoEm: quando("criado_em"),
    atualizadoEm: quando("atualizado_em"),
  },
  (t) => [index("reservas_clinica_inicio_idx").on(t.clinicaId, t.inicio), index("reservas_contato_idx").on(t.contatoId)],
);
