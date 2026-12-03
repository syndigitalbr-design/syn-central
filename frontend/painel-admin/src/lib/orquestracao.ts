import { and, asc, eq, isNotNull, lte } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp, recursosControle } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { webhookNoMotor, type Evolution } from "./integracoes/evolution";
import type { N8n } from "./integracoes/n8n";
import {
  ETAPAS_CLINICA,
  executarEtapas,
  JaEmAndamento,
  ultimaMontagem,
  type Execucao,
  type Operacao,
  type Passos,
} from "./provisao";
import { cifrar } from "./seguranca/cripto";

/**
 * Fase 2 (19/11/2026): a SYN Central monta e desmonta a clínica lá fora.
 *  - Criar: instância syn-<slug> na Evolution (+ chave) → webhook para o motor → pasta
 *    "Clínica — <nome>" e fluxo "Lógica — <nome>" no n8n.
 *  - Sincronizar (ao salvar os dados): renomeia pasta e fluxo; recria o que sumiu lá fora.
 *  - Excluir: lixeira de 30 dias (o motor para na hora) → desconecta e apaga a instância →
 *    apaga fluxo e pasta. Restaurar refaz a montagem (QR Code novo).
 * Cada etapa confere antes de fazer (rodar de novo não duplica nada).
 * Plano: docs/specs/2026-11-18-controle-e-orquestracao.md.
 */

export const DIAS_NA_LIXEIRA = 30;

/** De onde vêm Evolution, n8n e o endereço do motor (nos testes, versões falsas). */
export type Dependencias = {
  evo: () => Promise<Evolution>;
  n8n: () => Promise<N8n>;
  motor: (db: Db) => Promise<string | undefined>;
};

export const dependenciasReais: Dependencias = {
  evo: async () => (await import("./integracoes/evolution")).evolution(),
  n8n: async () => (await import("./integracoes/n8n")).n8n(),
  // o painel (entrada direta, 23/11/2026) se ele se alcança pela rede interna; senão o n8n
  motor: async (db) =>
    (await import("./whatsapp-entrada")).destinoDoWebhook(db),
};

export const nomePasta = (nome: string) => `Cliente — ${nome}`;
export const nomeFluxo = (nome: string) => `Lógica — ${nome}`;
export const instanciaPadrao = (slug: string) => `syn-${slug}`;

/** Instâncias que o painel nunca apaga nem reconfigura: as do Controle (ex.: syn-teste). */
export async function instanciasProtegidas(db: Db): Promise<Set<string>> {
  const linhas = await db
    .select({ i: recursosControle.instancia })
    .from(recursosControle)
    .where(isNotNull(recursosControle.instancia));
  return new Set(["syn-teste", ...linhas.map((l) => l.i!)]);
}

async function ler(db: Db, id: string) {
  const [l] = await db
    .select({ c: clinicas, w: clinicaWhatsapp })
    .from(clinicas)
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .where(eq(clinicas.id, id));
  if (!l) throw new Error("Cliente não encontrado.");
  return l;
}

const dataCurta = (d: Date) =>
  d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

/** As funções de cada etapa, para uma clínica. */
export function passosDaClinica(
  db: Db,
  id: string,
  deps: Dependencias,
  opcoes: { restaurada?: boolean; nota?: string } = {},
): Passos {
  const setWhats = (campos: Partial<typeof clinicaWhatsapp.$inferInsert>) =>
    db
      .update(clinicaWhatsapp)
      .set({ ...campos, atualizadoEm: new Date() })
      .where(eq(clinicaWhatsapp.clinicaId, id));
  const setClinica = (campos: Partial<typeof clinicas.$inferInsert>) =>
    db.update(clinicas).set(campos).where(eq(clinicas.id, id));

  /** Instância que o painel criou para esta clínica (nem do Controle, nem vinculada à mão)? */
  const instanciaNossa = async (
    c: typeof clinicas.$inferSelect,
    instancia: string,
  ) =>
    instancia === instanciaPadrao(c.slug) &&
    !(await instanciasProtegidas(db)).has(instancia);

  return {
    "banco.clinica": async () =>
      opcoes.restaurada
        ? "Restaurado da lixeira."
        : `Cliente gravado, modelo padrão copiado.${opcoes.nota ? ` ${opcoes.nota}` : ""}`,

    "evolution.instancia": async () => {
      const { c, w } = await ler(db, id);
      // API oficial (03/12/2026): no lugar da instância da Evolution, o número conferido na Meta
      if (w.conexao === "meta") {
        if (!w.metaPhoneNumberId)
          throw new Error(
            "API oficial: cadastre ou informe o número na aba WhatsApp do cliente.",
          );
        const { conferirNumeroMeta } = await import("./whatsapp/meta-cliente");
        const n = await conferirNumeroMeta(db, null, id);
        return `API oficial: número ${n.display_phone_number ?? w.metaPhoneNumberId} conferido na Meta.`;
      }
      const nome = w.instancia ?? instanciaPadrao(c.slug);
      if (!w.instancia && (await instanciasProtegidas(db)).has(nome)) {
        throw new Error(
          `O nome ${nome} é de uma instância do Controle. Troque o nome do cliente.`,
        );
      }
      const evo = await deps.evo();
      if ((await evo.status(nome)) !== "inexistente") {
        if (!w.instancia)
          await setWhats({ instancia: nome, status: "desconectado" });
        return `${nome} já existia na Evolution.`;
      }
      const chave = await evo.criarInstancia(nome);
      await setWhats({
        instancia: nome,
        status: "desconectado",
        instanciaChaveCifrada: chave ? cifrar(chave) : null,
      });
      return `${nome} criada${chave ? " (chave guardada)" : ""}. Falta escanear o QR Code.`;
    },

    "evolution.webhook": async () => {
      const { w } = await ler(db, id);
      if (w.conexao === "meta")
        return {
          pulada:
            "API oficial: as mensagens chegam pelo webhook da Meta (Configurações → APIs).",
        };
      if (!w.instancia) throw new Error("O cliente ainda não tem instância.");
      if ((await instanciasProtegidas(db)).has(w.instancia)) {
        return {
          pulada: `${w.instancia} é do Controle: o webhook dela não é mexido daqui.`,
        };
      }
      const motor = await deps.motor(db);
      if (!motor) {
        throw new Error(
          "Falta o endereço do motor: Configurações → APIs → “Webhook do n8n para mensagens”.",
        );
      }
      const evo = await deps.evo();
      if (webhookNoMotor(await evo.webhook(w.instancia), motor)) {
        await setWhats({ webhookOk: true, webhookUrl: motor });
        return "Já mandava as mensagens para o motor.";
      }
      await evo.definirWebhook(w.instancia, motor);
      await setWhats({ webhookOk: true, webhookUrl: motor });
      return "Mensagens novas vão para o motor do n8n.";
    },

    "n8n.pasta": async () => {
      const { c } = await ler(db, id);
      const n = await deps.n8n();
      const projeto = await n.projetoId();
      const pastas = await n.pastas(projeto);
      const nome = nomePasta(c.nome);
      const salva = c.n8nPastaId
        ? pastas.find((p) => p.id === c.n8nPastaId)
        : undefined;
      if (salva) {
        if (salva.nome === nome) return `“${nome}” já existia.`;
        await n.renomearPasta(projeto, salva.id, nome);
        return `Renomeada para “${nome}”.`;
      }
      const mesmoNome = pastas.find((p) => p.nome === nome);
      const pastaId = mesmoNome?.id ?? (await n.criarPasta(projeto, nome));
      await setClinica({ n8nPastaId: pastaId });
      return mesmoNome
        ? `“${nome}” já existia (religada).`
        : `“${nome}” criada.`;
    },

    "n8n.fluxo": async () => {
      const { c } = await ler(db, id);
      const n = await deps.n8n();
      const nome = nomeFluxo(c.nome);
      const salvo = c.n8nFluxoId ? await n.fluxo(c.n8nFluxoId) : null;
      if (salvo && !salvo.arquivado) {
        if (salvo.nome === nome) return `“${nome}” já existia.`;
        await n.renomearFluxo(salvo.id, nome);
        return `Renomeado para “${nome}”.`;
      }
      const [mesmoNome] = await n.fluxosComNome(nome);
      const fluxoId = mesmoNome?.id ?? (await n.criarFluxo(nome, c.n8nPastaId));
      await setClinica({ n8nFluxoId: fluxoId });
      return mesmoNome
        ? `“${nome}” já existia (religado).`
        : `“${nome}” criado dentro da pasta.`;
    },

    "banco.ids": async () => {
      const { c, w } = await ler(db, id);
      const faltando = [
        !w.instancia && "instância",
        !c.n8nPastaId && "pasta",
        !c.n8nFluxoId && "fluxo",
      ].filter(Boolean);
      if (faltando.length)
        throw new Error(`Faltou guardar: ${faltando.join(", ")}.`);
      return `Instância ${w.instancia}, pasta e fluxo do n8n ligados ao cliente.`;
    },

    "banco.lixeira": async () => {
      const { c } = await ler(db, id);
      const apagarEm =
        c.apagarEm ?? new Date(Date.now() + DIAS_NA_LIXEIRA * 86_400_000);
      if (!c.excluidaEm) await setClinica({ excluidaEm: new Date(), apagarEm });
      return `Na lixeira até ${dataCurta(apagarEm)}. O atendimento parou.`;
    },

    "evolution.logout": async () => {
      const { c, w } = await ler(db, id);
      if (!w.instancia) return { pulada: "Não tinha WhatsApp." };
      if (!(await instanciaNossa(c, w.instancia))) {
        return {
          pulada: `${w.instancia} não foi criada pelo painel: fica como está.`,
        };
      }
      // logout de verdade (tira o aparelho do celular); se a Evolution recusar, registra o motivo e
      // segue: a etapa seguinte apaga a instância de qualquer jeito
      const r = await (await deps.evo()).logout(w.instancia);
      return r.ok
        ? `${w.instancia} desconectada (aparelho tirado do celular).`
        : `${w.instancia}: a Evolution não fez o logout${r.motivo ? ` (${r.motivo})` : ""}. Se o aparelho continuar no celular, tire por lá em Dispositivos conectados.`;
    },

    "evolution.apagar": async () => {
      const { c, w } = await ler(db, id);
      if (!w.instancia) return { pulada: "Não tinha WhatsApp." };
      const desligar = {
        instancia: null,
        status: "sem_instancia" as const,
        webhookOk: false,
        webhookUrl: null,
        instanciaChaveCifrada: null,
      };
      if (!(await instanciaNossa(c, w.instancia))) {
        await setWhats(desligar);
        return {
          pulada: `${w.instancia} não foi criada pelo painel: só foi desligada do cliente.`,
        };
      }
      const apagou = await (await deps.evo()).apagar(w.instancia);
      await setWhats(desligar);
      return apagou
        ? `${w.instancia} apagada.`
        : `${w.instancia} já não existia.`;
    },

    "n8n.fluxo.apagar": async () => {
      const { c } = await ler(db, id);
      if (!c.n8nFluxoId) return { pulada: "Não tinha fluxo no n8n." };
      const apagou = await (await deps.n8n()).apagarFluxo(c.n8nFluxoId);
      await setClinica({ n8nFluxoId: null });
      return apagou ? "Fluxo apagado." : "O fluxo já não existia.";
    },

    "n8n.pasta.apagar": async () => {
      const { c } = await ler(db, id);
      if (!c.n8nPastaId) return { pulada: "Não tinha pasta no n8n." };
      const n = await deps.n8n();
      const apagou = await n.apagarPasta(await n.projetoId(), c.n8nPastaId);
      await setClinica({ n8nPastaId: null });
      return apagou ? "Pasta apagada." : "A pasta já não existia.";
    },
  };
}

/** Roda uma operação inteira (criar / sincronizar / excluir) da clínica. */
export function montarClinica(
  db: Db,
  adminId: string | null,
  id: string,
  operacao: Operacao,
  opcoes: {
    recomecar?: boolean;
    restaurada?: boolean;
    nota?: string;
    deps?: Dependencias;
  } = {},
): Promise<Execucao> {
  const passos = passosDaClinica(db, id, opcoes.deps ?? dependenciasReais, {
    restaurada: opcoes.restaurada,
    nota: opcoes.nota,
  });
  return executarEtapas(
    db,
    adminId,
    { tipo: "clinica", id },
    operacao,
    ETAPAS_CLINICA[operacao],
    passos,
    {
      recomecar: opcoes.recomecar,
    },
  );
}

/**
 * Roda sem a tela esperar: a pessoa já vê o quadro "Montagem" mudando ao vivo.
 * (O painel roda num processo só, que continua de pé depois de responder.)
 */
export function emSegundoPlano(trabalho: () => Promise<unknown>): void {
  void trabalho().catch((e) => {
    if (!(e instanceof JaEmAndamento)) console.error("[montagem]", e);
  });
}

/** Excluir: confere o nome digitado e manda para a lixeira na hora (some das listas). */
export async function mandarParaLixeira(
  db: Db,
  adminId: string | null,
  id: string,
  confirmacao: string,
) {
  const [c] = await db.select().from(clinicas).where(eq(clinicas.id, id));
  if (!c || c.excluidaEm) throw new Error("Cliente não encontrado.");
  if (confirmacao.trim().toLowerCase() !== c.nome.trim().toLowerCase()) {
    throw new Error(
      `Para excluir, digite exatamente o nome do cliente: ${c.nome}`,
    );
  }
  const apagarEm = new Date(Date.now() + DIAS_NA_LIXEIRA * 86_400_000);
  await db
    .update(clinicas)
    .set({ excluidaEm: new Date(), apagarEm })
    .where(eq(clinicas.id, id));
  await registrarAuditoria(db, {
    adminId,
    acao: "clinica.excluir",
    alvo: id,
    depois: { apagarEm },
    sucesso: true,
  });
  avisarTelaMudou();
}

/** Tira da lixeira. Depois disso, rode a montagem "criar" de novo (QR Code novo). */
export async function tirarDaLixeira(
  db: Db,
  adminId: string | null,
  id: string,
) {
  const [c] = await db.select().from(clinicas).where(eq(clinicas.id, id));
  if (!c?.excluidaEm) throw new Error("Esse cliente não está na lixeira.");
  await db
    .update(clinicas)
    .set({ excluidaEm: null, apagarEm: null })
    .where(eq(clinicas.id, id));
  await registrarAuditoria(db, {
    adminId,
    acao: "clinica.restaurar",
    alvo: id,
    sucesso: true,
  });
  avisarTelaMudou();
}

/**
 * Apaga de vez (só quem está na lixeira): termina a desmontagem lá fora e, se deu tudo certo,
 * apaga a clínica e tudo dela do banco. Lançamentos e a ficha da Operação ficam.
 */
export async function apagarDeVez(
  db: Db,
  adminId: string | null,
  id: string,
  deps: Dependencias = dependenciasReais,
) {
  const [c] = await db.select().from(clinicas).where(eq(clinicas.id, id));
  if (!c) return;
  if (!c.excluidaEm)
    throw new Error("Só dá para apagar de vez o que está na lixeira.");
  const r = await montarClinica(db, adminId, id, "excluir", { deps });
  if (!r.ok) throw new Error(`Não deu para desmontar lá fora: ${r.erro}`);
  await db.delete(clinicas).where(eq(clinicas.id, id));
  await registrarAuditoria(db, {
    adminId,
    acao: "clinica.apagar",
    alvo: c.nome,
    antes: { nome: c.nome, slug: c.slug, status: c.status },
    sucesso: true,
  });
}

/** O que está na lixeira, com a última montagem/exclusão de cada uma. */
export async function listarLixeira(db: Db) {
  const linhas = await db
    .select({
      id: clinicas.id,
      nome: clinicas.nome,
      nicho: clinicas.nicho,
      excluidaEm: clinicas.excluidaEm,
      apagarEm: clinicas.apagarEm,
    })
    .from(clinicas)
    .where(isNotNull(clinicas.excluidaEm))
    .orderBy(asc(clinicas.apagarEm));
  return Promise.all(
    linhas.map(async (l) => ({
      ...l,
      montagem: await ultimaMontagem(db, { tipo: "clinica", id: l.id }),
    })),
  );
}

/** Apaga de vez o que passou dos 30 dias. Quem falhar fica para a próxima vez. */
export async function limparLixeira(
  db: Db,
  agora = new Date(),
  deps: Dependencias = dependenciasReais,
): Promise<number> {
  const vencidas = await db
    .select({ id: clinicas.id })
    .from(clinicas)
    .where(and(isNotNull(clinicas.excluidaEm), lte(clinicas.apagarEm, agora)));
  let apagadas = 0;
  for (const v of vencidas) {
    try {
      await apagarDeVez(db, null, v.id, deps);
      apagadas++;
    } catch (e) {
      console.error("[lixeira] não apagou", v.id, e);
    }
  }
  return apagadas;
}

const global_ = globalThis as unknown as { __synLixeira?: number };

/** Limpa a lixeira no máximo uma vez por hora (chamado ao abrir Clínicas e a Lixeira). */
export function limparLixeiraDeVezEmQuando(db: Db): void {
  const agora = Date.now();
  if (global_.__synLixeira && agora - global_.__synLixeira < 3_600_000) return;
  global_.__synLixeira = agora;
  emSegundoPlano(() => limparLixeira(db));
}
