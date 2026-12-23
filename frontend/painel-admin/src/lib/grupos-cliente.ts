import { and, count, desc, eq, inArray, isNull, max } from "drizzle-orm";
import type { Db } from "@/db";
import { avisosGrupo, clinicaWhatsapp, clinicas, preferencias, recursosControle } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { TIPOS_AVISO, configAvisos, salvarConfigAvisos, type TipoAviso } from "./avisos-grupo";
import { criarGrupoWhatsapp, numeroDaSyn } from "./controle-whatsapp";
import type { Evolution } from "./integracoes/evolution";
import { mesmoNumero } from "./numero-clinica";
import { normalizarNumero } from "./regras";

/**
 * GRUPOS DE CADA CLIENTE (09/12/2026, pedido do Matheus). Uma aba só de grupos em cada cliente:
 *  - EQUIPE: o RESPONSÁVEL do cliente (entra em todo grupo e vira administrador) e as pessoas que
 *    acompanham (entram em todo grupo para olhar). Fica em `preferencias` (`grupos-equipe:<id>`).
 *  - MODELOS: cada grupo segue um padrão (nome, descrição e quais avisos recebe), para todos os
 *    clientes ficarem iguais. "Aviso de agenda", "Alertas de atendimento", "Reservas de mesa" (18/12/2026) e "Fale com a IA".
 *  - O grupo é criado pelo NÚMERO DA SYN (como no Controle), menos o de Reservas (pelo número do cliente, ver SOCIOS_SYN), e é um grupo de "avisos" do cliente:
 *    os avisos saem pelo mesmo motor de `avisos-grupo.ts`, só com os tipos do modelo ligados.
 */

export type Pessoa = { nome: string; numero: string };
export type Equipe = { responsavel: Pessoa | null; observadores: Pessoa[]; vendedores: Pessoa[] };
export type ListaEquipe = "observadores" | "vendedores";

export const MODELOS_GRUPO = {
  agenda: {
    titulo: "Aviso de agenda",
    curto: "Chega cada horário que a IA marcar.",
    emoji: "📅",
    explica: "Toda vez que a IA combinar um dia e horário com alguém, chega um aviso aqui com o nome do contato, o dia e o serviço.",
    nome: (cliente: string) => `📅 Agenda | ${cliente}`,
    descricao: (cliente: string) =>
      `Grupo de avisos de agenda de ${cliente}, criado pela SYN.\nAqui chega cada horário que a IA combinar com um contato: nome, dia e serviço.\nConfira e coloque na agenda.`,
    boasVindas: (cliente: string) => `✅ *Grupo criado!*\nAqui vão chegar os avisos de agenda de ${cliente}: cada horário que a IA combinar, com nome, dia e serviço.`,
    tipos: ["agendado"] as TipoAviso[],
    funcao: "avisos",
    quem: "observadores",
  },
  alertas: {
    titulo: "Alertas de atendimento",
    curto: "Avisa quando pedem uma pessoa ou a equipe assume.",
    emoji: "🙋",
    explica: "Avisa quando um contato pede uma pessoa, quando alguém da empresa assume a conversa (a IA para) e quando alguém fica esperando resposta. Para a IA voltar, é só responder aqui \"IA\" + o código.",
    nome: (cliente: string) => `🙋 Alertas | ${cliente}`,
    descricao: (cliente: string) =>
      `Grupo de alertas do atendimento de ${cliente}, criado pela SYN.\nAqui chega quando um contato pede uma pessoa, quando alguém da empresa assume a conversa (a IA para) e quando alguém espera resposta.\nPara a IA voltar numa conversa, responda aqui: IA + o código (ex.: IA 4215).`,
    boasVindas: (cliente: string) =>
      `✅ *Grupo criado!*\nAqui vão chegar os alertas do atendimento de ${cliente}: quando alguém pedir uma pessoa, quando a equipe assumir uma conversa e quando alguém ficar esperando resposta.`,
    tipos: ["pediu_humano", "humano_assumiu", "sem_resposta", "ia_erro"] as TipoAviso[],
    funcao: "avisos",
    quem: "observadores",
  },
  // 18/12/2026 (Rocks Pizzaria): reservas de mesa num grupo só delas
  reservas: {
    titulo: "Reservas de mesa",
    curto: "Chega cada reserva de mesa que a IA fechar.",
    emoji: "🍽️",
    explica: "Toda vez que a IA fechar uma reserva com um cliente (dia, hora, quantas pessoas e nome, confirmados por ele), chega um aviso aqui. Também avisa quando a reserva muda ou é cancelada. Para a IA fazer reservas, ligue também na aba Reservas do cliente.",
    nome: (cliente: string) => `🍽️ Reservas | ${cliente}`,
    descricao: (cliente: string) =>
      `Grupo de reservas de mesa de ${cliente}, criado pela SYN.\nAqui chega cada reserva que a IA fechar com um cliente: dia, hora, pessoas e nome. Também chega quando muda ou é cancelada.\nConfira e anote na lista de reservas.`,
    boasVindas: (cliente: string) => `✅ *Grupo criado!*\nAqui vão chegar as reservas de mesa de ${cliente}: cada reserva que a IA fechar, com dia, hora, pessoas e nome.`,
    tipos: ["reserva"] as TipoAviso[],
    funcao: "avisos",
    quem: "observadores",
  },
  // 22/12/2026 (Rock's): a equipe lança reserva aqui, por escrito ou áudio; o aviso vai para o 🍽️ Reservas
  anotar: {
    titulo: "Anotar reservas",
    curto: "A equipe lança reserva por escrito ou áudio; a IA confere e lança.",
    emoji: "✍️",
    explica: "Os garçons mandam a reserva aqui, por escrito ou por áudio, do jeito que quiserem. A IA lança a reserva no painel e o aviso vai para o grupo 🍽️ Reservas. Se faltar informação, ela pergunta aqui. Para cancelar, é só pedir: ela mostra a reserva e espera o \"sim\". Qualquer outro assunto, ela não responde.",
    nome: (cliente: string) => `✍️ Anotar reservas | ${cliente}`,
    descricao: (cliente: string) =>
      `Grupo para a equipe de ${cliente} lançar reservas de mesa, criado pela SYN.\nMande a reserva por escrito ou por áudio, do seu jeito: dia, horário, quantas pessoas e o nome. Ex.: "mesa pra 6 sexta 20h, nome Carla, aniversário".\nA IA lança e o aviso vai para o grupo de Reservas. Se faltar algo, ela pergunta aqui.\nPara cancelar: "cancela a reserva da Carla de sexta".\nPara ver: "reservas de sexta".`,
    boasVindas: (cliente: string) =>
      `✅ *Grupo criado!*\nAqui a equipe de ${cliente} lança as reservas de mesa, por escrito ou por áudio. Ex.: _mesa pra 6 sexta 20h, nome Carla, aniversário_.\nSe faltar alguma informação, eu pergunto.\nPara cancelar: _cancela a reserva da Carla de sexta_. Para ver: _reservas de sexta_. Outros assuntos eu não respondo.`,
    tipos: [] as TipoAviso[],
    funcao: "avisos",
    quem: "observadores",
  },
  ia: {
    titulo: "Fale com a IA",
    curto: "O dono conversa com a IA pelo número da SYN.",
    emoji: "🤖",
    explica: "O dono conversa com a IA pelo número da SYN que você escolher. Nasce com a IA desligada; no grupo, você escolhe: desligada, IA da SYN ou IA deste cliente (o prompt e o comportamento da aba IA, mesmo com a IA dele desligada no WhatsApp). Quando um vendedor escreve, a IA fica quieta.",
    nome: (cliente: string) => `🤖 SYN | ${cliente}`,
    descricao: (cliente: string) =>
      `Grupo de ${cliente} com a SYN.\nPode perguntar à vontade: a IA da SYN responde aqui, e a equipe da SYN também acompanha e responde quando precisar.`,
    boasVindas: (cliente: string) => `✅ *Grupo criado!*\nOlá, ${cliente}! Este é o seu canal direto com a SYN. Pode mandar sua dúvida aqui a qualquer hora.`,
    tipos: [] as TipoAviso[],
    funcao: "ia_dono",
    quem: "vendedores",
  },
} as const;
export type ModeloGrupo = keyof typeof MODELOS_GRUPO;

/**
 * GRUPO DE RESERVAS (21/12/2026, pedido do Matheus): é criado pelo NÚMERO DO PRÓPRIO CLIENTE (ex.: o
 * WhatsApp da Rock's), e entram só os sócios da SYN (Breno e Matheus), os dois como administradores.
 * O responsável e quem acompanha NÃO entram sozinhos: os garçons são colocados pelo celular.
 * Os avisos de reserva saem pelo número do cliente (o `instancia` gravado no grupo).
 */
export const SOCIOS_SYN: Pessoa[] = [
  { nome: "Breno", numero: "5515992016397" },
  { nome: "Matheus", numero: "5515991896694" },
];
export const criadoPeloCliente = (modelo: string) => modelo === "reservas" || modelo === "anotar";
const ehModelo = (m: string): m is ModeloGrupo => m in MODELOS_GRUPO;

const chave = (clinicaId: string) => `grupos-equipe:${clinicaId}`;

function pessoa(v: unknown): Pessoa | null {
  const p = v as Partial<Pessoa> | null;
  const numero = typeof p?.numero === "string" ? normalizarNumero(p.numero) : null;
  return numero ? { nome: typeof p?.nome === "string" ? p.nome.trim().slice(0, 80) : "", numero } : null;
}

/** A equipe do cliente. Sem nada salvo, o responsável vem do cadastro do cliente (nome e telefone). */
export async function lerEquipe(db: Db, clinicaId: string): Promise<Equipe> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  const v = p?.v as { responsavel?: unknown; observadores?: unknown; vendedores?: unknown } | undefined;
  const lista = (x: unknown) => (Array.isArray(x) ? x : []).map(pessoa).filter((y): y is Pessoa => !!y);
  if (v) return { responsavel: pessoa(v.responsavel), observadores: lista(v.observadores), vendedores: lista(v.vendedores) };
  const [c] = await db.select({ nome: clinicas.responsavel, telefone: clinicas.telefone }).from(clinicas).where(eq(clinicas.id, clinicaId));
  return { responsavel: pessoa({ nome: c?.nome ?? "", numero: c?.telefone ?? "" }), observadores: [], vendedores: [] };
}

async function gravarEquipe(db: Db, adminId: string | null, clinicaId: string, antes: Equipe, e: Equipe) {
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor: e, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: e, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "grupos.equipe", alvo: clinicaId, antes, depois: e, sucesso: true });
  avisarTelaMudou();
}

function lerPessoa(nome: string, numero: string): Pessoa {
  const n = normalizarNumero(numero);
  if (!n) throw new Error("Digite o número com DDD, por exemplo (11) 99999-0000.");
  return { nome: nome.trim().slice(0, 80), numero: n };
}

export async function salvarResponsavel(db: Db, adminId: string | null, clinicaId: string, nome: string, numero: string) {
  const antes = await lerEquipe(db, clinicaId);
  const r = lerPessoa(nome, numero);
  // quem vira responsável sai da lista de quem acompanha (não entra duas vezes)
  const sem = (l: Pessoa[]) => l.filter((o) => !mesmoNumero(o.numero, r.numero));
  await gravarEquipe(db, adminId, clinicaId, antes, { responsavel: r, observadores: sem(antes.observadores), vendedores: sem(antes.vendedores) });
}

/** Põe alguém em "quem acompanha" (grupos de aviso) ou em "vendedores da SYN" (grupo Fale com a IA). */
export async function adicionarPessoa(db: Db, adminId: string | null, clinicaId: string, lista: ListaEquipe, nome: string, numero: string) {
  const antes = await lerEquipe(db, clinicaId);
  const o = lerPessoa(nome, numero);
  if (antes.responsavel && mesmoNumero(antes.responsavel.numero, o.numero)) throw new Error("Esse número é o do responsável: ele já entra em todos os grupos.");
  if (antes[lista].some((x) => mesmoNumero(x.numero, o.numero))) throw new Error("Esse número já está na lista.");
  if (antes[lista].length >= 30) throw new Error("No máximo 30 pessoas na lista.");
  await gravarEquipe(db, adminId, clinicaId, antes, { ...antes, [lista]: [...antes[lista], o] });
}

export async function removerPessoa(db: Db, adminId: string | null, clinicaId: string, lista: ListaEquipe, numero: string) {
  const antes = await lerEquipe(db, clinicaId);
  await gravarEquipe(db, adminId, clinicaId, antes, { ...antes, [lista]: antes[lista].filter((x) => !mesmoNumero(x.numero, numero)) });
}

// ── grupos do cliente ──

export type GrupoDoCliente = {
  id: string;
  nome: string;
  jid: string | null;
  modelo: ModeloGrupo | null;
  /** A conexão (número) que fala neste grupo; no "Fale com a IA", é o número da SYN que é a IA. */
  instancia: string | null;
  /** Fale com a IA: quem responde (desligada, IA da SYN, IA deste cliente); outros grupos: null. */
  ia: "desligada" | "syn" | "cliente" | null;
  avisos: string[];
  ligado: boolean;
  /** Recebe os alertas de humano (é onde "IA 1234" faz a IA voltar). */
  alertas: boolean;
  enviados: number;
  ultimo: Date | null;
  criadoEm: Date;
};

/** Todos os grupos de aviso deste cliente (os criados aqui e os ligados no Controle). */
export async function gruposDeAviso(db: Db, clinicaId: string): Promise<GrupoDoCliente[]> {
  const todos = await db
    .select()
    .from(recursosControle)
    .where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)))
    .orderBy(desc(recursosControle.criadoEm));
  const meus = todos.filter((r) => {
    const c = r.config as { clinicaId?: string; funcao?: string };
    return c.clinicaId === clinicaId && (c.funcao === "avisos" || c.funcao === "alerta_humano" || c.funcao === "ia_dono");
  });
  const { lerConfigIaGrupo, modoIaDoGrupo } = await import("./ia-grupo-dono");
  const ligadaGeral = meus.some((r) => (r.config as { funcao?: string }).funcao === "ia_dono") ? (await lerConfigIaGrupo(db)).ligada : false;
  const ids = meus.map((r) => r.id);
  const estat = ids.length
    ? await db
        .select({ id: avisosGrupo.recursoId, n: count(), ultimo: max(avisosGrupo.criadoEm) })
        .from(avisosGrupo)
        .where(and(inArray(avisosGrupo.recursoId, ids), eq(avisosGrupo.status, "enviado")))
        .groupBy(avisosGrupo.recursoId)
    : [];
  return meus.map((r) => {
    const c = r.config as { funcao?: string; modelo?: string; instancia?: string };
    const a = configAvisos(r);
    const ligados = c.funcao === "ia_dono" ? ["Conversa do dono com a IA da SYN"] : c.funcao === "alerta_humano" ? ["Equipe assumiu a conversa"] : (Object.keys(a.tipos) as TipoAviso[]).filter((t) => a.tipos[t]).map((t) => TIPOS_AVISO[t].nome);
    const e = estat.find((x) => x.id === r.id);
    return {
      id: r.id,
      nome: r.nome,
      jid: r.whatsappGrupoId,
      modelo: c.modelo && ehModelo(c.modelo) ? c.modelo : null,
      instancia: c.instancia ?? null,
      ia: c.funcao === "ia_dono" ? modoIaDoGrupo(r.config, ligadaGeral) : null,
      avisos: ligados,
      ligado: c.funcao === "alerta_humano" || c.funcao === "ia_dono" || !!a.desde,
      alertas: c.funcao === "alerta_humano" || (c.funcao === "avisos" && !!a.desde && (a.tipos.humano_assumiu || a.tipos.pediu_humano)),
      enviados: e?.n ?? 0,
      ultimo: e?.ultimo ?? null,
      criadoEm: r.criadoEm,
    };
  });
}

/** O cliente tem grupo de alertas (onde "IA 1234" faz a IA voltar)? */
export async function temGrupoDeAlertas(db: Db, clinicaId: string) {
  return (await gruposDeAviso(db, clinicaId)).some((g) => g.alertas);
}

/**
 * Cria o grupo de um modelo. Grupos de aviso: pelo número da SYN, com o responsável (vira
 * administrador) e quem acompanha, só com os avisos do modelo. "Fale com a IA": pelo número padrão
 * da SYN (Configurações → Grupos), com o responsável e os vendedores. Um grupo de cada modelo por cliente.
 */
export async function criarGrupoDoModelo(db: Db, evo: Evolution, adminId: string | null, clinicaId: string, modelo: string, o: { boasVindasMs?: number; numeroSynId?: string } = {}) {
  if (!ehModelo(modelo)) throw new Error("Escolha um modelo de grupo.");
  const m = MODELOS_GRUPO[modelo];
  const [cli] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!cli) throw new Error("Cliente não encontrado.");
  if ((await gruposDeAviso(db, clinicaId)).some((g) => g.modelo === modelo)) throw new Error(`Este cliente já tem o grupo "${m.titulo}".`);
  const equipe = await lerEquipe(db, clinicaId);
  const doCliente = criadoPeloCliente(modelo);
  if (!doCliente && !equipe.responsavel) throw new Error("Coloque primeiro o número do responsável do cliente (ele entra no grupo e vira administrador).");
  let origem = "syn";
  let instancia: string | null = null;
  if (doCliente) {
    const [w] = await db.select({ instancia: clinicaWhatsapp.instancia, status: clinicaWhatsapp.status, conexao: clinicaWhatsapp.conexao }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
    if (!w?.instancia || w.status !== "conectado" || w.conexao !== "evolution")
      throw new Error(`O WhatsApp de ${cli.nome} não está conectado. O grupo de reservas é criado pelo número do próprio cliente: conecte na aba WhatsApp e tente de novo.`);
    origem = clinicaId;
    instancia = w.instancia;
  } else if (m.funcao === "ia_dono") {
    const { numeroPadraoSyn, numerosDaSyn } = await import("./ia-grupo-dono");
    // 10/12/2026: o número da SYN que vai ser a IA é escolhido no card (sem escolha, o padrão)
    const n = (o.numeroSynId ? (await numerosDaSyn(db)).find((x) => x.id === o.numeroSynId) : null) ?? (await numeroPadraoSyn(db));
    if (!n) throw new Error("Nenhum número da SYN conectado. Conecte em Operação → Controle e escolha o padrão em Configurações → Grupos.");
    origem = `recurso:${n.id}`;
    instancia = n.instancia;
  } else {
    const syn = await numeroDaSyn(db);
    if (!syn?.instancia) throw new Error("O número da SYN não está conectado. Conecte em Operação → Controle.");
    instancia = syn.instancia;
  }
  const admins = doCliente ? SOCIOS_SYN.map((p) => p.numero) : [equipe.responsavel!.numero];
  const numeros = doCliente ? admins : [equipe.responsavel!.numero, ...equipe[m.quem].map((o) => o.numero)];
  const id = await criarGrupoWhatsapp(db, evo, adminId, {
    nome: m.nome(cli.nome).slice(0, 100),
    origem,
    funcao: m.funcao,
    clinicaId,
    participantes: numeros.join("\n"),
    descricao: m.descricao(cli.nome),
  });
  // padrão do modelo: só os avisos dele
  if (m.funcao === "avisos") await salvarConfigAvisos(db, adminId, id, { tipos: m.tipos, minutosEspera: 30, horaResumo: 19, mostrarMensagem: true });
  const [r] = await db.select().from(recursosControle).where(eq(recursosControle.id, id));
  // grupo novo da IA nasce DESLIGADO: quem liga é você, no controle do grupo (Conversas → Grupos)
  await db.update(recursosControle).set({ config: { ...r.config, modelo, ...(m.funcao === "ia_dono" ? { ia: "desligada" } : {}) } }).where(eq(recursosControle.id, id));
  // o responsável vira administrador (se o WhatsApp recusar, o grupo continua funcionando)
  let aviso: string | null = null;
  try {
    await evo.promoverAdmin(instancia, r.whatsappGrupoId!, admins);
  } catch (e) {
    aviso = e instanceof Error ? e.message : doCliente ? "Não deu para tornar o Breno e o Matheus administradores." : "Não deu para tornar o responsável administrador.";
  }
  // quem o WhatsApp não deixou colocar (privacidade) entra pelo link de convite (18/12/2026)
  try {
    const dentro = (await evo.participantesDoGrupo(instancia, r.whatsappGrupoId!)).length;
    const eu = (await evo.perfil(instancia).catch(() => null))?.numero ?? null;
    const esperados = new Set(numeros.filter((n) => !eu || !mesmoNumero(n, eu))).size + 1;
    if (dentro > 0 && dentro < esperados) {
      const link = await evo.conviteDoGrupo(instancia, r.whatsappGrupoId!);
      const n = esperados - dentro;
      aviso = `${n === 1 ? "1 pessoa não entrou" : `${n} pessoas não entraram`} no grupo (a privacidade do WhatsApp dela${n === 1 ? "" : "s"} não deixou).${link ? ` Mande este link para entrar: ${link}` : ""}`;
    }
  } catch (e) {
    console.error("[grupo] conferir quem entrou", e instanceof Error ? e.message : e);
  }
  // 10/12/2026: 5 s depois de criar, o número que criou manda a 1ª mensagem ("Grupo criado!"), para o
  // grupo já ter conversa e confirmar que as mensagens chegam (por fora: nunca atrapalha a criação)
  const jid = r.whatsappGrupoId!;
  const texto = m.boasVindas(cli.nome);
  const t = setTimeout(() => {
    evo.enviarTexto(instancia!, jid, texto).catch((e) => console.error("[grupo] boas-vindas", e instanceof Error ? e.message : e));
  }, o.boasVindasMs ?? 5000);
  t.unref?.(); // não segura o programa aberto (testes e desligamento)
  avisarTelaMudou();
  return { id, aviso, funcao: m.funcao };
}

/**
 * Quem foi cadastrado DEPOIS de os grupos existirem também entra (10/12/2026):
 *  - responsável: entra em todos os grupos do cliente e vira administrador;
 *  - quem acompanha: entra nos grupos de agenda e alertas; vendedores: no Fale com a IA.
 * Devolve o que não deu certo (o cadastro continua salvo; dá para adicionar pelo celular).
 */
export async function colocarNosGrupos(db: Db, evo: Evolution, clinicaId: string, lista: ListaEquipe | "responsavel", numero: string): Promise<string[]> {
  const grupos = await db
    .select()
    .from(recursosControle)
    .where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
  const falhas: string[] = [];
  for (const g of grupos) {
    const c = g.config as { clinicaId?: string; modelo?: string; instancia?: string };
    if (c.clinicaId !== clinicaId || !c.modelo || !ehModelo(c.modelo) || !c.instancia || !g.whatsappGrupoId) continue;
    // grupo de reservas: só os sócios entram sozinhos; garçons e equipe vão pelo celular (21/12/2026)
    if (criadoPeloCliente(c.modelo)) continue;
    if (lista !== "responsavel" && MODELOS_GRUPO[c.modelo].quem !== lista) continue;
    try {
      await evo.adicionarAoGrupo(c.instancia, g.whatsappGrupoId, [numero]);
      if (lista === "responsavel") await evo.promoverAdmin(c.instancia, g.whatsappGrupoId, [numero]);
    } catch (e) {
      falhas.push(`${g.nome}: ${e instanceof Error ? e.message : "não deu"}`);
    }
  }
  return falhas;
}

/**
 * Troca o número da SYN que é a IA no grupo "Fale com a IA" (10/12/2026). O número atual coloca o novo
 * no grupo (e faz administrador); dali em diante é o novo que responde. Se o WhatsApp não deixar
 * colocar, mas o novo número já estiver no grupo (posto pelo celular), troca do mesmo jeito.
 */
export async function trocarNumeroDaIa(db: Db, evo: Evolution, adminId: string | null, clinicaId: string, grupoId: string, numeroSynId: string) {
  const [g] = await db.select().from(recursosControle).where(and(eq(recursosControle.id, grupoId), isNull(recursosControle.excluidoEm)));
  const c = (g?.config ?? {}) as { clinicaId?: string; funcao?: string; instancia?: string };
  if (!g?.whatsappGrupoId || c.clinicaId !== clinicaId || c.funcao !== "ia_dono") throw new Error("Grupo não encontrado.");
  const { numerosDaSyn } = await import("./ia-grupo-dono");
  const novo = (await numerosDaSyn(db)).find((n) => n.id === numeroSynId);
  if (!novo) throw new Error("Escolha um número da SYN da lista.");
  if (novo.instancia === c.instancia) throw new Error(`O ${novo.nome} já é o número da IA neste grupo.`);
  const jid = g.whatsappGrupoId;
  const jaEsta = async () => (await evo.listarGrupos(novo.instancia).catch(() => [])).some((x) => x.id === jid);
  if (!(await jaEsta())) {
    const perfil = await evo.perfil(novo.instancia).catch(() => null);
    if (!perfil?.numero) throw new Error(`O ${novo.nome} não está conectado. Conecte em Operação → Controle.`);
    if (!c.instancia) throw new Error(`Coloque o ${novo.nome} no grupo pelo celular e tente de novo.`);
    try {
      await evo.adicionarAoGrupo(c.instancia, jid, [perfil.numero]);
      await evo.promoverAdmin(c.instancia, jid, [perfil.numero]).catch(() => undefined);
    } catch {
      throw new Error(`O WhatsApp não deixou colocar o ${novo.nome} no grupo. Coloque pelo celular (como administrador) e clique de novo.`);
    }
  }
  await db.update(recursosControle).set({ recursoInstanciaId: novo.id, config: { ...g.config, instancia: novo.instancia } }).where(eq(recursosControle.id, g.id));
  await registrarAuditoria(db, { adminId, acao: "grupos.numero_ia", alvo: g.id, antes: { instancia: c.instancia }, depois: { instancia: novo.instancia }, sucesso: true });
  avisarTelaMudou();
  return novo.nome;
}

/** Qual número da SYN responde como IA em cada grupo "Fale com a IA" (pela instância gravada no grupo). */
export async function numeroDaIaDoGrupo(db: Db, grupoId: string) {
  const [g] = await db.select({ config: recursosControle.config }).from(recursosControle).where(eq(recursosControle.id, grupoId));
  const inst = (g?.config as { instancia?: string } | undefined)?.instancia;
  const { numerosDaSyn } = await import("./ia-grupo-dono");
  return (await numerosDaSyn(db)).find((n) => n.instancia === inst) ?? null;
}

/**
 * APAGAR um grupo do cliente (10/12/2026, pedido do Matheus). O WhatsApp não tem "apagar grupo": o
 * número que fala no grupo tira todo mundo e sai, e o grupo some do painel (o histórico fica guardado).
 * Se o WhatsApp falhar, o grupo sai do painel do mesmo jeito e a resposta diz o que fazer pelo celular.
 */
export async function apagarGrupoDoCliente(db: Db, evo: Evolution, adminId: string | null, clinicaId: string, grupoId: string): Promise<string | null> {
  const [g] = await db.select().from(recursosControle).where(and(eq(recursosControle.id, grupoId), isNull(recursosControle.excluidoEm)));
  const c = (g?.config ?? {}) as { clinicaId?: string; instancia?: string };
  if (!g || g.tipo !== "grupo_whatsapp" || c.clinicaId !== clinicaId) throw new Error("Grupo não encontrado.");
  let aviso: string | null = null;
  if (g.whatsappGrupoId && c.instancia) {
    try {
      const eu = (await evo.perfil(c.instancia).catch(() => null))?.numero ?? null;
      const todos = await evo.participantesDoGrupo(c.instancia, g.whatsappGrupoId);
      const outros = todos.filter((id) => !(eu && mesmoNumero(id.split("@")[0], eu)));
      let falhou = 0;
      for (const p of outros) await evo.removerDoGrupo(c.instancia, g.whatsappGrupoId, [p]).catch(() => falhou++);
      await evo.sairDoGrupo(c.instancia, g.whatsappGrupoId);
      if (falhou) aviso = `${falhou} pessoa(s) continuaram no grupo; o número que criou o grupo já saiu.`;
    } catch (e) {
      aviso = `${e instanceof Error ? e.message : "O WhatsApp não respondeu."} Apague pelo celular, se quiser.`;
    }
  }
  // o nome é único no banco: o apagado ganha um final, para dar para criar o mesmo grupo de novo
  const agora = new Date();
  await db.update(recursosControle).set({ excluidoEm: agora, nome: `${g.nome} (apagado ${agora.getTime()})` }).where(eq(recursosControle.id, g.id));
  await registrarAuditoria(db, { adminId, acao: "grupos.apagar", alvo: g.id, depois: { nome: g.nome, jid: g.whatsappGrupoId, aviso }, sucesso: true });
  avisarTelaMudou();
  return aviso;
}

/** O controle de IA de um grupo "Fale com a IA": desligada, IA da SYN ou IA deste cliente (ver ia-grupo-dono.ts). */
export async function definirIaDoGrupoSyn(db: Db, adminId: string | null, clinicaId: string, grupoId: string, modo: string) {
  const { MODOS_IA_GRUPO, lerConfigIaGrupo, modoIaDoGrupo } = await import("./ia-grupo-dono");
  if (!MODOS_IA_GRUPO.includes(modo as never)) throw new Error("Escolha: desligada, IA da SYN ou IA deste cliente.");
  const [g] = await db.select().from(recursosControle).where(and(eq(recursosControle.id, grupoId), isNull(recursosControle.excluidoEm)));
  const c = (g?.config ?? {}) as { clinicaId?: string; funcao?: string };
  if (!g || c.clinicaId !== clinicaId || c.funcao !== "ia_dono") throw new Error("Grupo não encontrado.");
  const antes = modoIaDoGrupo(g.config, (await lerConfigIaGrupo(db)).ligada);
  const { iaCliente: _velho, ...resto } = g.config as Record<string, unknown>;
  await db.update(recursosControle).set({ config: { ...resto, ia: modo } }).where(eq(recursosControle.id, g.id));
  await registrarAuditoria(db, { adminId, acao: "grupos.ia", alvo: g.id, antes: { ia: antes }, depois: { ia: modo }, sucesso: true });
  avisarTelaMudou();
}
