import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import type { Evolution, StatusEvolution } from "./integracoes/evolution";
import { cifrar } from "./seguranca/cripto";

type StatusBanco = "sem_instancia" | "desconectado" | "conectando" | "conectado";

const paraBanco = (s: StatusEvolution): StatusBanco => (s === "inexistente" ? "sem_instancia" : s);

async function lerWhatsapp(db: Db, clinicaId: string) {
  const [l] = await db
    .select({ slug: clinicas.slug, instancia: clinicaWhatsapp.instancia, status: clinicaWhatsapp.status })
    .from(clinicas)
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  if (!l) throw new Error("Cliente não encontrado");
  return l;
}

async function gravar(db: Db, clinicaId: string, instancia: string | null, status: StatusBanco) {
  const [antes] = await db
    .select({ instancia: clinicaWhatsapp.instancia, status: clinicaWhatsapp.status })
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  await db
    .update(clinicaWhatsapp)
    .set({ instancia, status, atualizadoEm: new Date() })
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  // só avisa se mudou de verdade: a tela confere o status ao abrir e não pode entrar em ciclo
  if (antes?.status !== status || antes?.instancia !== instancia) avisarTelaMudou();
}

/** Roda a ação e registra na auditoria, com sucesso ou falha. */
async function auditado<T>(
  db: Db,
  adminId: string | null,
  acao: string,
  clinicaId: string,
  depois: unknown,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const r = await fn();
    await registrarAuditoria(db, { adminId, acao, alvo: clinicaId, depois, sucesso: true });
    return r;
  } catch (e) {
    await registrarAuditoria(db, {
      adminId, acao, alvo: clinicaId,
      depois: { erro: e instanceof Error ? e.message : String(e) }, sucesso: false,
    });
    throw e;
  }
}

/** Cria a instância syn-<slug> na Evolution (o QR Code vem depois). */
export async function conectarWhatsapp(db: Db, evo: Evolution, adminId: string | null, clinicaId: string) {
  const w = await lerWhatsapp(db, clinicaId);
  const instancia = w.instancia ?? `syn-${w.slug}`;
  await auditado(db, adminId, "whatsapp.conectar", clinicaId, { instancia }, async () => {
    if (!w.instancia) {
      const chave = await evo.criarInstancia(instancia);
      if (chave) await db.update(clinicaWhatsapp).set({ instanciaChaveCifrada: cifrar(chave) }).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
    }
    await gravar(db, clinicaId, instancia, "conectando");
  });
  return instancia;
}

/** Liga a clínica a uma instância que já existe na Evolution (ex.: syn-teste). */
export async function vincularInstancia(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  clinicaId: string,
  nome: string,
) {
  const instancia = nome.trim();
  await auditado(db, adminId, "whatsapp.vincular", clinicaId, { instancia }, async () => {
    if (!/^[\w.-]{1,60}$/.test(instancia)) throw new Error("Nome de instância inválido.");
    const s = await evo.status(instancia);
    if (s === "inexistente") throw new Error(`A instância "${instancia}" não existe na Evolution.`);
    await gravar(db, clinicaId, instancia, paraBanco(s));
  });
}

/** Pergunta à Evolution o status real e atualiza o banco (que o n8n e a lista usam). */
export async function sincronizarWhatsapp(db: Db, evo: Evolution, clinicaId: string): Promise<StatusBanco> {
  const w = await lerWhatsapp(db, clinicaId);
  if (!w.instancia) return "sem_instancia";
  const s = paraBanco(await evo.status(w.instancia));
  if (s === "sem_instancia") await gravar(db, clinicaId, null, s);
  else if (s !== w.status) await gravar(db, clinicaId, w.instancia, s);
  return s;
}

/**
 * Desconecta DE VERDADE: fecha o QR/código aberto (para todos), tira o aparelho na Evolution
 * (o WhatsApp some de "Dispositivos conectados" no celular), confere que saiu e apaga da tela a
 * foto, o nome e o número do perfil. A conexão syn-<nome> continua existindo para reconectar.
 */
const COMO_TIRAR_PELO_CELULAR =
  "Para garantir, no celular da empresa: WhatsApp → Dispositivos conectados → toque em “Evolution API” (ou “Google Chrome”) → Desconectar.";

/**
 * Desconecta DE VERDADE (revisado em 23/11/2026, 2ª vez):
 *  1. fecha o QR/código aberto (para todos);
 *  2. logout na Evolution.
 *     - 4xx "não está conectada" (a sessão dela caiu por dentro, mas o celular continua
 *       vinculado): REABRE a sessão salva e faz o logout de novo;
 *     - 5xx / sem resposta (caso real: desconectar logo depois de conectar, com a Evolution ainda
 *       sincronizando): o logout costuma ter funcionado mesmo assim. Confere a situação por alguns
 *       segundos antes de concluir qualquer coisa;
 *  3. se a Evolution continua dizendo "conectado" (travou), APAGA a conexão syn-<nome> dela por
 *     completo: isso derruba a sessão e tira o aparelho do celular. O painel volta para
 *     "Conectar WhatsApp" (cria uma conexão nova na hora). Conexões vinculadas à mão (ex.:
 *     syn-teste, do Controle) nunca são apagadas;
 *  4. apaga foto, nome e número da tela. Tudo vai para a Auditoria com a resposta da Evolution.
 *     Nunca finge que deu certo.
 */
export async function desconectarWhatsapp(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  clinicaId: string,
  opcoes: { esperar?: (ms: number) => Promise<void>; tentativas?: number } = {},
): Promise<"desconectado" | "conexao_apagada" | "sem_conexao"> {
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  const tentativas = opcoes.tentativas ?? 8;
  let fim: "desconectado" | "conexao_apagada" = "desconectado";
  const w = await lerWhatsapp(db, clinicaId);
  const { encerrarPareamento } = await import("./whatsapp-qr");
  encerrarPareamento(clinicaId);
  if (!w.instancia) return "sem_conexao";
  const inst = w.instancia;
  const propria = inst === `syn-${w.slug}`;
  const passos: string[] = [];

  const limparTela = async (instancia: string | null, status: StatusBanco) => {
    await db
      .update(clinicaWhatsapp)
      .set({ foto: null, fotoAtualizadaEm: null, numero: null, nomePerfil: null })
      .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
    await gravar(db, clinicaId, instancia, status);
    avisarTelaMudou();
  };
  /** Espera a Evolution sair de "conectado" (true) ou desiste (false). */
  const saiu = async () => {
    for (let i = 0; i < tentativas; i++) {
      if ((await evo.status(inst).catch(() => "conectado")) !== "conectado") return true;
      await esperar(1_000);
    }
    return false;
  };

  await auditado(db, adminId, "whatsapp.desconectar", clinicaId, { instancia: inst, passos }, async () => {
    let r = await evo.logout(inst);
    passos.push(`logout ${r.status}${r.motivo ? ` (${r.motivo})` : ""}`);

    if (!r.ok && r.status >= 400 && r.status < 500) {
      // a sessão caiu por dentro: reabre com a sessão salva e tenta o logout de novo
      await evo.reabrir(inst);
      let aberta = false;
      for (let i = 0; i < Math.max(tentativas, 10) && !aberta; i++) {
        await esperar(1_000);
        aberta = (await evo.status(inst)) === "conectado";
      }
      passos.push(aberta ? "sessão reaberta" : "sessão não reabriu");
      if (aberta) {
        r = await evo.logout(inst);
        passos.push(`logout ${r.status}${r.motivo ? ` (${r.motivo})` : ""}`);
      }
      if (!r.ok && !aberta) {
        // nem reabriu: a Evolution já não fala com este celular
        await limparTela(inst, "desconectado");
        throw new Error(
          `A Evolution não conseguiu tirar o aparelho do celular${r.motivo ? ` (respondeu: ${r.motivo})` : ""}. ` +
            `O painel já parou de usar esta conexão. ${COMO_TIRAR_PELO_CELULAR}`,
        );
      }
    }

    // logout aceito, ou erro 5xx / sem resposta (o logout costuma ter ido mesmo assim): confere
    if (await saiu()) {
      passos.push("evolution: desconectado");
      await limparTela(inst, "desconectado");
      return;
    }
    passos.push("evolution continua dizendo conectado");

    // travou: apaga a conexão dela por completo (derruba a sessão e tira o aparelho do celular)
    if (propria) {
      const apagou = await evo.apagar(inst).then(
        () => true,
        (e) => (passos.push(`apagar falhou: ${e instanceof Error ? e.message : e}`), false),
      );
      if (apagou) {
        passos.push("conexão apagada na Evolution");
        await db.update(clinicaWhatsapp).set({ instanciaChaveCifrada: null }).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
        await limparTela(null, "sem_instancia");
        fim = "conexao_apagada";
        return;
      }
    }
    await limparTela(inst, "desconectado");
    throw new Error(
      `A Evolution travou e continua dizendo que está conectada${r.motivo ? ` (respondeu: ${r.motivo})` : ""}. ` +
        `O painel já parou de usar esta conexão. ${COMO_TIRAR_PELO_CELULAR}`,
    );
  });
  return fim;
}

const FOTO_MAX_BYTES = 400_000;
/** Depois de quanto tempo a foto é buscada de novo. */
export const FOTO_VALIDADE_MS = 6 * 3600_000;

/** Baixa a imagem e devolve como data URL (ou null se não for imagem ou for grande demais). */
export async function baixarImagem(url: string, buscar: typeof fetch = fetch): Promise<string | null> {
  try {
    const r = await buscar(url, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    const tipo = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(jpeg|png|webp)/.test(tipo)) return null;
    const dados = Buffer.from(await r.arrayBuffer());
    if (dados.length === 0 || dados.length > FOTO_MAX_BYTES) return null;
    return `data:${tipo.split(";")[0]};base64,${dados.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Atualiza foto, nome e número do WhatsApp da clínica a partir da Evolution.
 * Sem foto no WhatsApp → fica sem foto (a tela mostra a sigla). Com `seVencida`, só busca
 * se a última atualização passou de 6 h.
 */
export async function atualizarPerfilWhatsapp(
  db: Db,
  evo: Evolution,
  clinicaId: string,
  opcoes: { seVencida?: boolean; agora?: Date; baixar?: (url: string) => Promise<string | null> } = {},
): Promise<"atualizado" | "em_dia" | "sem_conexao"> {
  const agora = opcoes.agora ?? new Date();
  const [w] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  if (!w?.instancia || w.status !== "conectado") return "sem_conexao";
  if (opcoes.seVencida && w.fotoAtualizadaEm && agora.getTime() - w.fotoAtualizadaEm.getTime() < FOTO_VALIDADE_MS) {
    return "em_dia";
  }
  const perfil = await evo.perfil(w.instancia);
  if (!perfil) return "sem_conexao";
  const foto = perfil.fotoUrl ? await (opcoes.baixar ?? baixarImagem)(perfil.fotoUrl) : null;
  const mudou = foto !== w.foto || perfil.numero !== w.numero || perfil.nome !== w.nomePerfil;
  await db
    .update(clinicaWhatsapp)
    .set({ foto, fotoAtualizadaEm: agora, numero: perfil.numero, nomePerfil: perfil.nome })
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  if (mudou) avisarTelaMudou();
  return "atualizado";
}
