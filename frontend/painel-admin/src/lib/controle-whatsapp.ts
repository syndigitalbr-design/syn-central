import { normalizarNumero } from "./regras";
import { randomBytes } from "node:crypto";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp, recursosControle } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import type { Evolution } from "./integracoes/evolution";
import { lerListaNumeros } from "./numeros";
import { mesmoNumero } from "./numero-clinica";

/**
 * WhatsApp do Controle (24/11/2026):
 *  - NÚMERO DA SYN: a instância do Controle marcada como principal (config.principal). É por ela
 *    que a SYN cria e fala nos grupos. Conecta e troca de número pelo QR Code.
 *  - GRUPOS: criados pelo painel (pelo número da SYN ou pelo de um cliente) ou ligados a um
 *    grupo que já existe. Cada grupo tem uma FUNÇÃO; "alerta_humano" recebe o aviso de
 *    "humano assumiu" (src/lib/pausa-humana.ts) e "avisos" recebe os avisos do atendimento
 *    (src/lib/avisos-grupo.ts), com pasta e fluxo próprios no n8n.
 */

export const FUNCOES_GRUPO = {
  avisos: {
    nome: "Avisos do atendimento",
    explica:
      "Recebe tudo o que acontece no atendimento de um cliente: contato novo, horário combinado, pedido de pessoa, vendas, resumo do dia. Você escolhe quais. Ganha pasta e fluxo no n8n.",
  },
  alerta_humano: {
    nome: "Alertas de atendimento humano",
    explica:
      "Recebe o aviso quando alguém da empresa assume uma conversa, com resumo, jeito da pessoa, sugestão de mensagem e o código para a IA voltar.",
  },
  limites_syn: {
    nome: "Limites dos planos (SYN, todos os clientes)",
    explica:
      "Grupo interno da SYN: recebe de TODOS os clientes o aviso quando o limite do plano está perto do fim ou acabou. Bom para oferecer o plano acima. Os textos ficam em Configurações → Planos e limites.",
  },
  leads_site: {
    nome: "Leads do site (SYN)",
    explica:
      "Grupo interno da SYN: recebe na hora cada pedido de contato feito pelo site (nome, ramo, WhatsApp e o link para chamar) e um lembrete se ninguém chamar em 30 minutos. Não precisa escolher cliente.",
  },
  formularios_syn: {
    nome: "Formulários respondidos (SYN)",
    explica:
      "Grupo interno da SYN: recebe na hora quando um cliente envia as respostas do Formulário (quem respondeu, quantas perguntas e o link para ver). Não precisa escolher cliente.",
  },
  ia_dono: {
    nome: "Fale com a IA (dono do cliente)",
    explica:
      "Grupo do dono de um cliente com a SYN: a IA da SYN responde o dono aqui, com um jeito próprio (não usa o prompt de nenhum cliente). Quando alguém da SYN escreve, a IA fica quieta. Prompt e número em Configurações → Grupos.",
  },
  relatorios: {
    nome: "Relatórios",
    explica: "Resumos e números (fluxo no n8n depois).",
  },
  outro: { nome: "Outro", explica: "Função definida depois." },
} as const;
export type FuncaoGrupo = keyof typeof FUNCOES_GRUPO;
const ehFuncao = (f: string): f is FuncaoGrupo => f in FUNCOES_GRUPO;

const NOME_INSTANCIA_SYN = "syn-central";
type Recurso = typeof recursosControle.$inferSelect;
const cfg = (r: Recurso) =>
  r.config as {
    principal?: boolean;
    provisoria?: boolean;
    funcao?: string;
    clinicaId?: string;
    instancia?: string;
  };

const slugDe = (nome: string) =>
  `${
    nome
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "grupo"
  }-${randomBytes(2).toString("hex")}`;

// ── Número da SYN ──

/** A instância principal do Controle (ou a provisória, enquanto não houver principal). */
export async function numeroDaSyn(db: Db): Promise<Recurso | null> {
  const lista = await db
    .select()
    .from(recursosControle)
    .where(
      and(
        eq(recursosControle.tipo, "instancia"),
        isNull(recursosControle.excluidoEm),
      ),
    )
    .orderBy(asc(recursosControle.criadoEm));
  return (
    lista.find((r) => cfg(r).principal) ??
    lista.find((r) => cfg(r).provisoria) ??
    lista[0] ??
    null
  );
}

export type EstadoNumeroSyn = {
  existe: boolean;
  instancia: string | null;
  status:
    | "conectado"
    | "desconectado"
    | "conectando"
    | "inexistente"
    | "sem_resposta";
  numero: string | null;
  nomePerfil: string | null;
  qr: string | null;
};

export async function estadoNumeroSyn(
  db: Db,
  evo: Evolution | null,
): Promise<EstadoNumeroSyn> {
  const r = await numeroDaSyn(db);
  if (!r?.instancia)
    return {
      existe: false,
      instancia: null,
      status: "inexistente",
      numero: null,
      nomePerfil: null,
      qr: null,
    };
  if (!evo)
    return {
      existe: true,
      instancia: r.instancia,
      status: "sem_resposta",
      numero: null,
      nomePerfil: null,
      qr: null,
    };
  try {
    const status = await evo.status(r.instancia);
    const perfil =
      status === "conectado"
        ? await evo.perfil(r.instancia).catch(() => null)
        : null;
    return {
      existe: true,
      instancia: r.instancia,
      status,
      numero: perfil?.numero ?? null,
      nomePerfil: perfil?.nome ?? null,
      qr: null,
    };
  } catch {
    return {
      existe: true,
      instancia: r.instancia,
      status: "sem_resposta",
      numero: null,
      nomePerfil: null,
      qr: null,
    };
  }
}

/**
 * Deixa a conexão da SYN pronta para um QR ou código NOVO. Sem instância ainda: cria a "syn-central"
 * (já com as mensagens indo para o painel) e a marca como principal. `trocar` = desconecta o número
 * atual antes. Devolve o nome da instância, ou null se já está conectada (e não é para trocar).
 */
async function prepararNumeroSyn(db: Db, evo: Evolution, adminId: string | null, trocar: boolean): Promise<string | null> {
  let r = await numeroDaSyn(db);
  if (!r?.instancia) {
    if ((await evo.status(NOME_INSTANCIA_SYN)) === "inexistente")
      await evo.criarInstancia(NOME_INSTANCIA_SYN);
    [r] = await db
      .insert(recursosControle)
      .values({
        tipo: "instancia",
        nome: "Número da SYN",
        slug: "numero-da-syn",
        instancia: NOME_INSTANCIA_SYN,
        config: { principal: true },
      })
      .returning();
  } else if (!cfg(r).principal) {
    await db
      .update(recursosControle)
      .set({ config: { ...cfg(r), principal: true } })
      .where(eq(recursosControle.id, r.id));
  }
  const inst = r.instancia!;
  if (trocar) {
    await evo.logout(inst);
    await registrarAuditoria(db, {
      adminId,
      acao: "controle.numero.trocar",
      depois: { instancia: inst },
      sucesso: true,
    });
  } else {
    const status = await evo.status(inst);
    if (status === "conectado") return null;
    // 28/12/2026: a conexão foi apagada na Evolution. Nasce de novo com o MESMO nome, que é por onde os
    // grupos do painel a acham. Sem QR junto: a tentativa é aberta depois, já no modo certo (QR ou código)
    if (status === "inexistente") {
      await evo.criarInstancia(inst, { qrcode: false });
      await registrarAuditoria(db, { adminId, acao: "controle.numero.recriar", depois: { instancia: inst }, sucesso: true });
    }
  }
  return inst;
}

/**
 * Abre UMA tentativa de conexão. Com uma já aberta, a Evolution devolve a mesma de novo (um QR pedido
 * antes nunca vira código): por isso fecha a anterior primeiro. Se não vier nada, tenta mais uma vez.
 */
async function abrirTentativa(evo: Evolution, inst: string, numero: string | undefined, esperaMs: number) {
  for (let vez = 0; vez < 2; vez++) {
    if (vez) await new Promise((ok) => setTimeout(ok, esperaMs));
    await evo.desconectar(inst);
    const q = await evo.qrCode(inst, numero);
    if (q && (!numero || q.codigo)) {
      avisarTelaMudou();
      return q;
    }
  }
  throw new Error(`A conexão do número da SYN travou na Evolution e não gerou ${numero ? "o código" : "o QR Code"}. Reinicie a conexão "${inst}" no Evolution Manager (Restart) e tente de novo.`);
}

/** Gera o QR Code para conectar o número da SYN (null = já está conectado). */
export async function qrNumeroSyn(db: Db, evo: Evolution, adminId: string | null, trocar = false, esperaMs = 2000): Promise<string | null> {
  const inst = await prepararNumeroSyn(db, evo, adminId, trocar);
  if (!inst) return null;
  const { base64 } = await abrirTentativa(evo, inst, undefined, esperaMs);
  return base64.startsWith("data:") ? base64 : `data:image/png;base64,${base64}`;
}

/**
 * Trocar/conectar o número da SYN DIGITANDO o número (10/12/2026, pedido do Matheus: sem QR Code).
 * Desconecta o atual e pede à Evolution o CÓDIGO de 8 letras para esse número. No celular dele:
 * WhatsApp → Dispositivos conectados → Conectar com número de telefone → digita o código. Depois
 * funciona igual ao QR (mesma conexão, mesmos grupos). O WhatsApp sempre pede essa confirmação no
 * celular do número: sem ela, ninguém consegue usar o número de outra pessoa.
 */
export async function codigoNumeroSyn(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  numeroDigitado: string,
  esperaMs = 2000,
): Promise<string> {
  const numero = normalizarNumero(numeroDigitado);
  if (!numero) throw new Error("Número inválido. Digite com DDD, ex.: (15) 99189-6694.");
  // 28/12/2026: antes pedia um QR e depois o código, na mesma tentativa, e o código nunca vinha
  const inst = (await prepararNumeroSyn(db, evo, adminId, false)) ?? (await prepararNumeroSyn(db, evo, adminId, true))!;
  const q = await abrirTentativa(evo, inst, numero, esperaMs);
  await registrarAuditoria(db, { adminId, acao: "controle.numero.codigo", depois: { instancia: inst, numero }, sucesso: true });
  return q.codigo!;
}

// ── Grupos ──

/** Por quais números dá para criar/ligar grupo: o da SYN e os clientes com WhatsApp conectado. */
export async function origensDeGrupo(db: Db) {
  const syn = await numeroDaSyn(db);
  const deClientes = await db
    .select({
      id: clinicas.id,
      nome: clinicas.nome,
      instancia: clinicaWhatsapp.instancia,
    })
    .from(clinicas)
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .where(
      and(
        isNull(clinicas.excluidaEm),
        eq(clinicaWhatsapp.status, "conectado"),
        eq(clinicaWhatsapp.conexao, "evolution"),
      ),
    )
    .orderBy(asc(clinicas.nome));
  return [
    ...(syn?.instancia
      ? [{ valor: "syn", nome: "Número da SYN", instancia: syn.instancia }]
      : []),
    ...deClientes
      .filter((c) => c.instancia)
      .map((c) => ({
        valor: c.id,
        nome: `Número de ${c.nome}`,
        instancia: c.instancia!,
      })),
  ];
}

async function resolverOrigem(db: Db, origem: string) {
  // 09/12/2026: qualquer número do Controle ("recurso:<id>"), para o grupo "Fale com a IA"
  if (origem.startsWith("recurso:")) {
    const [r] = await db
      .select()
      .from(recursosControle)
      .where(
        and(
          eq(recursosControle.id, origem.slice(8)),
          eq(recursosControle.tipo, "instancia"),
          isNull(recursosControle.excluidoEm),
        ),
      );
    if (!r?.instancia) throw new Error("O número da SYN escolhido não existe mais. Escolha outro em Configurações → Grupos.");
    return { instancia: r.instancia, recursoInstanciaId: r.id };
  }
  const o = (await origensDeGrupo(db)).find((x) => x.valor === origem);
  if (!o)
    throw new Error(
      "Escolha um número conectado (o da SYN ou o de um cliente).",
    );
  const syn = origem === "syn" ? await numeroDaSyn(db) : null;
  return { instancia: o.instancia, recursoInstanciaId: syn?.id ?? null };
}

export type DadosGrupo = {
  nome: string;
  origem: string;
  funcao: string;
  clinicaId?: string;
};

/** Alertas e avisos são sempre de UM cliente (nada de um cliente cai no grupo de outro). */
function exigirCliente(d: { funcao: string; clinicaId?: string }) {
  if ((d.funcao === "alerta_humano" || d.funcao === "avisos" || d.funcao === "ia_dono") && !d.clinicaId)
    throw new Error("Escolha de qual cliente é este grupo.");
}

function conferir(d: DadosGrupo) {
  const nome = d.nome.trim();
  if (!nome) throw new Error("Dê um nome para o grupo.");
  if (nome.length > 100) throw new Error("Nome muito longo (máx. 100 letras).");
  if (!ehFuncao(d.funcao)) throw new Error("Escolha a função do grupo.");
  exigirCliente(d);
  return nome;
}

async function gravarGrupo(
  db: Db,
  adminId: string | null,
  d: DadosGrupo,
  jid: string,
  origem: { instancia: string; recursoInstanciaId: string | null },
  criado: boolean,
) {
  const nome = conferir(d);
  const [existe] = await db
    .select({ id: recursosControle.id })
    .from(recursosControle)
    .where(
      and(
        eq(recursosControle.whatsappGrupoId, jid),
        isNull(recursosControle.excluidoEm),
      ),
    );
  if (existe) throw new Error("Esse grupo já está ligado ao painel.");
  const [r] = await db
    .insert(recursosControle)
    .values({
      tipo: "grupo_whatsapp",
      nome,
      slug: slugDe(nome),
      whatsappGrupoId: jid,
      recursoInstanciaId: origem.recursoInstanciaId,
      config: {
        funcao: d.funcao,
        ...(d.clinicaId ? { clinicaId: d.clinicaId } : {}),
        instancia: origem.instancia,
        ...(d.funcao === "avisos"
          ? { avisos: { desde: new Date().toISOString() } }
          : {}),
      },
    })
    .returning({ id: recursosControle.id });
  await registrarAuditoria(db, {
    adminId,
    acao: criado ? "controle.grupo.criar" : "controle.grupo.ligar",
    alvo: r.id,
    depois: {
      nome,
      jid,
      funcao: d.funcao,
      clinicaId: d.clinicaId ?? null,
      instancia: origem.instancia,
    },
    sucesso: true,
  });
  avisarTelaMudou();
  return r.id;
}

/** Cria o grupo no WhatsApp e já liga ao painel. Participantes: números, um por linha. */
export async function criarGrupoWhatsapp(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  d: DadosGrupo & { participantes: string; descricao?: string },
) {
  conferir(d);
  const { numeros, invalidos } = lerListaNumeros(d.participantes);
  if (invalidos.length)
    throw new Error(
      `Não entendi ${invalidos.length === 1 ? "este número" : "estes números"}: ${invalidos.join(", ")}.`,
    );
  if (!numeros.length)
    throw new Error(
      "Coloque pelo menos um participante (o WhatsApp não cria grupo vazio).",
    );
  const origem = await resolverOrigem(db, d.origem);
  // o número que cria já entra como administrador: pedir para adicioná-lo dava erro no WhatsApp (01/12/2026)
  const eu = await Promise.resolve()
    .then(() => evo.perfil(origem.instancia))
    .then((p) => p?.numero ?? null)
    .catch(() => null);
  const outros = eu ? numeros.filter((n) => !mesmoNumero(n, eu)) : numeros;
  if (!outros.length)
    throw new Error(
      "Esse é o próprio número que cria o grupo: ele já entra sozinho, como administrador. Coloque pelo menos outra pessoa.",
    );
  const jid = await evo.criarGrupo(origem.instancia, d.nome.trim(), outros, d.descricao);
  // o que escreverem no grupo precisa chegar ao painel; se falhar agora, a conferência de 10 em 10 min tenta de novo
  await Promise.resolve()
    .then(() => evo.ouvirGrupos(origem.instancia))
    .catch((e) => console.error("[grupo novo] ouvir grupos", e instanceof Error ? e.message : e));
  return gravarGrupo(db, adminId, d, jid, origem, true);
}

/** Liga ao painel um grupo que já existe no WhatsApp (o número escolhido participa dele). */
export async function ligarGrupoExistente(
  db: Db,
  adminId: string | null,
  d: DadosGrupo & { jid: string },
) {
  if (!/^[\d-]+@g\.us$/.test(d.jid))
    throw new Error("Escolha um grupo da lista.");
  const origem = await resolverOrigem(db, d.origem);
  return gravarGrupo(db, adminId, d, d.jid, origem, false);
}

/** Muda a função ou o cliente de um grupo. */
export async function editarGrupo(
  db: Db,
  adminId: string | null,
  id: string,
  d: { funcao: string; clinicaId?: string },
) {
  if (!ehFuncao(d.funcao)) throw new Error("Escolha a função do grupo.");
  exigirCliente(d);
  const [r] = await db
    .select()
    .from(recursosControle)
    .where(eq(recursosControle.id, id));
  if (!r || r.tipo !== "grupo_whatsapp")
    throw new Error("Grupo não encontrado.");
  const antes = cfg(r) as {
    funcao?: string;
    clinicaId?: string;
    avisos?: Record<string, unknown>;
  };
  // virou grupo de avisos (ou trocou de cliente): só conta o que acontecer daqui para a frente
  const recomeca =
    d.funcao === "avisos" &&
    (antes.funcao !== "avisos" ||
      antes.clinicaId !== d.clinicaId ||
      !antes.avisos?.desde);
  const novo = {
    ...antes,
    funcao: d.funcao,
    clinicaId: d.clinicaId || undefined,
    ...(recomeca
      ? { avisos: { ...antes.avisos, desde: new Date().toISOString() } }
      : {}),
  };
  await db
    .update(recursosControle)
    .set({ config: novo })
    .where(eq(recursosControle.id, id));
  await registrarAuditoria(db, {
    adminId,
    acao: "controle.grupo.editar",
    alvo: id,
    antes: r.config,
    depois: novo,
    sucesso: true,
  });
  avisarTelaMudou();
}

/** Tira o grupo do painel (o grupo continua existindo no WhatsApp). */
export async function desligarGrupo(
  db: Db,
  adminId: string | null,
  id: string,
) {
  const [r] = await db
    .select()
    .from(recursosControle)
    .where(eq(recursosControle.id, id));
  if (!r || r.tipo !== "grupo_whatsapp")
    throw new Error("Grupo não encontrado.");
  await db
    .update(recursosControle)
    .set({ excluidoEm: new Date() })
    .where(eq(recursosControle.id, id));
  await registrarAuditoria(db, {
    adminId,
    acao: "controle.grupo.desligar",
    alvo: id,
    depois: { nome: r.nome },
    sucesso: true,
  });
  avisarTelaMudou();
}

export async function listarGruposDoPainel(db: Db) {
  const grupos = await db
    .select()
    .from(recursosControle)
    .where(
      and(
        eq(recursosControle.tipo, "grupo_whatsapp"),
        isNull(recursosControle.excluidoEm),
      ),
    )
    .orderBy(asc(recursosControle.nome));
  return grupos.map((g) => ({
    ...g,
    funcao: (cfg(g).funcao ?? "outro") as FuncaoGrupo,
    clinicaId: cfg(g).clinicaId ?? null,
    instancia: cfg(g).instancia ?? null,
  }));
}
